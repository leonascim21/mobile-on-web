// What a web view counts with, apart from its frame.

/** Whether a web view goes to an address itself, by its list of those that it may show. Any other belongs to another app. */
export function isListed(list, url) {
  const origin = /^[A-Za-z][\w+.-]+:(?:\/\/)?[^/]*/.exec(url)?.[0] ?? ''
  return ['about:blank', 'about:srcdoc', 'data:*', ...list].some(one => new RegExp(`^${one.split('*').map(part => part.replace(/[\\^$+?.()|[\]{}-]/g, '\\$&')).join('.*')}`).test(origin))
}

/** How many points wide a page is laid out, by its viewport tag. Without one a phone takes it for a page made for computers, and shows all of it, smaller. */
export function widthFor(content, screen) {
  if (content == null) return Math.max(980, screen)
  const { width, 'initial-scale': scale } = Object.fromEntries(content.toLowerCase().split(/[,;]/).map(one => one.split('=').map(part => part.trim())))
  if (width > 0) return +width
  return width === 'device-width' || scale > 0 ? screen / (width === 'device-width' ? 1 : +scale) : Math.max(980, screen)
}
export const viewportOf = html => { const tag = /<meta\b[^>]*\bname\s*=\s*["']?viewport\b[^>]*>/i.exec(html.replace(/<!--[^]*?-->/g, ''))?.[0]; return tag && (/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)?.slice(1).find(Boolean) ?? '') }

const quoted = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const script = code => `<script>${code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</` + 'script>'

/** Runs in the page, before all of its own. `id` finds the web view in the app. */
function begin(id) {
  const page = parent.__webViews.get(id)(window), { addEventListener, navigator, history, document } = window
  document.currentScript.remove()
  window.ReactNativeWebView = { postMessage: data => page.post(String(data)), injectedObjectJson: () => page.object }
  Object.defineProperty(navigator, 'userAgent', { value: page.agent })
  // A browser's own would stop the whole demo.
  window.alert = text => page.alert(String(text ?? ''))
  window.confirm = () => true
  window.prompt = (_, value = '') => value
  const go = (event, url, ...rest) => { event.preventDefault(); page.follow(url, ...rest) }
  addEventListener('click', event => {
    const link = event.target.closest?.('a[href],area[href]'), address = link?.getAttribute('href')
    if (!link || event.defaultPrevented || /^\s*javascript:/i.test(address)) return
    if (address.startsWith('#')) { event.preventDefault(); if (address.length > 1) location.hash = address; else scrollTo(0, 0) } else go(event, link.href, 'click', { isNew: link.target === '_blank', isFile: link.hasAttribute('download') })
  })
  addEventListener('submit', event => {
    if (event.defaultPrevented) return
    const form = event.target, fields = new URLSearchParams(new FormData(form, event.submitter)), url = new URL(form.getAttribute('action') || page.url, document.baseURI), isPost = form.method === 'post'
    if (!isPost) url.search = fields
    go(event, url.href, 'formsubmit', isPost ? { method: 'POST', body: `${fields}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } } : {})
  })
  // Where a script sends the page is asked first too, where the browser tells.
  window.navigation?.addEventListener('navigate', event => { if (!event.destination.sameDocument && event.navigationType !== 'reload' && event.cancelable) go(event, event.destination.url, 'other') })
  for (const name of ['pushState', 'replaceState']) {
    const real = history[name]
    history[name] = function (state, title, url) { real.call(history, state, title); if (url != null) page.move(new URL(url, document.baseURI).href) }
  }
  addEventListener('hashchange', () => page.move(page.url.replace(/#.*|$/, location.hash)))
  addEventListener('scroll', () => page.scroll(), { passive: true })
  addEventListener('DOMContentLoaded', () => page.parsed())
  addEventListener('load', () => page.loaded())
}

// A comment can't be read in two ways, or many of them in a row take forever.
const start = /^(?:\s|<!--(?:(?!-->)[^])*-->)*<!doctype[^>]*>/i
/** A page's text with what an app's web view adds to it. `base` is where its addresses start. */
export const pageWith = ({ html, base, id, before, isStill }) => `${start.exec(html)?.[0] ?? ''}${script(`(${begin})(${id})`)}${base ? `<base href="${quoted(base)}">` : ''}<style>*{scrollbar-width:none}::-webkit-scrollbar{display:none}html{-webkit-text-size-adjust:100%}${isStill ? 'html,body{overflow:hidden!important}' : ''}</style>${before ? script(before) : ''}${html.replace(/^\uFEFF/, '').replace(start, '')}`

/** In place of a page that the demo doesn't have. */
export const missingPage = (url, symbol) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;font:600 17px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#8e8e93;text-align:center}p{margin:0;padding:0 30px;overflow-wrap:anywhere}@media(prefers-color-scheme:dark){body{background:#1c1c1e}}</style>${symbol}<p>${quoted(url)}</p>`
