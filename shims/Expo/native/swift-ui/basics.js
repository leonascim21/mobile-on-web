// The views of SwiftUI that most others are made of.
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { Linking, Share, View } from 'react-native'
import { Bar, Slider, Spinner, Stepper, Switch } from '../../kit/controls'
import { useMask } from '../../kit/mask'
import { MenuGap, MenuItem, useClose } from '../../kit/popup'
import { cssColor, css, look, range, useLook } from '../../kit/style'
import { effectOf, Icon } from '../../symbols'
import { glass } from '../../made-for'
import { arrange, placed, sides } from './layout'
import { colorOf, Env, fontOf, paintOf, useEnv, view, weightOf } from './modifiers'
import { Place, SlotScope, useSlots } from './slots'
import { shared, useShared } from './state'

css(`
.ui-text{white-space:pre-wrap;overflow-wrap:break-word;min-width:0}
.ui-text a{color:var(--tint);text-decoration:none}
.ui-label{display:flex;align-items:center;gap:8px;min-width:0}
.ui-label>.ui-icon{display:grid;place-items:center;flex:none}
.mw .ui-button{display:flex;align-items:center;justify-content:center;gap:6px;touch-action:manipulation;transition:opacity .2s;text-align:center;flex-shrink:1;max-width:100%}
.mw .ui-button:active:not(:disabled){opacity:.35;transition:none}
.mw .ui-button.filled{padding:${glass ? '8px 16px' : '7px 12px'};min-height:${glass ? 38 : 34}px;border-radius:var(--round,${glass ? '99px' : '7px'});background:var(--fill3)}
.mw .ui-button.filled.mini,.mw .ui-button.filled.small{padding:4px 10px;min-height:${glass ? 31 : 28}px;font-size:15px;line-height:20px;--corner:14px}
.mw .ui-button.filled.large,.mw .ui-button.filled.extraLarge{padding:14px 20px;min-height:${glass ? 52 : 50}px;${glass ? '' : 'border-radius:var(--round,12px)'}}
.mw .ui-button.filled.extraLarge{min-height:60px}
.mw .ui-button.filled:active:not(:disabled){opacity:.7}
.mw .ui-button.round{padding:0;aspect-ratio:1;min-width:${glass ? 38 : 34}px;border-radius:50%}
.mw .ui-button.round.large{min-width:52px}
.mw .ui-button.mw-glass{position:relative}
.ui-press,.mw .ui-button.mw-glass{transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.ui-press:active,.mw .ui-button.mw-glass:active:not(:disabled){transform:scale(1.06);opacity:1}
.ui-field{width:100%;min-width:20px;display:block;cursor:text!important;user-select:text!important;-webkit-user-select:text!important;resize:none;background:none}
.ui-field::placeholder{color:var(--label3);opacity:1}
.ui-field:disabled{color:var(--label3);-webkit-text-fill-color:var(--label3)}
.ui-field,.ui-field:focus{caret-color:var(--tint)}
.ui-box{border:.5px solid var(--label4);border-radius:6px;padding:5.5px 7px;background:var(--background)}
.ui-gauge{display:grid;place-items:center;position:relative;width:58px;height:58px}
`)

/** What a view reads of a tint or ink, as one colour. */
const inkOf = ink => (ink?.colors ? colorOf(ink.colors[0]) : paintOf(ink))

