import { glass } from '../made-for'
import { native } from './base'

/** What was copied last: a text, an address or a picture. What the visitor copied elsewhere would need a question of the browser, so that isn't here. */
let held = {}
function hold(next) {
  held = next
  const type = next.image ? 'image' : next.url ? 'url' : 'plain-text'
  module.emit('onClipboardChanged', { content: next.text ?? '', contentTypes: [type] })
  // Also for the visitor's own computer. That only works right after a tap.
  if (next.text) navigator.clipboard?.writeText(next.text).catch(() => {})
}
document.addEventListener('copy', () => { const text = `${document.getSelection()}`; if (text) held = { text } })

const html = text => (/<[a-z][^>]*>/i.test(text) ? new DOMParser().parseFromString(text, 'text/html').body.textContent : text)
const module = native('ExpoClipboard', {
  isPasteButtonAvailable: true,
  getStringAsync: async options => (options?.preferredFormat === 'html' ? held.html ?? held.text ?? '' : held.text ?? ''),
  setStringAsync: async (text, options) => { hold(options?.inputFormat === 'html' ? { text: html(text), html: text } : { text: `${text}` }); return true },
  setString: text => hold({ text }), hasStringAsync: async () => !!held.text,
  getUrlAsync: async () => held.url ?? null, setUrlAsync: async url => hold({ url, text: url }), hasUrlAsync: async () => !!held.url,
  hasImageAsync: async () => !!held.image, setImageAsync: async image => hold({ image: image.replace(/^data:[^,]*,/, '') }),
  getImageAsync: options => (held.image ? picture(options) : Promise.resolve(null)),
})
function picture({ format = 'png', jpegQuality = 1 } = {}) {
  return new Promise((done, fail) => {
    const image = new window.Image()
    image.onerror = () => fail(new Error('The picture on the clipboard can’t be read'))
    image.onload = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight })
      canvas.getContext('2d').drawImage(image, 0, 0)
      done({ data: canvas.toDataURL(`image/${format}`, jpegQuality), size: { width: canvas.width, height: canvas.height } })
    }
    image.src = `data:image/png;base64,${held.image}`
  })
}
export default module

/** iOS's own "Paste", with which an app may have what was copied elsewhere. */
function PasteButton({ style, displayMode = 'iconAndLabel', cornerStyle, backgroundColor, foregroundColor, onPastePressed, imageOptions, acceptedContentTypes }) {
  const paste = async () => {
    const isWanted = type => !acceptedContentTypes || acceptedContentTypes.includes(type)
    if (held.image && isWanted('image')) onPastePressed?.({ nativeEvent: { type: 'image', ...await picture(imageOptions) } })
    else if (held.text && (isWanted('plain-text') || isWanted('url'))) onPastePressed?.({ nativeEvent: { type: 'text', text: held.text } })
  }
  const { width, height, ...own } = Object.assign({}, ...[style].flat(Infinity).filter(Boolean)), colour = one => (typeof one === 'number' ? `rgba(${[16, 8, 0].map(by => (one >> by) & 255)}, ${(one >>> 24) / 255})` : one)
  return (
    <button onClick={paste} aria-label="Paste" style={{
      ...own, width, height, minHeight: 34, minWidth: 34, padding: '0 12px', border: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer',
      borderRadius: cornerStyle === 'capsule' || (glass && !cornerStyle) ? 999 : { small: 6, medium: 8, large: 12, fixed: 6 }[cornerStyle] ?? 8, background: colour(backgroundColor) ?? '#007aff', color: colour(foregroundColor) ?? '#fff', font: '17px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif', letterSpacing: -0.4,
    }}>
      {displayMode !== 'labelOnly' && <svg width="17" height="20" viewBox="0 0 17 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M4.5 3.5H1.5v12h3.5M10 3.5h2v3M4.5 2h5v3h-5zM6.5 7.5h9v11h-9z" /></svg>}
      {displayMode !== 'iconOnly' && 'Paste'}
    </button>
  )
}
export const views = { default: PasteButton }
