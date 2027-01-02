// What modifiers do to a view. Some change how everything in it is drawn, which goes through a context and CSS, and the others
// put something around it, in their order.
import { createContext, forwardRef, useContext, useEffect, useLayoutEffect, useRef } from 'react'
import { css, cssColor, font as plainFont, look } from '../../kit/style'
import { useLongPress } from '../../kit/popup'
import { placed } from './layout'
import { timing } from './state'

css(`
.ui-back{position:absolute;inset:0;z-index:-1;pointer-events:none}
[data-edge*=t]>.ui-back.far{top:calc(-1*var(--ui-top))}
[data-edge*=b]>.ui-back.far{bottom:calc(-1*var(--ui-bottom))}
.ui-front{position:absolute;inset:0;pointer-events:none;border-radius:inherit}
.ui-anim,.ui-anim *{transition:transform var(--anim),opacity var(--anim),background-color var(--anim),color var(--anim),width var(--anim),height var(--anim),padding var(--anim),border-radius var(--anim),filter var(--anim)}
.ui-redacted :is(.ui-text,svg,img){color:transparent!important;background:var(--fill)!important;border-radius:4px}
.ui-redacted svg *{opacity:0}
`)

export const Env = createContext({})
export const useEnv = () => useContext(Env)

const styles = { largeTitle: [34, 41], title: [28, 34], title2: [22, 28], title3: [20, 25], headline: [17, 22, 600], body: [17, 22], callout: [16, 21], subheadline: [15, 20], footnote: [13, 18], caption: [12, 16], caption2: [11, 13] }
const weights = { ultraLight: 100, thin: 200, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800, black: 900 }
const designs = { rounded: 'ui-rounded, "SF Pro Rounded", "Demo Rounded"', serif: 'ui-serif, "New York", Georgia', monospaced: 'ui-monospace, Menlo, monospace' }
export const fontOf = ({ family, size, weight, design, textStyle, smallCaps, leading }) => {
  const [own, line, heavy] = styles[textStyle] ?? [size ?? 17, Math.round((size ?? 17) * 1.2 * 2) / 2], real = family && size ? size : own
  return {
    fontSize: real, lineHeight: `${(real === own ? line : real * 1.2) + (leading === 'tight' ? -2 : leading === 'loose' ? 2 : 0)}px`, fontWeight: weights[weight] ?? heavy ?? 400,
    ...(family && { fontFamily: `"${family}", ${plainFont}` }), ...(!family && designs[design] && { fontFamily: `${designs[design]}, ${plainFont}` }), ...(smallCaps && { fontVariantCaps: 'small-caps' }),
  }
}
/** The name of a weight, for the symbols next to a text. */
export const weightOf = ({ fontWeight = 400 } = {}) => Object.keys(weights).find(name => weights[name] === fontWeight) ?? 'regular'

export const colorOf = value => cssColor(value, true)
const point = ({ x = 0.5, y = 0.5 } = {}) => `${x * 100}% ${y * 100}%`, listOf = colors => (colors.length > 1 ? colors : [colors[0], colors[0]]).map(colorOf).join(',')
/** A style that fills something, as a CSS background. */
export function paintOf(style) {
  if (style == null) return undefined
  if (typeof style !== 'object' || !style.type) return colorOf(style)
  const { type, colors = [], startPoint: from = { x: 0.5, y: 0 }, endPoint: to = { x: 0.5, y: 1 } } = style
  if (type === 'color') return colorOf(style.color)
  if (type === 'hierarchical') return colorOf(style.hierarchical ?? style.style)
  if (type === 'linearGradient') return `linear-gradient(${Math.round(Math.atan2(to.x - from.x, from.y - to.y) * 1800 / Math.PI) / 10}deg,${listOf(colors)})`
  if (type === 'radialGradient') return `radial-gradient(circle at ${point(style.center)},${(colors.length > 1 ? colors : [colors[0], colors[0]]).map((one, index, { length }) => `${colorOf(one)} ${style.startRadius + (style.endRadius - style.startRadius) * index / (length - 1)}px`).join(',')})`
  if (type === 'angularGradient') return `conic-gradient(from 90deg at ${point(style.center)},${listOf(colors)})`
  return undefined
}
/** What gives something a background: a class for a material, or a style. */
export const backdrop = style => (style?.type === 'material' ? { className: `mw-${style.material}` } : { style: { background: paintOf(style) } })
const solid = style => (style?.colors ? colorOf(style.colors[0]) : paintOf(style))

