// Writes shims/Expo/kit/map/land.json, the coasts and borders of the world, for maps that are drawn from far away:
// node scripts/land.mjs <countries-50m.json of the npm package world-atlas>. The data is Natural Earth's, in the public domain.
import { readFileSync, writeFileSync } from 'node:fs'

const { arcs, transform: { scale, translate }, objects } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
/** Parts of a degree that places are rounded to, and how far a line may be from the real one. */
const unit = 0.05, slack = 0.06

/** Only the points that a line needs. */
function simpler(points) {
  const isNeeded = new Set([0, points.length - 1]), parts = [[0, points.length - 1]]
  // A ring starts and ends at the same point, and needs one on its other side.
  for (let part; (part = parts.pop());) {
    const [from, to] = part, [x, y] = points[from], dx = points[to][0] - x, dy = points[to][1] - y, length = Math.hypot(dx, dy)
    let far = slack, place = 0
    for (let i = from + 1; i < to; i++) {
      const [px, py] = points[i], off = length ? Math.abs((px - x) * dy - (py - y) * dx) / length : Math.hypot(px - x, py - y)
      if (off > far) { far = off; place = i }
    }
    if (place) { isNeeded.add(place); parts.push([from, place], [place, to]) }
  }
  return points.filter((_, index) => isNeeded.has(index))
}
const lines = arcs.map(arc => { let x = 0, y = 0; return simpler(arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]])) })
const line = index => (index < 0 ? [...lines[~index]].reverse() : lines[index])
const ring = list => list.flatMap((index, at) => line(index).slice(at ? 1 : 0))
const polygons = one => (one.type === 'GeometryCollection' ? one.geometries.flatMap(polygons) : one.type === 'MultiPolygon' ? one.arcs : one.type === 'Polygon' ? [one.arcs] : [])
/** In square degrees at the equator. */
const area = points => { const flat = points.map(([x, y]) => [x, Math.sin(y * Math.PI / 180) * 180 / Math.PI]); return Math.abs(flat.reduce((sum, [x, y], index) => { const [nextX, nextY] = flat[(index + 1) % flat.length]; return sum + x * nextY - nextX * y }, 0)) / 2 }

/** Each step as a letter, or after a tilde as three of them. */
const start = 35, count = 91
const letter = step => (Math.abs(step) <= 45 ? String.fromCharCode(start + step + 45) : `~${[0, 1, 2].map(at => String.fromCharCode(start + Math.floor((step + 8000) / count ** at) % count)).join('')}`)
function encoded(all) {
  return all.map(points => { let lastX = 0, lastY = 0; return points.map(([x, y]) => [Math.round(x / unit), Math.round(y / unit)]).filter(([x, y], index, list) => !index || x !== list[index - 1][0] || y !== list[index - 1][1]).map(([x, y]) => { const step = letter(x - lastX) + letter(y - lastY); [lastX, lastY] = [x, y]; return step }).join('') }).join('\n')
}

const land = polygons(objects.land).flatMap(rings => rings.map(ring)).filter(points => points.length > 3 && area(points) > 0.05)
const used = new Map(), coast = new Set(polygons(objects.land).flat(2).map(index => (index < 0 ? ~index : index)))
for (const country of objects.countries.geometries) for (const index of new Set(polygons(country).flat(2).map(index => (index < 0 ? ~index : index)))) used.set(index, (used.get(index) ?? 0) + 1)
const borders = lines.filter((points, index) => used.get(index) > 1 && !coast.has(index))
const names = objects.countries.geometries.map(country => {
  const biggest = polygons(country).map(([outer]) => ring(outer)).sort((a, b) => area(b) - area(a))[0]
  if (!biggest) return
  // The widest place on a line through the middle, which is in the country also if that has the shape of a bow.
  const ys = biggest.map(one => one[1]), middle = (Math.min(...ys) + Math.max(...ys)) / 2, cuts = biggest.flatMap(([x, y], index) => { const [nextX, nextY] = biggest[(index + 1) % biggest.length]; return (y > middle) !== (nextY > middle) ? [x + (middle - y) / (nextY - y) * (nextX - x)] : [] }).sort((a, b) => a - b)
  const [from, to] = cuts.reduce((best, x, index) => (index % 2 && x - cuts[index - 1] > best[1] - best[0] ? [cuts[index - 1], x] : best), [0, 0])
  return [country.properties.name.replace('United States of America', 'United States'), +((from + to) / 2).toFixed(1), +middle.toFixed(1), Math.round(area(biggest))]
}).filter(one => one && one[3] > 0 && one[0] !== 'Antarctica').sort((a, b) => b[3] - a[3])
writeFileSync(new URL('../shims/Expo/kit/map/land.json', import.meta.url), `${JSON.stringify({ land: encoded(land), borders: encoded(borders), names })}\n`)
console.log(`${land.length} rings with ${land.flat().length} points, ${borders.length} borders with ${borders.flat().length}, ${names.length} names`)
