// Files and paper: showing one, printing, and making a PDF of a web page.
import { DeviceEventEmitter } from 'react-native'
import { newId } from '../native/base'
import printer from '../native/ExpoPrint'
import { add, disk, documents, fromBase64, pathOf, temporary, uriOf } from '../native/system/disk'
import { preview } from '../native/system/files'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, body) => DeviceEventEmitter.emit(name, body), isWeb = address => /^https?:/i.test(address), uri = path => (/^\w+:/.test(path) ? path : uriOf(path))
const failed = (message, code) => Object.assign(new Error(message), { code })

provide({
  RNFileViewer: silent({
    async open(path, id, { displayName } = {}) {
      if (!disk.get(pathOf(path))) return setTimeout(() => emit('RNFileViewerDidOpen', { id, error: 'File not found' }))
      const closed = preview(uri(path), displayName || undefined)
      setTimeout(() => emit('RNFileViewerDidOpen', { id }))
      await closed
      emit('RNFileViewerDidDismiss', { id })
    },
  }),
  RNPrint: silent({
    async print({ html, filePath, isLandscape, jobName = 'Document' }) {
      if (!html === !filePath) throw failed('Must provide either html or filePath.  Both are either missing or passed together', 'print_error')
      try { await printer.print({ ...html ? { html } : { uri: isWeb(filePath) ? filePath : uri(filePath) }, orientation: isLandscape ? 'landscape' : 'portrait' }) } catch (error) { if (error.code === 'ERR_PRINT_INCOMPLETE') return null; throw error }
      return jobName
    },
    selectPrinter: () => printer.selectPrinter(),
  }),
})

/** What stands above or below each page. */
function line({ left, center, right, fontSize = 10 }, width, [from, to], sides) {
  return (c, page, pages) => {
    c.fillStyle = '#000'
    c.font = `${fontSize}px -apple-system, Helvetica, Arial, sans-serif`
    c.textBaseline = 'middle'
    for (const [text, align, x] of [[left, 'left', sides.left], [center, 'center', (sides.left + width - sides.right) / 2], [right, 'right', width - sides.right]]) {
      if (!text) continue
      c.textAlign = align
      c.fillText(text.replaceAll('{pages}', pages).replaceAll('{page}', page), x, (from + to) / 2)
    }
  }
}
async function convert({ html, fileName, width = 612, height = 792, base64, directory, bgColor, header, footer, paddingTop, paddingBottom, paddingLeft = 10, paddingRight = 10, padding }) {
  const room = (own, text) => own ?? padding ?? (text ? 36 : 10), margins = { top: room(paddingTop, header), bottom: room(paddingBottom, footer), left: paddingLeft ?? padding, right: paddingRight ?? padding }
  const lines = [header && line(header, width, [0, margins.top], margins), footer && line(footer, width, [height - margins.bottom, height], margins)].filter(Boolean)
  const made = await printer.printToFileAsync({ html, width, height, margins, base64: true, paper: bgColor || '#f6f5f0', over: (...told) => { for (const draw of lines) draw(...told) } })
  const at = `${directory === 'Documents' ? documents : temporary}${(fileName || newId()).replaceAll('/', '-')}.pdf`
  disk.write(pathOf(at), fromBase64(made.base64))
  return { filePath: pathOf(at), base64: base64 ? made.base64 : '', numberOfPages: String(made.numberOfPages) }
}
provide({ HtmlToPdf: silent({ convert }), RNHTMLtoPDF: silent({ convert }) })