export function shapeOf({ shape, cornerRadius, cornerSize } = {}) {
  return { circle: '50%', ellipse: '50%', capsule: '9999px', rectangle: 0, containerRelativeShape: 'inherit' }[shape] ?? cornerRadius ?? cornerSize?.width ?? (shape === 'roundedRectangle' ? 8 : 0)
}

// What goes to everything in a view. The innermost one counts, which is the first.
const passed = {
  foregroundColor: ({ color }) => ({ ink: color ?? undefined }), foregroundStyle: ({ style, styleType, hierarchicalStyle, ...rest }) => ({ ink: styleType ? { ...rest, type: styleType, style: hierarchicalStyle ?? style } : style }), tint: ({ tint, color }) => ({ tint: tint ?? color }),
  font: font => ({ font: fontOf(font) }), buttonStyle: ({ style }) => ({ buttonStyle: style }), buttonBorderShape: shape => ({ buttonShape: shape }), toggleStyle: ({ style }) => ({ toggleStyle: style }),
  menuStyle: ({ style }) => ({ menuStyle: style }), menuIndicator: ({ visibility }) => ({ menuIndicator: visibility }), controlSize: ({ size }) => ({ controlSize: size }), imageScale: ({ scale }) => ({ imageScale: scale }),
  labelStyle: ({ style }) => ({ labelStyle: style }), labelsHidden: () => ({ labelsHidden: true }), textFieldStyle: ({ style }) => ({ fieldStyle: style }), pickerStyle: ({ style }) => ({ pickerStyle: style }), datePickerStyle: ({ style }) => ({ dateStyle: style }),
  progressViewStyle: ({ style }) => ({ progressStyle: style }), gaugeStyle: ({ style }) => ({ gaugeStyle: style }), listStyle: ({ style }) => ({ listStyle: style }), tabViewStyle: style => ({ tabStyle: style }), indexViewStyle: style => ({ indexStyle: style }),
  lineLimit: limit => ({ lineLimit: limit }), truncationMode: ({ mode }) => ({ truncation: mode }), submitLabel: ({ submitLabel }) => ({ submitLabel }), keyboardType: ({ keyboardType }) => ({ keyboardType }), autocorrectionDisabled: ({ disabled }) => ({ noCorrection: disabled ?? true }),
  textInputAutocapitalization: ({ autocapitalization }) => ({ capitalization: autocapitalization }), textContentType: ({ textContentType }) => ({ contentType: textContentType }), onSubmit: ({ eventListener }) => ({ onSubmit: eventListener }),
  scrollDisabled: ({ disabled }) => ({ noScroll: disabled ?? true }), scrollContentBackground: ({ visible }) => ({ scrollBackground: visible }), listRowSpacing: ({ spacing }) => ({ rowSpacing: spacing }), listSectionSpacing: ({ spacing, value }) => ({ sectionSpacing: spacing === 'custom' ? value : spacing === 'compact' ? 12 : undefined }),
  headerProminence: ({ prominence }) => ({ prominence }), symbolEffect: effect => ({ symbolEffect: effect }), renderingMode: ({ mode }) => ({ renderingMode: mode }), contentTransition: change => ({ transition: change }), menuActionDismissBehavior: ({ behavior }) => ({ keepsMenu: behavior === 'disabled' }),
  moveDisabled: ({ disabled }) => ({ noMove: disabled ?? true }), deleteDisabled: ({ disabled }) => ({ noDelete: disabled ?? true }), symbolRenderingMode: ({ mode }) => ({ symbolMode: mode }),
}
// What is for the row of a list that a view is in, and not for the view.
const ofRow = { listRowBackground: 'background', listRowSeparator: 'separator', listRowSeparatorTint: 'separatorTint', listRowInsets: 'insets', badge: 'badge', badgeProminence: 'badgeProminence', tag: 'tag' }
// What a sheet, a screen or a list reads from what is in it.
const upward = new Set(['presentationDetents', 'presentationDragIndicator', 'presentationCornerRadius', 'presentationBackground', 'presentationBackgroundInteraction', 'interactiveDismissDisabled', 'navigationTitle', 'navigationBarTitleDisplayMode', 'toolbarTitleDisplayMode', 'searchable'])