export const HostView = view(({ children, style, colorScheme, seedColor, layoutDirection, alignment, matchContentsVertical, matchContentsHorizontal, fitContentsVertical, fitContentsHorizontal, useViewportSizeMeasurement: isWide, onLayoutContent, ignoreSafeArea, nativeRef, modifiers, env, css: _, ...rest }) => {
  const box = useRef(), own = useLook(), isAtTop = 'fitContentsVertical' in rest || fitContentsVertical !== undefined || alignment
  useLayoutEffect(() => arrange(box.current), [])
  useLayoutEffect(() => {
    // The bars of the phone are over a host that is under them, and what scrolls in it goes on below them.
    const element = box.current, place = () => {
      const box = element.parentElement?.getBoundingClientRect(), page = document.documentElement.getBoundingClientRect(), safe = side => Number.parseFloat(getComputedStyle(element).getPropertyValue(`--safe-${side}`)) || 0
      if (!box?.height) return
      const isFree = ignoreSafeArea === 'all' || ignoreSafeArea === 'container' || box.height < 200
      element.style.setProperty('--ui-top', `${isFree ? 0 : range(safe('top') - box.top, 0, safe('top'))}px`)
      element.style.setProperty('--ui-bottom', `${isFree ? 0 : range(box.bottom - page.bottom + safe('bottom'), 0, safe('bottom'))}px`)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element.parentElement)
    return () => observer.disconnect()
  }, [ignoreSafeArea])
  const latest = useRef(onLayoutContent)
  latest.current = onLayoutContent
  useEffect(() => {
    const observer = new ResizeObserver(([{ target }]) => latest.current?.({ nativeEvent: { width: target.offsetWidth, height: target.offsetHeight } }))
    if (latest.current) observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const isRight = layoutDirection === 'rightToLeft', across = matchContentsHorizontal || fitContentsHorizontal, down = matchContentsVertical || fitContentsVertical
  return (
    <View {...rest} ref={nativeRef} style={[across && { width: 'fit-content', maxWidth: '100%', alignSelf: 'flex-start' }, down && { height: 'auto', flexGrow: 0, flexShrink: 0 }, isWide && { width: '100%' }, style]}>
      <div ref={box} dir={isRight ? 'rtl' : undefined} className={`ui ${colorScheme ? look(colorScheme) : own}`} style={{ placeItems: isAtTop ? placed(alignment ?? 'topLeading') : 'center', ...(seedColor != null && { '--tint': cssColor(seedColor) }) }}>{children}</div>
    </View>
  )
})

/** A stack, which takes all the room there is in the axes of `greedy`. */
export const stack = (kind, greedy) => view(({ children, spacing, alignment, backgroundColor, useTapGesture, onTap, env }) => {
  const [x, y] = sides(alignment), isAcross = kind === 'h', isOver = kind === 'z'
  return (
    <div data-u={kind} data-g={greedy} style={{ ...(!isOver && spacing != null && { gap: spacing }), ...(isOver ? alignment && { placeItems: placed(alignment) } : { alignItems: isAcross ? y : x }), ...(backgroundColor && { background: cssColor(backgroundColor) }) }} onClick={useTapGesture ? () => onTap?.({ nativeEvent: {} }) : undefined}>
      <Env.Provider value={{ ...env, axis: kind }}>{children}</Env.Provider>
    </div>
  )
})
export const HStackView = stack('h'), VStackView = stack('v'), ZStackView = stack('z')
export const GroupView = view(({ children }) => children, { open: true })
export const SpacerView = view(({ minLength, env }) => <div data-u="s" style={{ ...(env.axis !== 'v' && { minHeight: 0 }), ...(env.axis === 'v' && { minWidth: 0 }), ...(minLength != null && { [env.axis === 'v' ? 'minHeight' : 'minWidth']: minLength }) }} />)
function Line() {
  const { place, axis } = useEnv()
  return place === 'menu' ? <MenuGap /> : <div data-u="d" role="separator" style={{ flex: 'none', background: 'var(--separator)', [axis === 'h' ? 'width' : 'height']: 0.5 }} />
}
export const DividerView = view(() => <Line />)

/** What is shown over a host, and laid out like it. */
export function Area({ children, className = '', style, ...rest }) {
  const box = useRef(), env = useEnv()
  useLayoutEffect(() => arrange(box.current), [])
  return <div ref={box} className={`ui ${className}`} style={style} {...rest}><Env.Provider value={{ up: env.up, scheme: env.scheme }}>{children}</Env.Provider></div>
}

/** A frame that React Native lays out again. */
export const RNHostView = view(({ children, matchContentsHorizontal, matchContentsVertical }) => (
  <div data-u="l" data-g={`${matchContentsHorizontal ? '' : 'x'}${matchContentsVertical ? '' : 'y'}`} style={{ display: 'flex', flexDirection: 'column', color: 'var(--label)' }}>
    <Env.Provider value={{}}>{children}</Env.Provider>
  </div>
))

const marks = /\*\*(\S|\S.*?\S)\*\*|\b__(\S|\S.*?\S)__\b|\*(\S|\S.*?\S)\*|\b_(\S|\S.*?\S)_\b|~~(.+?)~~|`(.+?)`|\[(.+?)\]\((.+?)\)/
/** The bit of Markdown that a text knows. */
function marked(text) {
  const found = marks.exec(text)
  if (!found) return text
  const [all, strong, strong2, soft, soft2, gone, code, link, address] = found, inner = marked(strong ?? strong2 ?? soft ?? soft2 ?? gone ?? code ?? link)
  return <>{text.slice(0, found.index)}{strong || strong2 ? <b style={{ fontWeight: 600 }}>{inner}</b> : soft || soft2 ? <i>{inner}</i> : gone ? <s>{inner}</s> : code ? <code style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>{code}</code> : <a href={/^https?:/i.test(address) ? address : undefined} onClick={event => { event.preventDefault(); event.stopPropagation(); Linking.openURL(address) }}>{inner}</a>}{marked(text.slice(found.index + all.length))}</>
}
const clock = (seconds, digits = 1) => { const total = Math.max(Math.floor(seconds), 0), h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, s = String(total % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${String(m).padStart(digits, '0')}:${s}` }
/** The two largest parts of a time, as in "2 min, 5 sec". */
function spanned(seconds) {
  const parts = [], units = [['yr', 31536000], ['mth', 2592000], ['wk', 604800], ['day', 86400], ['hr', 3600], ['min', 60], ['sec', 1]]
  for (const [name, size] of units) if (seconds >= size && parts.length < 2) { parts.push(`${Math.floor(seconds / size)} ${name}${name === 'day' && seconds >= 2 * size ? 's' : ''}`); seconds %= size } else if (parts.length) break
  return parts.join(', ') || '0 sec'
}
function Time({ date, kind, interval, down = true, pause }) {
  const [now, setNow] = useState(Date.now), isStill = pause != null || kind === 'date' || kind === 'time'
  useEffect(() => {
    if (isStill) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [isStill])
  if (interval) { const at = range(pause ?? now, interval.lower, interval.upper); return clock((down ? Math.ceil((interval.upper - at) / 1000) : (at - interval.lower) / 1000)) }
  const far = Math.abs(now - date) / 1000
  if (kind === 'timer') return clock(far)
  if (kind === 'relative') return spanned(far)
  if (kind === 'offset') return `${now >= date ? '+' : '−'}${spanned(far).split(',')[0]}`
  return new Intl.DateTimeFormat(undefined, kind === 'time' ? { timeStyle: 'short' } : { dateStyle: 'long' }).format(date)
}

/** A text by itself, for where there is no view around it. */
function Words({ children, css = {}, env = useEnv(), style }) {
  const { lineLimit: { limit, max = limit, min, reservesSpace } = {}, truncation, ink } = env, lines = max ?? undefined, Tag = env.inText ? 'span' : 'div'
  const clamp = !env.inText && lines ? (lines === 1 ? { whiteSpace: 'pre', overflow: 'hidden', textOverflow: truncation === 'head' ? 'clip' : 'ellipsis' } : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }) : undefined
  return (
    <Tag data-u={env.inText ? undefined : 'l'} className="ui-text" style={{ ...clamp, ...((reservesSpace || min) && { minHeight: `${reservesSpace ? limit : min}lh` }), ...(css.textDecorationLine && { textDecorationLine: css.textDecorationLine, textDecorationStyle: css.textDecorationStyle, textDecorationColor: css.textDecorationColor }),
      ...(ink?.colors && { background: paintOf(ink), WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }), ...(env.inText && { color: css.color, fontSize: css.fontSize, fontWeight: css.fontWeight, fontStyle: css.fontStyle, fontFamily: css.fontFamily }), ...style }}>{children}</Tag>
  )
}
export const TextView = view(({ text, children, markdownEnabled, date, dateStyle = 'date', timerInterval, countsDown, pauseTime, size, weight, design, lineLimit, color, css: own, env }) => {
  const words = date != null || timerInterval ? <Time date={date} kind={dateStyle} interval={timerInterval} down={countsDown} pause={pauseTime} /> : text != null ? (markdownEnabled ? marked(text) : text) : children
  if (env.place === 'menu' && !env.inText) return <span className="mw-words">{words}</span>
  const style = size || weight || design ? { ...fontOf({ size, weight, design }), ...(color != null && { color: cssColor(color) }) } : color != null ? { color: cssColor(color) } : undefined
  return <Words css={own} env={lineLimit ? { ...env, lineLimit: { limit: lineLimit } } : env} style={style}><Env.Provider value={{ ...env, inText: true }}>{words}</Env.Provider></Words>
})

/** A symbol as the font and the styles around it say. */
function Glyph({ name, size, color, scale, ...rest }) {
  const env = useEnv(), { symbolEffect: effect, symbolMode } = env, isActive = useShared(effect?.isActive), value = useShared(effect?.value), { repeat, count, speed } = effect?.options ?? {}
  const kind = effect?.effect?.effect, isOngoing = ['pulse', 'variableColor', 'breathe', 'rotate'].includes(kind) && effect.value === undefined
  const isOn = effect && (effect.isActive === undefined || isActive) && (effect.value === undefined || value !== undefined), first = useRef(value)
  const animation = isOn && (effect.value === undefined || value !== first.current) ? effectOf(kind, { direction: effect.effect.direction ?? effect.effect.scale, speed, count: repeat === 'continuous' || isOngoing ? 'infinite' : count ?? repeat?.count ?? 1 }) : undefined
  return <Icon key={effect?.value === undefined ? undefined : String(value)} name={name} size={size ?? env.font?.fontSize ?? 17} weight={weightOf(env.font)} scale={scale ?? env.imageScale} type={symbolMode} color={color ?? (env.ink?.colors ? inkOf(env.ink) : 'currentColor')} {...rest} style={{ animation, ...rest.style }} />
}

export const ImageView = view(({ systemName, assetName, uiImage, size, color, onTap, useTapGesture, modifiers, env }) => {
  const has = type => modifiers.find(one => one?.$type === type), isResizable = has('resizable'), fit = has('aspectRatio')
  const tap = useTapGesture ? () => onTap?.({ nativeEvent: {} }) : undefined
  if (uiImage || assetName) {
    if (!uiImage) return null
    const style = isResizable ? { width: '100%', height: '100%', objectFit: fit ? (fit.contentMode === 'fill' ? 'cover' : 'contain') : 'fill' } : { maxWidth: '100%', objectFit: 'contain' }
    return <div data-u="l" data-g={isResizable ? 'xy' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0, minHeight: 0 }} onClick={tap}><img src={uiImage} alt="" draggable={false} style={{ display: 'block', ...style, ...(env.renderingMode === 'template' && { filter: 'brightness(0)' }) }} /></div>
  }
  if (!systemName) return null
  if (env.place === 'menu') return <span className="mw-side"><Glyph name={systemName} size={17} color={cssColor(color)} /></span>
  return <div data-u="l" data-g={isResizable ? 'xy' : undefined} style={{ display: 'grid', placeItems: 'center', flexShrink: 0, minWidth: 0, minHeight: 0 }} onClick={tap}><Glyph name={systemName} size={size} color={cssColor(color)} {...(isResizable && { width: '100%', height: '100%', resizeMode: fit ? (fit.contentMode === 'fill' ? 'scaleAspectFill' : undefined) : 'scaleToFill' })} /></div>
})

/** A title with an icon before it, as the place it is in shows them. */
export function LabelRow({ title, symbol, icon, color }) {
  const env = useEnv(), { labelStyle, place, inRow, inButton } = env, hasIcon = (icon || symbol) && labelStyle !== 'titleOnly', hasTitle = title != null && !(labelStyle === 'iconOnly' && hasIcon)
  if (place === 'menu') return <>{icon || symbol ? <span className="mw-side">{icon ?? <Icon name={symbol} size={17} />}</span> : null}{title == null ? null : <span className="mw-words">{title}</span>}</>
  return (
    <div data-u="l" className="ui-label" aria-label={!hasTitle && typeof title === 'string' ? title : undefined} style={inRow ? { gap: 14 } : inButton ? { gap: 6 } : undefined}>
      {hasIcon ? <span className={`ui-icon ${inRow ? 'ui-lead' : ''}`} style={{ ...(inRow && { width: 28 }), color: color ?? (inRow && !env.ink && !env.disabled ? 'var(--tint)' : undefined) }}>{icon ?? <Glyph name={symbol} scale={inRow ? 'large' : undefined} />}</span> : null}
      {hasTitle ? (typeof title === 'string' ? <Words>{title}</Words> : title) : null}
    </div>
  )
}
export const LabelView = view(({ title, systemImage, color, children, env }) => {
  const slots = useSlots()
  return <SlotScope slots={slots}>{children}<LabelRow title={slots.has('title') ? <Place slots={slots} name="title" with={{ place: undefined, inText: env.place === 'menu' }} /> : title} symbol={systemImage} icon={slots.has('icon') ? <Place slots={slots} name="icon" with={{ place: undefined }} /> : undefined} color={cssColor(color)} /></SlotScope>
})

const roles = { cancel: 'Cancel', close: 'Close', destructive: 'Delete' }
/** A button where it is: in a menu, an alert, a bar, a row of a list, or by itself. */
export function Press({ label, symbol, role, onPress, children, style = {}, pressed }) {
  const env = useEnv(), close = useClose(), { place, buttonStyle: kind = 'automatic', controlSize = 'regular', disabled, inRow, tint, ink, buttonShape: shape } = env
  const press = event => { event?.stopPropagation(); onPress?.() }, isRed = role === 'destructive', hasLabel = label != null || symbol
  const named = hasLabel ? <LabelRow title={label} symbol={symbol} /> : children ?? (roles[role] ? (role === 'close' ? <Glyph name="xmark" /> : <LabelRow title={roles[role]} />) : null)
  const inner = <Env.Provider value={{ ...env, inButton: true, inRow: inRow && kind !== 'bordered', asRow: inRow && kind !== 'bordered', ...(ink === undefined && isRed && { ink: 'var(--red)' }) }}>{named}</Env.Provider>
  if (place === 'menu') return label != null ? <MenuItem title={label} symbol={symbol} destructive={isRed} disabled={disabled} keepsOpen={env.keepsMenu} onPress={onPress} /> : <button type="button" role="menuitem" disabled={disabled} className={`mw-item${isRed ? ' destructive' : ''}`} onClick={() => { if (!env.keepsMenu) close(); onPress?.() }}>{named}</button>
  if (place === 'alert') return <button type="button" disabled={disabled} className={isRed ? 'destructive' : role === 'cancel' ? 'cancel' : ''} onClick={() => { close(); onPress?.() }}>{label ?? named}</button>
  if (place === 'swipe') return <button type="button" className="ui-swipe" style={{ background: inkOf(tint) ?? (isRed ? 'var(--red)' : 'var(--gray)') }} onClick={() => { close(); onPress?.() }}><Env.Provider value={{ ...env, place: undefined, inRow: false, labelStyle: 'iconOnly' }}>{named}</Env.Provider></button>
  const isGlass = glass && (kind === 'glass' || kind === 'glassProminent'), isStrong = kind === 'borderedProminent' || kind === 'glassProminent', isFilled = isStrong || isGlass || kind === 'bordered' || kind === 'glass'
  const main = isRed ? 'var(--red)' : 'var(--tint)', isPlain = kind === 'plain'
  const color = disabled ? 'var(--label3)' : ink !== undefined ? undefined : isStrong ? '#fff' : isPlain || (isGlass && tint === undefined && !isRed) ? undefined : main
  const fill = disabled && isStrong ? 'var(--fill3)' : isStrong ? main : isGlass ? undefined : kind === 'bordered' && (tint !== undefined || isRed) ? `color-mix(in srgb,${main} 16%,transparent)` : undefined
  const round = shape?.shape === 'circle', corner = shape?.shape === 'roundedRectangle' ? `${shape.cornerRadius ?? (controlSize === 'large' ? 12 : 8)}px` : shape?.shape === 'capsule' ? '99px' : undefined
  return (
    <button type="button" data-u={inRow && !isFilled ? 'h' : 'z'} data-g={inRow && !isFilled ? 'x' : undefined} disabled={disabled} aria-pressed={pressed} onClick={press} className={`ui-button ${isFilled ? `filled ${controlSize}` : ''} ${isGlass && !isStrong ? 'mw-glass' : ''} ${round ? 'round' : ''} ${inRow && !isFilled ? 'ui-whole' : ''}`}
      style={{ color, background: fill, ...(corner && { '--round': corner }), ...(!isFilled && !inRow && controlSize === 'small' && { fontSize: 15 }), ...style }}>{inner}</button>
  )
}
const variants = { default: 'automatic', accessoryBar: 'plain', accessoryBarAction: 'plain', card: 'plain', link: 'borderless' }
export const ButtonView = view(({ label, text, systemImage, role, buttonRole, controlSize, variant, color, disabled, onButtonPress, onButtonPressed, children, env }) => {
  const button = <Press label={label ?? text} symbol={systemImage} role={role ?? buttonRole} onPress={() => (onButtonPress ?? onButtonPressed)?.({ nativeEvent: {} })}>{children}</Press>
  // Until SDK 54 these were props.
  if (variant === undefined && color == null && controlSize === undefined && !disabled) return button
  const isColored = color != null && !['borderedProminent', 'glassProminent', 'bordered'].includes(variant)
  return <Env.Provider value={{ ...env, buttonStyle: variants[variant] ?? variant ?? env.buttonStyle, controlSize: controlSize ?? env.controlSize, disabled: disabled || env.disabled, ...(color != null && { tint: cssColor(color) }), ...(isColored && { ink: cssColor(color) }) }}><div data-u="c" style={{ ...(color != null && { '--tint': cssColor(color) }), ...(isColored && { color: cssColor(color) }) }}>{button}</div></Env.Provider>
})

/** A label on the left and what belongs to it on the right. */
export const Pair = ({ label, children, top }) => <div data-u="h" data-g={label ? 'x' : undefined} style={{ gap: 8, justifyContent: 'space-between', ...(top && { alignItems: 'start' }) }}>{label ? <div data-u="v" style={{ alignItems: 'start', flex: '0 1 auto', minWidth: 0, gap: 0 }}>{label}</div> : null}{children}</div>

const ToggleRow = ({ isOn, label, symbol, onChange, children, color, kind }) => {
  const env = useEnv(), { place, toggleStyle = kind, disabled, labelsHidden, tint } = env
  if (place === 'menu') return <MenuItem title={label} symbol={symbol} isOn={!!isOn} disabled={disabled} keepsOpen={env.keepsMenu} onPress={() => onChange(!isOn)}>{label == null ? children : null}</MenuItem>
  if (toggleStyle === 'button') return <Env.Provider value={{ ...env, buttonStyle: isOn ? 'bordered' : 'borderless', tint: isOn ? tint ?? 'var(--tint)' : tint }}><Press label={label} symbol={symbol} pressed={!!isOn} onPress={() => onChange(!isOn)} style={isOn ? undefined : { padding: '8px 16px' }}>{children}</Press></Env.Provider>
  const text = label != null || symbol ? <LabelRow title={label} symbol={symbol} /> : children
  return <Pair label={labelsHidden ? null : text}><div data-u="l" style={{ display: 'flex' }}><Switch value={isOn} disabled={disabled} onChange={onChange} on={cssColor(color) ?? (tint === undefined ? undefined : 'var(--tint)')} aria-label={typeof label === 'string' ? label : undefined} /></div></Pair>
}
export const ToggleView = view(({ isOn, label, systemImage, onIsOnChange, children }) => {
  const [own, setOwn] = useState(false)
  return <ToggleRow isOn={isOn ?? own} label={label} symbol={systemImage} onChange={next => { setOwn(next); if (next !== isOn) onIsOnChange?.({ nativeEvent: { isOn: next } }) }}>{children}</ToggleRow>
})
export const SyncToggleView = view(({ isOn, label, systemImage, onIsOnChangeSync, children }) => {
  const value = useShared(isOn)
  return <ToggleRow isOn={value} label={label} symbol={systemImage} onChange={next => { shared(isOn)?.setValue({ value: next }); shared(onIsOnChangeSync)?.run(next) }}>{children}</ToggleRow>
})
export const SwitchView = view(({ value, label, variant, color, onValueChange }) => <ToggleRow isOn={value} label={label} kind={variant} color={color} onChange={next => onValueChange?.({ nativeEvent: { value: next } })} />)

export const SliderView = view(({ value, min = 0, max = 1, step, steps, lowerLimit, upperLimit, color, onValueChanged, onEditingChanged, children, env }) => {
  const [own, setOwn] = useState(value ?? min), last = useRef(value), count = useRef(0), slots = useSlots()
  // What it is told counts, until it is moved again.
  if (last.current !== value) { last.current = value; if (value !== undefined && value !== own) setOwn(value) }
  const edit = isEditing => onEditingChanged?.({ nativeEvent: { isEditing } })
  return (
    <SlotScope slots={slots}>{children}
      <div data-u="h" data-g="x">
        <Place slots={slots} name="minimum" />
        <div data-u="l" data-g="x"><Slider value={own} min={min} max={max} low={lowerLimit} high={upperLimit} step={step ?? (steps ? (max - min) / (steps + 1) : 0)} disabled={env.disabled} done={cssColor(color)} onStart={() => edit(true)} onEnd={() => edit(false)} onChange={next => { setOwn(next); onValueChanged?.({ nativeEvent: { value: next, eventCount: ++count.current } }) }} /></div>
        <Place slots={slots} name="maximum" />
      </div>
    </SlotScope>
  )
})
export const StepperView = view(({ label, value, defaultValue = 0, step = 1, min = -Infinity, max = Infinity, onValueChange, onValueChanged, children, env }) => {
  const [own, setOwn] = useState(value ?? defaultValue), last = useRef(value)
  if (last.current !== value) { last.current = value; if (value !== undefined && value !== own) setOwn(value) }
  const go = by => { const next = Number((own + by * step).toFixed(8)); if (next < min || next > max) return; setOwn(next); (onValueChange ?? onValueChanged)?.({ nativeEvent: { value: next } }) }
  return <Pair label={env.labelsHidden ? null : label ? <Words>{label}</Words> : children}><div data-u="l"><Stepper canLess={own - step >= min} canMore={own + step <= max} disabled={env.disabled} onStep={go} /></div></Pair>
})

export const ProgressView = view(({ value, progress = value, timerInterval, countsDown = true, color, variant, children, env }) => {
  const kind = env.progressStyle ?? variant, [now, setNow] = useState(Date.now), isTimed = !!timerInterval
  useEffect(() => {
    if (!isTimed) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [isTimed])
  const gone = isTimed ? range((now - timerInterval.lower) / (timerInterval.upper - timerInterval.lower), 0, 1) : 0, part = isTimed ? (countsDown ? 1 - gone : gone) : progress, tint = color == null ? undefined : { '--tint': cssColor(color) }
  const isRound = kind === 'circular' || (part == null && kind !== 'linear')
  if (isRound) return <div data-u="v" style={{ gap: 6, flexShrink: 0 }}>{part == null ? <Spinner size={{ large: 37, extraLarge: 37 }[env.controlSize] ?? 20} color={env.tint === undefined && color == null ? 'var(--label2)' : 'var(--tint)'} style={tint} /> : <Ring part={part} size={22} line={3} style={tint} />}{children}</div>
  return <div data-u="v" data-g="x" style={{ gap: 4, alignItems: 'stretch', ...tint }}>{children}<Bar part={part} />{isTimed ? <Words style={{ fontSize: 13, color: 'var(--label2)' }}>{clock((timerInterval.upper - range(now, timerInterval.lower, timerInterval.upper)) / 1000)}</Words> : null}</div>
})

/** A ring that is done up to a part. An open one has room below. */
function Ring({ part, size, line, open, colors, style, dot }) {
  const radius = (size - line) / 2, around = 2 * Math.PI * radius, whole = open ? 0.75 : 1, middle = size / 2, angle = (135 + 270 * part) * Math.PI / 180
  const circle = (length, color, opacity = 1, turn = 0) => <circle key={turn} cx={middle} cy={middle} r={radius} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={line} strokeLinecap="round" strokeDasharray={`${Math.max(length, 0.01) * around} ${around}`} transform={`rotate(${(open ? 135 : -90) + turn} ${middle} ${middle})`} style={{ transition: 'stroke-dasharray .3s' }} />
  // SVG has no colours that go around, so it is many short pieces.
  const pieces = 32, shade = at => { const place = at / (pieces - 1) * (colors.length - 1), from = Math.min(Math.floor(place), colors.length - 2); return `color-mix(in srgb,${colors[from + 1]} ${(place - from) * 100}%,${colors[from]})` }
  const shaded = () => Array.from({ length: pieces }, (_, at) => circle(whole / pieces, shade(at), 1, at * whole * 360 / pieces))
  return <svg width={size} height={size} style={style}>{dot ? (colors?.length > 1 ? shaded() : circle(whole, colors?.[0] ?? 'var(--tint)')) : <>{circle(whole, 'var(--tint)', 0.25)}{circle(whole * part, 'var(--tint)')}</>}{dot ? <circle cx={middle + radius * Math.cos(angle)} cy={middle + radius * Math.sin(angle)} r={line / 2 + 0.5} fill="var(--label)" stroke="var(--background)" strokeWidth="2.5" /> : null}</svg>
}
export const GaugeView = view(({ value, min = 0, max = 1, current, type, color, children, env }) => {
  const slots = useSlots(), old = current !== null && typeof current === 'object' ? current : undefined, low = typeof min === 'object' ? min?.value ?? 0 : min, high = typeof max === 'object' ? max?.value ?? 1 : max
  const part = range(((old?.value ?? value ?? 0) - low) / (high - low || 1), 0, 1), kind = env.gaugeStyle ?? type ?? 'automatic', paint = Array.isArray(color) ? color.map(one => cssColor(one)) : env.tint?.colors?.map(colorOf)
  const name = { default: 'automatic' }[kind] ?? kind, tint = color == null ? undefined : { '--tint': paint?.[0] ?? cssColor(color) }
  const words = (slot, one, style) => (one?.label ? <Words style={{ ...style, color: cssColor(one.color) ?? style?.color }}>{one.label}</Words> : <div data-u="c" style={style}><Place slots={slots} name={slot} /></div>)
  const small = { fontSize: 11, lineHeight: '13px', fontWeight: 500 }
  const isRound = name.startsWith('circular')
  return (
    <SlotScope slots={slots}>{children}
      {isRound ? (
        <div data-u="l" className="ui-gauge" role="meter" style={tint}>
          <div style={{ position: 'absolute', inset: 0 }}><Ring part={part} size={58} line={6} open={name === 'circular'} dot={name === 'circular'} colors={paint} /></div>
          <div style={{ fontSize: 20, lineHeight: '24px', fontWeight: 500, fontFamily: 'ui-rounded, "SF Pro Rounded", "Demo Rounded", inherit', transform: name === 'circular' ? 'translateY(-1px)' : undefined }}>{words('currentValue', old)}</div>
          {name === 'circular' ? <div style={{ position: 'absolute', bottom: 0, left: 13, right: 13, display: 'flex', justifyContent: 'space-between', ...small }}>{slots.has('minimumValue') || min?.label ? <>{words('minimumValue', typeof min === 'object' ? min : undefined)}{words('maximumValue', typeof max === 'object' ? max : undefined)}</> : <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}>{words('label')}</div>}</div> : null}
        </div>
      ) : (
        <div data-u="v" data-g="x" role="meter" style={{ gap: 4, ...tint }}>
          {name === 'linear' ? null : words('label')}
          <div data-u="h" data-g="x" style={{ gap: 6 }}>
            {words('minimumValue', typeof min === 'object' ? min : undefined)}
            <div data-u="l" data-g="x" style={{ position: 'relative', height: name === 'linear' ? 6 : 8, borderRadius: 4, background: name === 'linear' ? (paint ? `linear-gradient(90deg,${paint.join(',')})` : 'var(--tint)') : 'var(--fill3)' }}>
              {name === 'linear' ? <i style={{ position: 'absolute', top: -2, width: 10, height: 10, borderRadius: 5, border: '2px solid var(--background)', background: 'var(--label)', left: `calc((100% - 10px) * ${part})` }} /> : <i style={{ position: 'absolute', inset: '0 auto 0 0', borderRadius: 4, width: `${part * 100}%`, background: 'var(--tint)', transition: 'width .3s' }} />}
            </div>
            {words('maximumValue', typeof max === 'object' ? max : undefined)}
          </div>
          {name === 'linear' ? null : words('currentValue', old)}
        </div>
      )}
    </SlotScope>
  )
})

const keyboards = { 'email-address': 'email', numeric: 'numeric', 'phone-pad': 'tel', 'decimal-pad': 'decimal', url: 'url', 'web-search': 'search', 'ascii-capable-number-pad': 'numeric', emailAddress: 'email', numberPad: 'numeric', decimalPad: 'decimal', phonePad: 'tel' }
const contents = { username: 'username', password: 'current-password', newPassword: 'new-password', oneTimeCode: 'one-time-code', emailAddress: 'email', telephoneNumber: 'tel', name: 'name', givenName: 'given-name', familyName: 'family-name', postalCode: 'postal-code', URL: 'url' }
const field = isSecret => view(({ text, selection, onTextChange, onValueChange, onValueChanged, onTextChangeSync, onFocusChange, onFocusChanged, onSelectionChange, placeholder, autoFocus, maxLength, axis, defaultValue, multiline, numberOfLines, allowNewlines = true, keyboardType, autocorrection, children, env, nativeRef, modifiers }) => {
  const state = shared(text), value = useShared(text), [own, setOwn] = useState(defaultValue ?? ''), input = useRef(), slots = useSlots(), chosen = useShared(selection)
  const shown = state ? value ?? '' : own, isTall = axis === 'vertical' || multiline, isBox = (env.fieldStyle ?? '') === 'roundedBorder'
  const set = next => {
    if (next === (state ? state.now : own)) return
    if (state) state.setValue({ value: next })
    else setOwn(next)
    shared(onTextChangeSync)?.run(next)
    ;(onTextChange ?? onValueChange ?? onValueChanged)?.({ nativeEvent: { value: next } })
  }
  useImperativeHandle(nativeRef, () => ({
    setText: async next => set(next), clear: async () => set(''), focus: async () => input.current?.focus(), blur: async () => input.current?.blur(),
    setSelection: async (start, end) => { input.current?.focus(); input.current?.setSelectionRange(start, end) },
  }))
  useEffect(() => { if (autoFocus) input.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (chosen && document.activeElement === input.current) input.current.setSelectionRange(chosen.start, chosen.end) }, [chosen?.start, chosen?.end])
  useLayoutEffect(() => {
    if (!isTall) return
    const element = input.current, { min = 1, max = numberOfLines ?? env.lineLimit?.limit ?? Infinity, limit, reservesSpace } = env.lineLimit ?? {}, line = Number.parseFloat(getComputedStyle(element).lineHeight) || 22
    element.style.height = 0
    element.style.height = `${range(element.scrollHeight, (reservesSpace ? limit : min) * line, max * line)}px`
  })
  const focused = isOn => (onFocusChange ?? onFocusChanged)?.({ nativeEvent: { value: isOn } })
  const select = () => { const { selectionStart: start, selectionEnd: end } = input.current; shared(selection)?.setValue({ value: { start, end } }); onSelectionChange?.({ nativeEvent: { start, end } }) }
  const key = event => { if (event.key !== 'Enter' || event.nativeEvent.isComposing || (isTall && allowNewlines)) return; event.preventDefault(); env.onSubmit?.({}); input.current.blur() }
  const Tag = isTall ? 'textarea' : 'input', kind = keyboards[env.keyboardType ?? keyboardType]
  return (
    <SlotScope slots={slots}>{children}
      <div data-u="l" data-g="x" className={isBox ? 'ui-box' : ''} style={{ position: 'relative', minHeight: 22 }} onClick={() => input.current.focus()}>
        {!shown && slots.has('placeholder') ? <div style={{ position: 'absolute', inset: isBox ? '5.5px 7px' : 0, pointerEvents: 'none', display: 'flex', color: 'var(--label3)' }}><Place slots={slots} name="placeholder" /></div> : null}
        <Tag ref={input} className="ui-field" rows={isTall ? 1 : undefined} type={isTall ? undefined : isSecret ? 'password' : 'text'} inputMode={kind} enterKeyHint={{ continue: 'next', return: 'enter', join: 'go', route: 'go' }[env.submitLabel] ?? env.submitLabel} autoComplete={contents[env.contentType] ?? 'off'} autoCorrect={env.noCorrection || autocorrection === false ? 'off' : 'on'} spellCheck={false}
          autoCapitalize={env.capitalization === 'never' || kind === 'email' || kind === 'url' ? 'none' : env.capitalization ?? 'sentences'} placeholder={slots.has('placeholder') ? undefined : placeholder} aria-label={placeholder} maxLength={maxLength} disabled={env.disabled} value={shown} onChange={event => set(event.target.value)} onFocus={() => focused(true)} onBlur={() => focused(false)} onSelect={onSelectionChange || selection ? select : undefined} onKeyDown={key} />
      </div>
    </SlotScope>
  )
})
export const TextFieldView = field(false), SecureFieldView = field(true)

const shape = corners => view(({ env, ...props }) => <div data-u="l" data-g="xy" style={{ minWidth: 1, minHeight: 1, background: env.ink === undefined ? 'currentColor' : paintOf(env.ink), ...corners(props) }} />)
export const RectangleView = shape(() => ({})), EllipseView = shape(() => ({ borderRadius: '50%' })), CapsuleView = shape(() => ({ borderRadius: 9999 })), RoundedRectangleView = shape(({ cornerRadius = 0, cornerSize }) => ({ borderRadius: cornerSize ? `${cornerSize.width}px / ${cornerSize.height}px` : cornerRadius }))
export const CircleView = shape(() => ({ clipPath: 'circle(closest-side)' }))
export const UnevenRoundedRectangleView = shape(({ topLeadingRadius: a = 0, topTrailingRadius: b = 0, bottomTrailingRadius: c = 0, bottomLeadingRadius: d = 0 }) => ({ borderRadius: `${a}px ${b}px ${c}px ${d}px` }))
const corner = one => one?.radius ?? one?.cornerRadius ?? one?.minimumRadius ?? one?.minimum ?? (typeof one === 'number' ? one : 24)
export const ConcentricRectangleView = shape(({ corners, ...all }) => ({ borderRadius: ['topLeading', 'topTrailing', 'bottomTrailing', 'bottomLeading'].map(name => `${corner(corners?.[name] ?? all[name] ?? corners)}px`).join(' ') }))

export const LinkView = view(({ label, destination, children }) => <Press label={label} onPress={() => Linking.openURL(destination)}>{children}</Press>)
export const ShareLinkView = view(({ item, subject, message, onAsyncItemRequest, children, nativeRef }) => {
  const waiting = useRef(), share = url => Share.share({ url, title: subject, message: message ?? url }).catch(() => {})
  useImperativeHandle(nativeRef, () => ({ setItem: async next => { waiting.current?.(next) } }))
  const press = () => { if (item) share(item); else { waiting.current = share; onAsyncItemRequest?.({ nativeEvent: {} }) } }
  return children ? <Press onPress={press}>{children}</Press> : <Press label="Share…" symbol="square.and.arrow.up" onPress={press} />
})
export const ColorPickerView = view(({ selection, label, onSelectionChange, onValueChanged, env }) => {
  const color = cssColor(selection) ?? 'transparent', numbers = /rgba?\(([^)]+)\)/.exec(color)?.[1].split(',').map(Number), hex = numbers ? `#${numbers.slice(0, 3).map(one => one.toString(16).padStart(2, '0')).join('')}` : color
  return (
    <Pair label={label && !env.labelsHidden ? <Words>{label}</Words> : null}>
      <label data-u="l" style={{ position: 'relative', flex: 'none', width: 28, height: 28, borderRadius: 14, padding: 3, background: 'conic-gradient(from 90deg,#ff3b30,#ff2d92,#af52de,#007aff,#32ade6,#34c759,#ffcc00,#ff9500,#ff3b30)' }}>
        <span style={{ display: 'block', height: '100%', borderRadius: '50%', border: '2.5px solid var(--background)', background: color }} />
        <input type="color" aria-label={label} disabled={env.disabled} value={/^#\w{6}$/.test(hex) ? hex : '#000000'} onChange={event => (onSelectionChange ?? onValueChanged)?.({ nativeEvent: { value: event.target.value.toUpperCase() } })} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0 }} />
      </label>
    </Pair>
  )
})
export const GlassEffectContainerView = view(({ children }) => <div data-u="z">{children}</div>)
export const NamespaceView = GroupView
export const AccessoryWidgetBackgroundView = view(() => <div data-u="l" data-g="xy" style={{ borderRadius: '50%', background: 'var(--fill3)' }} />)
const layered = isBehind => view(({ alignment, children }) => {
  const slots = useSlots()
  return <SlotScope slots={slots}><div data-u="z" style={{ isolation: 'isolate' }}>{children}<div data-u="z" data-aside="" style={{ position: 'absolute', inset: 0, placeItems: placed(alignment), ...(isBehind && { zIndex: -1 }) }}><Place slots={slots} name="content" /></div></div></SlotScope>
})
export const OverlayView = layered(false), BackgroundView = layered(true)
export const MaskView = view(({ alignment, children }) => {
  const slots = useSlots(), shown = useRef(), mask = useRef()
  useMask(shown, mask)
  return (
    <SlotScope slots={slots}>
      <div data-u="z" style={{ isolation: 'isolate' }}>
        <div ref={shown} data-u="z" style={{ visibility: 'hidden' }}>{children}</div>
        <div ref={mask} data-u="z" data-aside="" aria-hidden style={{ position: 'absolute', inset: 0, placeItems: placed(alignment), opacity: 0, pointerEvents: 'none' }}><Place slots={slots} name="content" /></div>
      </div>
    </SlotScope>
  )
})
export { Words }
