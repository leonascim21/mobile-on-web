// Pictures on a map, and squares of it from a server.
import { side } from './world'

/** Pictures that are drawn on a map, each asked for once. */
const pictures = new Map()
export function pictureOf(url, map) {
  if (!pictures.has(url)) pictures.set(url, Object.assign(new window.Image(), { decoding: 'async', onload: () => map.changed(), src: url }))
  const picture = pictures.get(url)
  return picture.complete && picture.naturalWidth ? picture : undefined
}

/** The first square that was asked for, by the address of a server. */
const servers = new Map()
/** Squares of a map from a server. Without one that answers, the drawn map stays. */
export function drawTiles(ctx, map, { server, addressOf, least = 0, most = 20, last = most, size = 256, isFlipped }) {
  const z = Math.min(Math.round(map.zoom + Math.log2(256 / size)), last), world = 2 ** z, scale = side * 2 ** (map.zoom - z), far = Math.hypot(map.size.width, map.size.height) / 2 / scale
  if (z < least || map.zoom > most + 1) return
  let first = servers.get(server)
  ctx.save()
  ctx.translate(map.size.width / 2, map.size.height / 2)
  ctx.rotate(-map.heading * Math.PI / 180)
  for (let row = Math.max(Math.floor(map.y * world - far), 0); row <= Math.min(Math.floor(map.y * world + far), world - 1); row++) for (let column = Math.floor(map.x * world - far); column <= Math.floor(map.x * world + far); column++) {
    const url = addressOf(((column % world) + world) % world, isFlipped ? world - 1 - row : row, z, size)
    // Nothing comes from a server that isn't there, so the others wait for the first one.
    if (first && url !== first && !pictures.get(first).naturalWidth) continue
    if (!first) servers.set(server, first = url)
    const picture = pictureOf(url, map)
    if (picture) ctx.drawImage(picture, (column - map.x * world) * scale, (row - map.y * world) * scale, scale + 0.5, scale + 0.5)
  }
  ctx.restore()
}