/** Sorts modifiers out: what they give to what is in the view, as `env` and as `css`, what is for its row, and for what is around it. */
export function read(modifiers, outer) {
  const env = {}, css = {}, row = {}, up = {}
  let isBold, isItalic, spacing
  for (const one of modifiers) {
    if (!one?.$type) continue
    const { $type: type } = one, given = passed[type]?.(one)
    for (const name in given) if (!(name in env)) env[name] = given[name]
    if (ofRow[type]) row[ofRow[type]] ??= one
    if (upward.has(type)) up[type] ??= one
    if (type === 'disabled') env.disabled ||= one.disabled ?? true
    else if (type === 'bold') isBold = true
    else if (type === 'italic') isItalic = true
    else if (type === 'environment') { if (one.key === 'colorScheme') env.scheme ??= one.value; else env[one.key] ??= one.value } else if (type === 'preferredColorScheme' && one.colorScheme) env.scheme ??= one.colorScheme
    else if (type === 'redacted') env.redacted ??= true
    else if (type === 'unredacted') env.redacted ??= false
    else if (type === 'multilineTextAlignment') css.textAlign ??= { leading: 'start', trailing: 'end' }[one.alignment] ?? 'center'
    else if (type === 'kerning') css.letterSpacing ??= one.value
    else if (type === 'textCase') css.textTransform ??= one.value
    else if (type === 'lineHeight') css.lineHeight ??= `${one.value}px`
    else if (type === 'lineSpacing') spacing ??= one.value
    else if (type === 'monospacedDigit') css.fontVariantNumeric ??= 'tabular-nums'
    else if (type === 'textSelection' && one.value) Object.assign(css, { userSelect: 'text', WebkitUserSelect: 'text', cursor: 'text' })
    else if ((type === 'underline' || type === 'strikethrough') && one.isActive !== false) {
      css.textDecorationLine = `${css.textDecorationLine ?? ''} ${type === 'underline' ? 'underline' : 'line-through'}`.trim()
      css.textDecorationStyle = { dash: 'dashed', dot: 'dotted' }[one.pattern] ?? 'solid'
      if (one.color) css.textDecorationColor = colorOf(one.color)
    }
  }
  if (outer.disabled) env.disabled = true
  if (isBold || isItalic) env.font = { ...(env.font ?? outer.font ?? fontOf({})), ...(isBold && { fontWeight: Math.max((env.font ?? outer.font)?.fontWeight ?? 400, (env.font ?? outer.font)?.fontSize >= 22 ? 700 : 600) }), ...(isItalic && { fontStyle: 'italic' }) }
  const line = css.lineHeight ?? (spacing === undefined ? undefined : `${Number.parseFloat((env.font ?? outer.font)?.lineHeight ?? 22) + spacing}px`)
  Object.assign(css, env.font, line && { lineHeight: line })
  if (env.ink !== undefined) {
    const paint = paintOf(env.ink)
    if (!env.ink?.colors) css.color = paint
  }
  if (env.tint !== undefined) css['--tint'] = solid(env.tint)
  return { env, css, row, up }
}

const origin = { zero: '0 0', topLeading: '0 0', top: '50% 0', topTrailing: '100% 0', leading: '0 50%', trailing: '100% 50%', bottomLeading: '0 100%', bottom: '50% 100%', bottomTrailing: '100% 100%' }
const inset = value => (value === 'default' ? 16 : value)
const length = value => (value === Infinity ? undefined : value)

