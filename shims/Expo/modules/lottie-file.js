// What is in the files of Lottie, and what an app can change in them.

/** The files of a zip archive. */
export async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = {}
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('This isn’t a zip archive.')
  let at = view.getUint32(end + 16, true)
  for (let left = view.getUint16(end + 10, true); left; left--) {
    const way = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), long = view.getUint16(at + 28, true), from = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long)), start = from + 30 + view.getUint16(from + 26, true) + view.getUint16(from + 28, true), part = bytes.slice(start, start + size)
    if (!name.endsWith('/')) files[name] = way ? new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : part
    at += 46 + long + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}

const base64 = bytes => { let text = ''; for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768)); return btoa(text) }
/** The animation in a file: one of JSON, or an archive with its pictures. */
export async function read(bytes) {
  const json = part => JSON.parse(new TextDecoder().decode(part))
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return json(bytes)
  const files = await unzip(bytes), manifest = files['manifest.json'] ? json(files['manifest.json']) : {}, id = manifest.activeAnimationId ?? manifest.initial?.animation ?? manifest.animations?.[0]?.id
  const name = [`animations/${id}.json`, `a/${id}.json`].find(one => files[one]) ?? Object.keys(files).find(one => /^(?:animations|a)\/.*\.json$/.test(one))
  if (!name) throw new Error('There is no animation in this file.')
  const data = json(files[name])
  for (const asset of data.assets ?? []) {
    const picture = typeof asset.p === 'string' && (files[`images/${asset.p}`] ?? files[`i/${asset.p}`])
    if (picture) Object.assign(asset, { u: '', e: 1, p: `data:image/${/\.(\w+)$/.exec(asset.p)?.[1].replace('jpg', 'jpeg').replace('svg', 'svg+xml') ?? 'png'};base64,${base64(picture)}` })
  }
  return data
}

/** Whether names of an animation, from the outside in, are those of a path such as `Layer.**.Fill 1`, or within it. */
export function isAt(path, names) {
  const [first, ...rest] = path
  if (!path.length) return true
  if (first === '**') return names.some((_, at) => isAt(rest, names.slice(at))) || !rest.length
  return names.length > 0 && (first === '*' || first === names[0]) && isAt(rest, names.slice(1))
}

/** The same animation with other colours, as red, green and blue from 0 to 1, and other words. */
export function change(data, colors = [], texts = []) {
  if (!colors.length && !texts.length) return data
  const made = structuredClone(data), all = colors.map(({ keypath, color }) => [keypath.split('.').filter((one, at, list) => one !== 'Color' || at < list.length - 1), color]), words = texts.map(({ keypath, text }) => [keypath.split('.'), text])
  const paint = (items, names) => {
    for (const item of items ?? []) {
      const here = [...names, item.nm]
      if (item.it) paint(item.it, here)
      if (!['fl', 'st', 'gf', 'gs'].includes(item.ty)) continue
      const [, color] = all.findLast(([path]) => isAt(path, here)) ?? []
      if (!color) continue
      // A gradient becomes one colour.
      if (item.ty[0] === 'g') { item.ty = item.ty === 'gf' ? 'fl' : 'st'; delete item.g }
      item.c = { a: 0, k: [...color, 1] }
    }
  }
  const pass = (layers, names) => {
    for (const layer of layers ?? []) {
      const here = [...names, layer.nm]
      paint(layer.shapes, here)
      if (layer.ty === 1) { const [, color] = all.findLast(([path]) => isAt(path, here)) ?? []; if (color) layer.sc = `#${color.map(one => Math.round(one * 255).toString(16).padStart(2, '0')).join('')}` }
      if (layer.ty === 5) for (const { s } of layer.t.d.k) {
        const [, color] = all.findLast(([path]) => isAt(path, here)) ?? [], [, text] = words.findLast(([path]) => isAt(path, here)) ?? []
        if (color) s.fc = color
        if (text !== undefined) s.t = text
      }
      if (layer.refId) pass(made.assets.find(({ id }) => id === layer.refId)?.layers, here)
    }
  }
  pass(made.layers, [])
  return made
}
