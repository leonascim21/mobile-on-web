// Which views an iPhone doesn't make at all, because they only place what is in them. A touch goes through those.

/** Styles that only say where things are. Also those of text, which a view has no use for. */
const placing = new Set(['width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'aspectRatio', 'boxSizing', 'direction', 'display', 'position', 'pointerEvents',
  'top', 'right', 'bottom', 'left', 'start', 'end', 'inset', 'insetBlock', 'insetBlockStart', 'insetBlockEnd', 'insetInline', 'insetInlineStart', 'insetInlineEnd',
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'flexDirection', 'flexWrap', 'alignContent', 'alignItems', 'alignSelf', 'justifyContent', 'gap', 'rowGap', 'columnGap',
  'borderRadius', 'borderColor', 'borderStyle', 'borderCurve', 'elevation', 'outlineColor', 'outlineStyle', 'outlineOffset', 'shadowOffset', 'shadowOpacity', 'shadowRadius',
  'color', 'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing', 'lineHeight', 'textAlign', 'resizeMode', 'tintColor'])
const isPlacing = name => placing.has(name) || /^(?:margin|padding)|^border(?:Top|Bottom)(?:Left|Right|Start|End)Radius$|^border(?:Top|Right|Bottom|Left|Start|End)(?:Color|Style)$/.test(name)
const isClear = color => color === 'transparent' || /^(?:rgba|hsla)\(.*,\s*0(?:\.0+)?\)$|^#(?:[\da-f]{6}00|[\da-f]{3}0)$/i.test(color)

/** The same for the names of classes, as Tailwind has them. Any other name can be anything. */
const placingClass = /^-?(?:flex|grow|shrink|basis|items|justify|content|self|gap|[pm][xytrblse]?|w|h|size|min-[wh]|max-[wh]|absolute|relative|inset|top|right|bottom|left|start|end|aspect|order|rounded|text|font|leading|tracking)(?:-|$)/
const classes = new Map()
const isPlacingClass = name => {
  if (!classes.has(name)) classes.set(name, name.split(/\s+/).every(one => !one || placingClass.test(one.replace(/^(?:[\w-]+:)+/, ''))))
  return classes.get(name)
}

export function onlyPlaces(style) {
  const { $$css: isClasses } = style
  for (const name in style) {
    const value = style[name]
    if (value == null || name === '$$css') continue
    if (isClasses && name === value) { if (!isPlacingClass(name)) return false }
    else if (isPlacing(name)) continue
    else if (name === 'backgroundColor') { if (!isClear(value)) return false }
    else if (name === 'opacity') { if (value !== 1) return false }
    else if (name === 'overflow') { if (value !== 'visible') return false }
    else if (name === 'zIndex') { if (style.position !== 'static') return false }
    else if (name === 'transform') { if (value.length) return false }
    else if (/^border\w*Width$|^outlineWidth$/.test(name)) { if (value) return false }
    else return false
  }
  return true
}

/** Props that don't make a view of something that only places. */
const silent = new Set(['children', 'style', 'pointerEvents', 'onLayout', 'collapsable', 'collapsableChildren', 'hitSlop', 'needsOffscreenAlphaCompositing', 'shouldRasterizeIOS', 'renderToHardwareTextureAndroid'])
export function isLayoutOnly(props, style) {
  if (props.collapsable === false) return false
  for (const name in props) if (!silent.has(name) && props[name] != null && props[name] !== false) return false
  return onlyPlaces(style)
}

const sides = [['marginStart', 'marginInlineStart', 'marginLeft'], ['marginEnd', 'marginInlineEnd', 'marginRight']].map(names => [...names, 'marginHorizontal', 'marginInline', 'margin'])
/**
 * How wide a view may get without a width of its own: as wide as what it is in. In a row, a browser would rather make it as
 * wide as its text on one line. Nothing if it isn't limited.
 */
export function widestOf(style) {
  const { maxWidth } = style
  if (style.position === 'absolute' || style.width != null || (maxWidth != null && typeof maxWidth !== 'number') || style.flexBasis != null || style.aspectRatio != null) return
  if (style.$$css && Object.keys(style).some(name => name === style[name] && /(?:^|[\s:])(?:-m|w-|max-w-|size-|basis-|aspect-|absolute)/.test(name))) return
  const margins = sides.map(names => names.map(name => style[name]).find(value => value != null)).filter(value => value && value !== 'auto')
  const whole = margins.length ? `calc(100%${margins.map(value => ` - ${typeof value === 'number' ? `${value}px` : value}`).join('')})` : '100%'
  return maxWidth == null ? whole : `min(${whole}, ${maxWidth}px)`
}
