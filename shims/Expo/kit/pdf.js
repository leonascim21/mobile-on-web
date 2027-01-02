// Documents as pictures of their pages, drawn by PDF.js. It only starts once there is one to show.
import { bytesOf } from './canvas'

let library
function start() {
  if (!library) {
    // Its worker would be a file of its own, which the demo's policy doesn't let run. This way it finds it here.
    globalThis.pdfjsWorker = require('pdfjs-dist/legacy/build/pdf.worker.min')
    library = require('pdfjs-dist/legacy/build/pdf.min')
  }
  return library
}

const opened = new Map()
/** The document at an address, with the size of each page in points. Throws what PDF.js says, `PasswordException` among it. */
export async function openPDF(uri, password = '') {
  const bytes = await bytesOf(uri), key = JSON.stringify([uri, password, bytes.length])
  if (!opened.has(key)) {
    // A view for each page opens the same document again and again. Others make room.
    for (const old of [...opened.keys()].slice(0, -3)) opened.delete(old)
    const made = (async () => {
      const task = start().getDocument({ data: bytes.slice(), password, isEvalSupported: false, useSystemFonts: true })
      task.onPassword = () => { task.destroy() }
      const document = await task.promise
      const sizes = await Promise.all(Array.from({ length: document.numPages }, async (_, index) => { const { width, height } = (await document.getPage(index + 1)).getViewport({ scale: 1 }); return { width, height } }))
      return { document, sizes }
    })()
    opened.set(key, made)
    made.catch(() => opened.delete(key))
  }
  return opened.get(key)
}

/** Draws a page as wide as `width`, in points of the screen. Gives back a promise, and what ends it. */
export function paint({ document }, index, width, { withNotes = true } = {}) {
  let task, isOver = false
  const done = (async () => {
    const page = await document.getPage(index + 1), by = width / page.getViewport({ scale: 1 }).width * Math.min(window.devicePixelRatio || 1, 3), viewport = page.getViewport({ scale: by })
    if (isOver) return
    const canvas = Object.assign(window.document.createElement('canvas'), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) })
    task = page.render({ canvasContext: canvas.getContext('2d'), viewport, annotationMode: withNotes ? 1 : 0 })
    try { await task.promise } catch (error) { if (isOver) return; throw error }
    return canvas
  })()
  return { done, stop() { isOver = true; task?.cancel() } }
}

/** What can be pressed on a page: where it is as parts of the page, with an address or the page it leads to. */
export async function linksOn({ document }, index) {
  const page = await document.getPage(index + 1), viewport = page.getViewport({ scale: 1 })
  const all = (await page.getAnnotations()).filter(one => one.subtype === 'Link' && (one.url || one.unsafeUrl || one.dest))
  return Promise.all(all.map(async one => {
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(one.rect)
    return { left: Math.min(x1, x2) / viewport.width, top: Math.min(y1, y2) / viewport.height, width: Math.abs(x2 - x1) / viewport.width, height: Math.abs(y2 - y1) / viewport.height, url: one.url ?? one.unsafeUrl, page: one.dest ? await pageOf(document, one.dest) : undefined }
  }))
}
async function pageOf(document, dest) {
  const [to] = (typeof dest === 'string' ? await document.getDestination(dest) : dest) ?? []
  return to == null ? 0 : typeof to === 'number' ? to : document.getPageIndex(to).catch(() => 0)
}
/** Its table of contents. */
export async function outlineOf({ document }) {
  const read = all => Promise.all((all ?? []).map(async ({ title, dest, items }) => ({ title, page: dest ? await pageOf(document, dest) : 0, items: await read(items) })))
  return read(await document.getOutline())
}
