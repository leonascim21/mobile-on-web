// Writes a PDF whose pages are pictures.
/** `pages` are JPEG files with their size in pixels, and `width` and `height` the size of the paper in points. */
export function toPDF(pages, width, height) {
  const encoder = new TextEncoder(), parts = [], places = []
  let size = 0
  const add = part => { const bytes = typeof part === 'string' ? encoder.encode(part) : part; parts.push(bytes); size += bytes.length }
  const object = (number, ...content) => { places[number] = size; add(`${number} 0 obj\n`); content.forEach(add); add('\nendobj\n') }
  const stream = (head, bytes) => [`<<${head}/Length ${bytes.length}>>\nstream\n`, bytes, '\nendstream']
  add('%PDF-1.4\n')
  object(1, '<</Type/Catalog/Pages 2 0 R>>')
  object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}]>>`)
  pages.forEach((page, index) => {
    const own = 3 + index * 3
    object(own, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Contents ${own + 1} 0 R/Resources<</XObject<</P ${own + 2} 0 R>>>>>>`)
    object(own + 1, ...stream('', encoder.encode(`${width} 0 0 ${height} 0 0 cm /P Do`)))
    object(own + 2, ...stream(`/Type/XObject/Subtype/Image/Width ${page.width}/Height ${page.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, page.bytes))
  })
  const start = size, count = 3 + pages.length * 3
  add(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, index) => `${String(places[index + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`)
  const all = new Uint8Array(size)
  let at = 0
  for (const part of parts) { all.set(part, at); at += part.length }
  return all
}
