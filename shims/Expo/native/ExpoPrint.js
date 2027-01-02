import { useState } from 'react'
import { CodedError, native } from './base'
import { addBlob, caches, lend, load, newName, toBase64, typeOf } from './system/disk'
import { toPDF } from './system/pdf'
import { toFile } from './system/photos'
import { Bar, bottom, Sheet, show } from './system/ui'

/** Draws a web page, sheet by sheet. Its scripts don’t run, and what it would load from a server is missing. `over` draws on each sheet what isn’t in the page. */
async function toPages(html, width, height, margins = {}, paper = '#fff', over) {
  const page = new DOMParser().parseFromString(html, 'text/html'), { top = 0, right = 0, bottom: low = 0, left = 0 } = margins, wide = width - left - right, tall = height - top - low
  for (const one of page.querySelectorAll('script, link')) one.remove()
  for (const one of page.querySelectorAll('img')) {
    try { const { bytes, type } = await load(one.getAttribute('src')); one.src = `data:${type};base64,${toBase64(bytes)}` } catch { one.remove() }
  }
  const room = Object.assign(document.createElement('iframe'), { sandbox: 'allow-same-origin', style: `position: fixed; left: -9999px; top: 0; border: 0; width: ${wide}px; height: ${tall}px` })
  document.body.append(room)
  room.contentDocument.open()
  room.contentDocument.write(page.documentElement.outerHTML)
  room.contentDocument.close()
  await Promise.all([...room.contentDocument.images].map(one => one.decode().catch(() => {})))
  const plain = room.contentDocument.body.innerText.split('\n')
  const all = Math.max(room.contentDocument.body.scrollHeight, 1), text = new XMLSerializer().serializeToString(room.contentDocument.documentElement)
  room.remove()
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${all}"><foreignObject width="100%" height="100%">${text}</foreignObject></svg>`, image = new window.Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing)}`
  await image.decode()
  const pages = [], count = Math.min(200, Math.ceil(all / tall))
  for (let from = 0; from < all && pages.length < 200; from += tall) {
    const canvas = Object.assign(document.createElement('canvas'), { width: width * 2, height: height * 2 }), c = canvas.getContext('2d')
    c.scale(2, 2)
    c.fillStyle = paper
    c.fillRect(0, 0, width, height)
    over?.(c, pages.length + 1, count)
    c.beginPath(); c.rect(left, top, wide, tall); c.clip()
    c.drawImage(image, left, top - from, wide, all)
    let file
    try { file = await toFile(canvas, 'image/jpeg', 0.9) } catch {
      // Safari doesn’t give a drawing with a page in it back. Then it is the page’s text.
      const own = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }), d = own.getContext('2d'), step = Math.floor((tall - 72) / 18)
      d.scale(2, 2); d.fillStyle = '#fff'; d.fillRect(0, 0, width, height); d.fillStyle = '#000'; d.font = '12px Helvetica, sans-serif'
      plain.slice(pages.length * step, (pages.length + 1) * step).forEach((line, index) => d.fillText(line, left + 36, top + 48 + index * 18, wide - 72))
      file = await toFile(own, 'image/jpeg', 0.9)
    }
    pages.push({ width: canvas.width, height: canvas.height, bytes: new Uint8Array(await file.arrayBuffer()) })
  }
  return pages
}
async function toFilePDF({ html = '', width = 612, height = 792, margins, paper, over }) {
  const pages = await toPages(html, width, height, margins, paper, over), bytes = toPDF(pages, width, height)
  return { uri: await addBlob(`${caches}Print/`, new Blob([bytes]), newName('pdf')), numberOfPages: pages.length, bytes, pages }
}

function Paper({ leave, uri, pictures }) {
  const [copies, set] = useState(1)
  return (
    <>
      <Bar title="Options" onCancel={() => leave(false)} done="Print" onDone={() => leave(true)} />
      <div className="body" style={{ paddingTop: 12 }}>
        <div className="group">
          <div className="row" style={{ justifyContent: 'space-between' }}>Printer<span className="second">Office Printer</span></div>
          <div className="row" style={{ justifyContent: 'space-between' }}>{copies} {copies === 1 ? 'Copy' : 'Copies'}
            <span style={{ display: 'flex', background: 'var(--fill)', borderRadius: 16, height: 32 }}>{[['−', -1, 'Less'], ['+', 1, 'More']].map(([sign, by, name]) => <button key={name} aria-label={name} onClick={() => set(Math.max(1, copies + by))} style={{ width: 46, textAlign: 'center', fontSize: 20 }}>{sign}</button>)}</span>
          </div>
        </div>
        {pictures ? (
          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: `4px 16px calc(${bottom} + 16px)` }}>
            {pictures.map((one, index) => <figure key={one} style={{ margin: 0, flex: 'none', textAlign: 'center' }}><img src={one} alt="" style={{ height: 330, display: 'block', boxShadow: '0 1px 8px rgba(0,0,0,.15)' }} /><figcaption className="second small" style={{ marginTop: 8 }}>Page {index + 1}</figcaption></figure>)}
          </div>
        ) : <iframe src={lend(uri)} title="Pages" style={{ display: 'block', width: 'calc(100% - 32px)', height: 420, margin: `0 16px calc(${bottom} + 16px)`, border: 0, borderRadius: 10, background: '#fff' }} />}
      </div>
    </>
  )
}
export default native('ExpoPrint', {
  Orientation: { portrait: 'portrait', landscape: 'landscape' },
  async print({ uri, html, width, height, margins, orientation }) {
    const size = orientation === 'landscape' ? { width: 792, height: 612 } : { width: width ?? 612, height: height ?? 792 }
    let file = uri, pictures
    if (html !== undefined) {
      const made = await toFilePDF({ html, margins, ...size })
      file = made.uri
      pictures = made.pages.map(({ bytes }) => URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })))
    } else if (!/^file:/.test(uri)) { const { bytes, type } = await load(uri); file = await addBlob(`${caches}Print/`, new Blob([bytes]), newName(/pdf/.test(type) ? 'pdf' : 'jpg')) }
    if (/^image/.test(typeOf(file))) pictures = [lend(file)]
    if (!await show(close => <Sheet close={close} grouped otherwise={false}>{leave => <Paper leave={leave} uri={file} pictures={pictures} />}</Sheet>)) throw new CodedError('ERR_PRINT_INCOMPLETE', 'Printing did not complete')
  },
  selectPrinter: async () => ({ name: 'Office Printer', url: 'ipp://printer.local.:631/ipp/print' }),
  async printToFileAsync(options) {
    const { bytes, pages, ...made } = await toFilePDF(options)
    return { ...made, ...options.base64 && { base64: toBase64(bytes) } }
  },
})
