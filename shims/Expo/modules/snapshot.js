// Makes a picture of a part of the page, from a copy of it with its look written into each element.
const dataOf = async url => {
  const blob = await (await fetch(url)).blob()
  return new Promise((done, fail) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.onerror = fail; reader.readAsDataURL(blob) })
}
const files = new Map()
/** The same file again and again is only read once. What can't be read stays out. */
const inlined = url => { if (!files.has(url)) files.set(url, dataOf(url).catch(() => 'data:,')); return files.get(url) }

const address = /url\(\s*(["']?)((?!data:|#)[^"')]+)\1\s*\)/g
async function inline(text, base) {
  const urls = [...new Set([...text.matchAll(address)].map(([, , url]) => url))], found = await Promise.all(urls.map(url => inlined(new URL(url, base).href)))
  return text.replace(address, (_, __, url) => `url("${found[urls.indexOf(url)]}")`)
}

/** The fonts of the page that are used in there. */
async function fontsOf(families) {
  const rules = []
  for (const sheet of document.styleSheets) try { for (const rule of sheet.cssRules) if (rule.type === 5 && families.has(rule.style.fontFamily.replace(/["']/g, ''))) rules.push([rule.cssText, sheet.href ?? document.baseURI]) } catch { /* A sheet of someone else. */ }
  return (await Promise.all(rules.map(([text, base]) => inline(text, base)))).join('')
}

let usual
/** What an element without any look has, which needn't be written down. */
function usualOf(tag) {
  usual ??= { frame: document.body.appendChild(Object.assign(document.createElement('iframe'), { hidden: true, tabIndex: -1 })), styles: {} }
  return usual.styles[tag] ??= (() => {
    const page = usual.frame.contentDocument, one = page.body.appendChild(page.createElement(tag)), all = usual.frame.contentWindow.getComputedStyle(one), look = {}
    for (const name of all) look[name] = all.getPropertyValue(name)
    one.remove()
    return look
  })()
}

async function copyOf(node, families, isRoot) {
  if (node.nodeType === 3) return document.createTextNode(node.data)
  if (node.nodeType !== 1 || /^(?:script|style|iframe|video)$/i.test(node.tagName)) return document.createTextNode('')
  const look = getComputedStyle(node)
  if (look.display === 'none') return document.createTextNode('')
  const isDrawn = node.tagName === 'CANVAS', copy = isDrawn ? document.createElement('img') : node.cloneNode(false), isSvg = node.namespaceURI !== 'http://www.w3.org/1999/xhtml', normal = isSvg ? {} : usualOf(node.tagName.toLowerCase())
  let text = ''
  for (const name of look) {
    const value = look.getPropertyValue(name)
    // A shape in a drawing that isn't in the page has no look of its own, so most of it is worth nothing.
    // A width without a line counts as none until there is a line.
    if ((value !== normal[name] || /width$/.test(name)) && !(isSvg && node.tagName !== 'svg' && !/^(?:fill|stroke|opacity|transform|font|color|text-anchor|clip|mask|stop)/.test(name))) text += `${name}:${value};`
  }
  for (const family of look.fontFamily.split(',')) families.add(family.trim().replace(/["']/g, ''))
  copy.removeAttribute('class')
  copy.setAttribute('style', await inline(text + 'animation:none;transition:none;' + (isRoot ? 'margin:0;position:relative;inset:auto;transform:none;visibility:visible;opacity:1;' : ''), document.baseURI))
  if (isDrawn) try { copy.src = node.toDataURL() } catch { /* With something of another site in it. */ }
  if (node.tagName === 'IMG') { copy.removeAttribute('srcset'); copy.removeAttribute('loading'); copy.src = await inlined(node.currentSrc || node.src) }
  if (node.tagName === 'INPUT') copy.setAttribute('value', node.value)
  if (node.tagName === 'TEXTAREA') copy.append(node.value)
  else for (const child of node.childNodes) copy.append(await copyOf(child, families))
  return copy
}

/** An SVG picture of a part of the page, as an address of its own. */
export async function snapshot(node) {
  const width = node.offsetWidth, height = node.offsetHeight, families = new Set(), copy = await copyOf(node, families, true), fonts = await fontsOf(families)
  copy.style.width = `${width}px`
  copy.style.height = `${height}px`
  const inside = new XMLSerializer().serializeToString(copy).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  return { width, height, uri: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style>${fonts.replace(/[<&]/g, '')}</style><foreignObject width="100%" height="100%">${inside}</foreignObject></svg>`)}` }
}

/** The same as pixels. */
export async function pixels(node, { width, height, format = 'png', quality = 1 } = {}) {
  const made = await snapshot(node), image = new window.Image()
  image.src = made.uri
  await image.decode()
  const canvas = document.createElement('canvas'), ratio = width || height ? 1 : 3
  canvas.width = Math.max(1, Math.round((width ?? (height ? made.width * height / made.height : made.width)) * ratio))
  canvas.height = Math.max(1, Math.round((height ?? (width ? made.height * width / made.width : made.height)) * ratio))
  const pen = canvas.getContext('2d')
  if (format === 'jpg') { pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height) }
  pen.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', quality)
}
