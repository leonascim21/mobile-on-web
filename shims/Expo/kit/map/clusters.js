// Puts places that are close to each other together, as Mapbox's and MapLibre's maps do: less and less of them the further out.
import { evaluate } from './expressions'
import { project, unproject } from './world'

const short = count => (count >= 10000 ? `${Math.round(count / 1000)}k` : count >= 1000 ? `${Math.round(count / 100) / 10}k` : count)

/**
 * `features` are points. `radius` counts in points of the screen, where the world is 512 wide at zoom 0. `most` is the last zoom with
 * groups, and `own` are values that a group has of those in it: a name with how two are put together and what each one gives.
 */
export function clustersOf(features, { radius = 50, most = 17, least = 2, own = {} } = {}) {
  const levels = [], groups = new Map(), names = Object.entries(own ?? {})
  const gives = (name, [, value], feature) => { try { return evaluate(value, { feature, zoom: 0 }) } catch { return null } }
  const adds = (how, a, b, name) => { try { return evaluate(Array.isArray(how) ? how : [how, ['accumulated'], ['get', name]], { accumulated: a, feature: { properties: { [name]: b } }, zoom: 0 }) } catch { return a } }
  let number = 0
  levels[most + 1] = features.map(feature => { const [longitude, latitude] = feature.geometry.coordinates, [x, y] = project({ latitude, longitude }); return { x, y, count: 1, feature, own: Object.fromEntries(names.map(([name, one]) => [name, gives(name, one, feature)])) } })
  for (let zoom = most; zoom >= 0; zoom--) {
    const all = levels[zoom + 1], far = radius / 512 / 2 ** zoom, boxes = new Map(), key = (x, y) => `${x} ${y}`, next = [], taken = new Set()
    for (const one of all) { const at = key(Math.floor(one.x / far), Math.floor(one.y / far)); if (!boxes.has(at)) boxes.set(at, []); boxes.get(at).push(one) }
    for (const one of all) {
      if (taken.has(one)) continue
      taken.add(one)
      const near = [], [column, row] = [Math.floor(one.x / far), Math.floor(one.y / far)]
      for (let x = column - 1; x <= column + 1; x++) for (let y = row - 1; y <= row + 1; y++) for (const other of boxes.get(key(x, y)) ?? []) if (!taken.has(other) && Math.hypot(other.x - one.x, other.y - one.y) <= far) near.push(other)
      const parts = [one, ...near], count = parts.reduce((sum, part) => sum + part.count, 0)
      if (!near.length || count < least) { next.push(one); continue }
      for (const other of near) taken.add(other)
      const id = ++number * 100 + zoom, x = parts.reduce((sum, part) => sum + part.x * part.count, 0) / count, y = parts.reduce((sum, part) => sum + part.y * part.count, 0) / count, { latitude, longitude } = unproject(x, y)
      const values = Object.fromEntries(names.map(([name, [how]]) => [name, parts.slice(1).reduce((sum, part) => adds(how, sum, part.own[name], name), one.own[name])]))
      const group = { x, y, count, parts, zoom, own: values, feature: { type: 'Feature', id, properties: { ...values, cluster: true, cluster_id: id, point_count: count, point_count_abbreviated: short(count) }, geometry: { type: 'Point', coordinates: [longitude, latitude] } } }
      groups.set(id, group)
      next.push(group)
    }
    levels[zoom] = next
  }
  const leavesOf = group => (group.parts ? group.parts.flatMap(leavesOf) : [group.feature]), find = id => { const group = groups.get(Number(id)); if (!group) throw new Error('No cluster with the specified id.'); return group }
  return {
    at: zoom => levels[Math.min(Math.max(Math.floor(zoom), 0), most + 1)].map(one => one.feature),
    children: id => find(id).parts.map(one => one.feature),
    leaves: (id, limit = 10, offset = 0) => leavesOf(find(id)).slice(offset, offset + limit),
    /** The zoom at which a group falls apart. */
    opens: id => find(id).zoom + 1,
  }
}
