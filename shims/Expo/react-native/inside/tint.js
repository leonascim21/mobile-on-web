const ids = new Map(), svg = 'http://www.w3.org/2000/svg'
let filters
/** A CSS `filter` that gives everything that isn't transparent this colour. */
export function tint(color) {
  const text = String(color)
  if (!ids.has(text)) {
    if (!filters) {
      filters = document.createElementNS(svg, 'svg')
      filters.setAttribute('aria-hidden', 'true')
      filters.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'
      document.body.append(filters)
    }
    const filter = document.createElementNS(svg, 'filter'), flood = document.createElementNS(svg, 'feFlood'), cut = document.createElementNS(svg, 'feComposite')
    ids.set(text, filter.id = `tint-${ids.size}`)
    filter.setAttribute('color-interpolation-filters', 'sRGB')
    flood.style.floodColor = text
    cut.setAttribute('in2', 'SourceAlpha')
    cut.setAttribute('operator', 'in')
    filter.append(flood, cut)
    filters.append(filter)
  }
  return `url(#${ids.get(text)})`
}