function Taps({ tap, long, time = 0.5, children, ...rest }) {
  const press = useLongPress(long, time * 1000)
  return <div {...rest} {...press} onClick={tap && (event => { event.stopPropagation(); tap({}) })}>{children}</div>
}
function Seen({ on, off, children }) {
  const latest = useRef()
  latest.current = off
  useEffect(() => { on?.({}); return () => latest.current?.({}) }, [])
  return children
}
function Measured({ on, children }) {
  const element = useRef(), latest = useRef(on)
  latest.current = on
  useEffect(() => {
    const observer = new ResizeObserver(() => { const { x, y, width, height } = element.current.getBoundingClientRect(); latest.current({ x, y, width, height }) })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [])
  return <div ref={element} data-u="z">{children}</div>
}
/** Animates what changes in it, but only from when the value it goes by has changed. */
function Animated({ animation, animatedValue, children }) {
  const element = useRef(), last = useRef(animatedValue), { time, curve, delay } = timing(animation)
  useLayoutEffect(() => {
    if (last.current === animatedValue) return
    last.current = animatedValue
    const timer = setTimeout(() => element.current?.classList.remove('ui-anim'), (time + delay) * 1000 + 50)
    return () => clearTimeout(timer)
  }, [animatedValue])
  // The class has to be there before the new styles are.
  if (last.current !== animatedValue) element.current?.classList.add('ui-anim')
  return <div ref={element} data-u="z" style={{ '--anim': `${time}s ${curve} ${delay}s` }}>{children}</div>
}

const transforms = {
  scaleEffect: ({ scale = 1, x = scale, y = scale }) => `scale(${x},${y})`, rotationEffect: ({ angle = 0 }) => `rotate(${angle}deg)`, offset: ({ x = 0, y = 0 }) => `translate(${x}px,${y}px)`,
  rotation3DEffect: ({ angle, axisX, axisY, axisZ, perspective }) => `perspective(${500 / (perspective || 1)}px) rotate3d(${axisX},${axisY},${axisZ},${angle}deg)`,
}
const filters = {
  blur: ({ radius }) => `blur(${radius}px)`, brightness: ({ amount }) => `brightness(${1 + amount})`, contrast: ({ amount }) => `contrast(${amount})`, saturation: ({ amount }) => `saturate(${amount})`,
  hueRotation: ({ angle }) => `hue-rotate(${angle}deg)`, colorInvert: ({ inverted }) => `invert(${inverted === false ? 0 : 1})`, grayscale: ({ amount }) => `grayscale(${amount})`,
  shadow: ({ color, radius = 0, x = 0, y = 0 }) => `drop-shadow(${x}px ${y}px ${radius}px ${colorOf(color) ?? 'rgba(0,0,0,.33)'})`,
}
const aria = {
  accessibilityLabel: ({ label }) => ({ 'aria-label': label }), accessibilityHint: ({ hint }) => ({ 'aria-description': hint }), accessibilityValue: ({ value }) => ({ 'aria-valuetext': value }),
  accessibilityHidden: ({ hidden }) => ({ 'aria-hidden': hidden ?? true }), accessibilityIdentifier: ({ identifier }) => ({ 'data-testid': identifier }), id: ({ id }) => ({ 'data-id': id }),
  accessibilityAddTraits: ({ traits }) => (traits.includes('isHeader') ? { role: 'heading' } : traits.includes('isButton') ? { role: 'button' } : {}),
}

const layers = {
  padding(child, one) {
    const { all, horizontal = all, vertical = all, top = vertical, bottom = vertical, leading = horizontal, trailing = horizontal } = one
    const isPlain = [top, bottom, leading, trailing].every(side => side === undefined), side = value => (isPlain ? 16 : inset(value) ?? 0)
    return <div data-u="z" data-pad={side(top) || side(bottom) ? '' : undefined} style={{ paddingBlock: `${Math.max(side(top), 0)}px ${Math.max(side(bottom), 0)}px`, paddingInline: `${Math.max(side(leading), 0)}px ${Math.max(side(trailing), 0)}px`, ...([top, bottom, leading, trailing].some(one => one < 0) && { margin: `${Math.min(side(top), 0)}px ${Math.min(side(trailing), 0)}px ${Math.min(side(bottom), 0)}px ${Math.min(side(leading), 0)}px` }) }}>{child}</div>
  },
  frame(child, { width, height, minWidth, maxWidth, minHeight, maxHeight, alignment }) {
    const isFixed = width != null || height != null, style = { placeItems: placed(alignment) }
    if (isFixed) return <div data-u="z" data-n={`${width != null ? 'x' : ''}${height != null ? 'y' : ''}`} style={{ ...style, width, height, flexShrink: 0 }}>{child}</div>
    return <div data-u="z" data-g={`${maxWidth == null ? '' : 'x'}${maxHeight == null ? '' : 'y'}`} style={{ ...style, minWidth: length(minWidth), maxWidth: length(maxWidth), minHeight: length(minHeight), maxHeight: length(maxHeight) }}>{child}</div>
  },
  containerRelativeFrame: (child, { axes, count, span = 1, spacing = 0, alignment }) => {
    const part = count ? `calc((100cqw - ${(count - 1) * spacing}px) * ${span / count} + ${(span - 1) * spacing}px)` : '100cqw'
    return <div data-u="z" data-g={axes === 'vertical' ? 'y' : ''} style={{ placeItems: placed(alignment), flexShrink: 0, ...(axes !== 'vertical' && { width: part }), ...(axes !== 'horizontal' && { minHeight: '100%' }) }}>{child}</div>
  },
  fixedSize: (child, { horizontal = true, vertical = true }) => <div data-u="z" data-n={`${horizontal ? 'x' : ''}${vertical ? 'y' : ''}`} style={{ flexShrink: 0, ...(horizontal && { width: 'max-content' }) }}>{child}</div>,
  background(child, { color, style = color, shape, ...rest }) {
    const back = backdrop(style)
    return <div data-u="z" style={{ isolation: 'isolate' }}>{child}<div className={`ui-back ${shape ? '' : 'far'} ${back.className ?? ''}`} style={{ ...back.style, borderRadius: shape && shapeOf({ shape, ...rest }) }} /></div>
  },
  backgroundOverlay: (child, { color }) => <div data-u="z" style={{ isolation: 'isolate' }}>{child}<div className="ui-back" style={{ background: colorOf(color) }} /></div>,
  overlay: (child, { color }) => <div data-u="z">{child}<div className="ui-front" style={{ background: colorOf(color) }} /></div>,
  cornerRadius: (child, { radius }) => <div data-u="z" style={{ borderRadius: radius, overflow: 'hidden' }}>{child}</div>,
  clipShape: (child, one) => <div data-u="z" style={{ overflow: 'hidden', ...(one.shape === 'circle' ? { clipPath: 'circle(closest-side)' } : { borderRadius: shapeOf({ shape: 'rectangle', ...one }) }) }}>{child}</div>,
  clipped: (child, { clipped }) => <div data-u="z" style={clipped === false ? undefined : { overflow: 'hidden' }}>{child}</div>,
  border: (child, { content, color, width = 1 }) => <div data-u="z">{child}<div className="ui-front" style={{ border: `${width}px solid ${solid(content) ?? colorOf(color) ?? 'currentColor'}` }} /></div>,
  strokeBorder: (child, { content, style: { lineWidth = 1, dash } = {}, shape = 'rectangle', ...rest }) => <div data-u="z">{child}<div className="ui-front" style={{ border: `${lineWidth}px ${dash?.length ? 'dashed' : 'solid'} ${solid(content) ?? 'currentColor'}`, borderRadius: shapeOf({ shape, ...rest }) }} /></div>,
  opacity: (child, { value }) => <div data-u="z" style={{ opacity: value }}>{child}</div>,
  hidden: (child, { hidden }) => <div data-u="z" style={{ visibility: hidden === false ? undefined : 'hidden' }}>{child}</div>,
  zIndex: (child, { index }) => <div data-u="z" style={{ zIndex: index }}>{child}</div>,
  aspectRatio: (child, { ratio }) => <div data-u="z" style={ratio ? { aspectRatio: ratio, width: '100%', maxWidth: '100%', maxHeight: '100%' } : undefined}>{child}</div>,
  layoutPriority: (child, { priority }) => <div data-u="z" style={{ flexShrink: priority > 0 ? 0 : 99 }}>{child}</div>,
  glassEffect: (child, { glass: { variant = 'regular', tint, interactive } = {}, shape = 'capsule', cornerRadius }) => (variant === 'identity' ? child : <div data-u="z" className={`mw-glass ${variant === 'clear' ? 'clear' : ''} ${interactive ? 'ui-press' : ''}`} style={{ borderRadius: shapeOf({ shape, cornerRadius }), ...(tint && { background: `color-mix(in srgb,${colorOf(tint)} 75%,transparent)` }) }}>{child}</div>),
  onTapGesture: (child, { eventListener }) => <Taps data-u="z" tap={eventListener}>{child}</Taps>,
  onLongPressGesture: (child, { eventListener, minimumDuration }) => <Taps data-u="z" long={() => eventListener({})} time={minimumDuration}>{child}</Taps>,
  onAppear: (child, { eventListener }) => <Seen on={eventListener}>{child}</Seen>,
  onDisappear: (child, { eventListener }) => <Seen off={eventListener}>{child}</Seen>,
  onGeometryChange: (child, { eventListener }) => <Measured on={eventListener}>{child}</Measured>,
  animation: (child, one) => <Animated {...one}>{child}</Animated>,
  ignoreSafeArea: child => <div data-u="z" style={{ marginBlock: 'calc(-1*var(--ui-top)) calc(-1*var(--ui-bottom))' }}>{child}</div>,
}
layers.mask = layers.clipShape

/** Puts what modifiers do around a view. */
export function wrap(child, modifiers) {
  modifiers.forEach((one, index) => {
    const { $type: type } = one ?? {}, key = `${type}${index}`
    if (layers[type]) child = layers[type](child, one)
    else if (transforms[type]) child = <div data-u="z" style={{ transform: transforms[type](one), transformOrigin: origin[one.anchor] }}>{child}</div>
    else if (filters[type]) child = <div data-u="z" style={{ filter: filters[type](one) }}>{child}</div>
    else if (aria[type]) child = <div data-u="z" key={key} {...aria[type](one)}>{child}</div>
  })
  return child
}

/** The row of a list around a view, which lists.js draws. */
export const rows = { Row: ({ children }) => children }

/**
 * A native view: `draw` gets its props, with `env` for what it has from around it. One that is `open` is not
 * there itself, so its modifiers go to everything in it. They are all done here, and `modifiers` is for those a view reads itself.
 */
export function view(draw, { open } = {}) {
  return forwardRef(function Native({ modifiers, onGlobalEvent, ...props }, ref) {
    const outer = useEnv()
    if (outer.isOff) return null
    const own = Array.isArray(modifiers) ? modifiers.filter(Boolean) : [], list = outer.given ? [...own, ...outer.given] : own
    if (open) return <Env.Provider value={own.length ? { ...outer, given: list } : outer}>{draw({ ...props, modifiers: own, env: outer, nativeRef: ref })}</Env.Provider>
    const { env, css, row, up } = read(list, outer), hasUp = Object.keys(up).length > 0
    useLayoutEffect(() => { if (hasUp) outer.up?.(up) })
    const inner = { ...outer, ...env, given: undefined, row: false, asRow: false, inRow: !!(outer.row || outer.asRow) }
    let drawn = wrap(draw({ ...props, modifiers: list, env: inner, css, nativeRef: ref }), list)
    if (env.redacted !== undefined || env.scheme) drawn = <div data-u="c" className={`${env.scheme ? look(env.scheme) : ''} ${env.redacted ? 'ui-redacted' : ''}`}>{drawn}</div>
    if (Object.keys(css).length) drawn = <div data-u="c" style={css}>{drawn}</div>
    if (outer.row) drawn = <rows.Row {...row}>{drawn}</rows.Row>
    else if (row.tag) drawn = <div data-u="c" data-tag={JSON.stringify(row.tag.tag)}>{drawn}</div>
    return <Env.Provider value={inner}>{drawn}</Env.Provider>
  })
}
