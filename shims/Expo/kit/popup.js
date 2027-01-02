// What iOS shows over an app: menus, popovers, sheets and alerts.
import { Children, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { glass } from '../made-for'
import { Icon } from '../symbols'
import { drag } from './drag'
import { css, ease, layer, look, range, spring, useLook } from './style'

const radius = glass ? 32 : 13
css(`
.mw-over{position:absolute;inset:0;z-index:100000;overflow:hidden;font-size:17px;line-height:22px;touch-action:none}
.mw-over.through{pointer-events:none}
.mw-over.through>.mw-sheet{pointer-events:auto}
.mw-dim{position:absolute;inset:0;background:rgba(0,0,0,.2);transition:opacity .3s}
.dark .mw-dim{background:rgba(0,0,0,.48)}
.mw-panel{position:absolute;border-radius:${radius}px;transition:opacity .2s,transform .2s ease-in;will-change:transform}
.mw-panel.mw-glass{position:absolute}
.dark .mw-panel.mw-glass{background-color:rgba(44,44,48,.78)}
.mw-panel.in{transition:opacity .16s,transform .42s ${spring}}
.mw-panel.out{opacity:0;transform:scale(.2)}
.mw-panel.still.out{transform:scale(1.08)}
${glass ? '' : '.mw-panel{box-shadow:0 10px 60px rgba(0,0,0,.25)}'}
.mw-panel>.mw-inside{overflow:auto;border-radius:inherit;touch-action:pan-y;max-height:inherit}
.mw-arrow{position:absolute;width:26px;height:26px;border-radius:5px;rotate:45deg;background:inherit}
.mw-menu{min-width:250px;padding:${glass ? '10px 0' : 0}}
.mw .mw-item{position:relative;display:flex;align-items:center;width:100%;min-height:44px;padding:${glass ? '7px 24px 7px 20px' : '11px 16px'};gap:${glass ? 12 : 8}px;text-align:start;flex-direction:${glass ? 'row' : 'row-reverse'}}
.mw-item>.mw-words{flex:1;min-width:0;overflow-wrap:anywhere}
.mw-item>.mw-side{flex:none;width:24px;display:grid;place-items:center}
.mw-item>.mw-side img{max-width:24px;max-height:24px;object-fit:contain}
.mw-item>.mw-check{flex:none;width:14px;display:grid;place-items:center;order:${glass ? 0 : 2}}
.mw-item small{display:block;font-size:${glass ? 13 : 12}px;line-height:16px;color:var(--label2)}
.mw-item.destructive{color:var(--red)}
.mw-item:disabled{color:var(--label3)}
.mw-item:active:not(:disabled){background:var(--fill3)}
@media(hover:hover){.mw-item:hover:not(:disabled){background:var(--fill4)}}
${glass ? '.mw-item::before{content:"";position:absolute;inset:0 8px;border-radius:22px}.mw .mw-item:active,.mw .mw-item:hover{background:none!important}.mw-item:active:not(:disabled)::before{background:var(--fill3)}@media(hover:hover){.mw-item:hover:not(:disabled)::before{background:var(--fill4)}}' : '.mw-item+.mw-item::after{content:"";position:absolute;left:0;right:0;top:0;height:.5px;background:var(--separator)}'}
.mw-gap{height:${glass ? 21 : 8}px;${glass ? 'padding:10px 20px' : 'background:rgba(0,0,0,.08)'}}
${glass ? '.mw-gap::before{content:"";display:block;height:1px;background:var(--label4)}' : ''}
.mw-gap:first-child,.mw-gap:last-child,[hidden]:first-child+.mw-gap,.mw-gap+[hidden]+.mw-gap,.mw-gap+.mw-gap{display:none}
.mw-head{padding:${glass ? '8px 20px 4px' : '8px 16px'};font-size:${glass ? 13 : 12}px;line-height:16px;color:var(--label2);${glass ? 'font-weight:500' : 'border-bottom:.5px solid var(--separator)'}}
.mw-strip{display:flex;${glass ? 'padding:0 12px;gap:4px' : ''}}
.mw .mw-strip>.mw-item{flex:1;flex-direction:column;justify-content:center;text-align:center;padding:10px 4px;gap:4px;font-size:${glass ? 12 : 13}px;line-height:16px;}
.mw-strip>.mw-item>.mw-words{flex:none;max-width:100%}
.mw-strip>.mw-item::before{inset:0}.mw-strip>.mw-item::after{display:none}
.mw-sheet{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;background:var(--raised);will-change:transform;outline:none;--grouped:var(--raisedGrouped);--grouped2:var(--raisedGrouped2)}
.mw-sheet>.mw-inside{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-radius:inherit}
.mw-grabber{position:absolute;z-index:3;left:50%;top:5px;width:36px;height:5px;margin-left:-18px;border-radius:3px;background:var(--label3)}
.mw-alert{display:flex;flex-direction:column;max-height:80%}
.mw .mw-alert button{display:flex;align-items:center;justify-content:center;text-align:center}
${glass ? `.mw-alert{width:320px;padding:22px 16px 16px;border-radius:34px;background:var(--raised)}
.mw-alert>.mw-words{padding:0 14px 20px;overflow:auto;text-align:start}
.mw-alert b{display:block;font-weight:600}
.mw-alert b+p{margin-top:8px}
.mw-alert p{margin:0;font-size:17px;line-height:22px;color:var(--label)}
.mw-alert>.mw-actions{display:flex;flex-wrap:wrap;gap:8px}
.mw .mw-alert>.mw-actions button{flex:1 1 40%;min-height:48px;padding:6px 14px;border-radius:24px;background:var(--fill3);font-weight:500}
.mw-alert>.mw-actions.many button{flex-basis:100%!important}
.mw-alert>.mw-actions .cancel{order:-1}.mw-alert>.mw-actions.many .cancel{order:1}
.mw-alert.dialog{width:241px;border-radius:32px}
.mw-alert button:active{opacity:.6}` : `.mw-alert{width:270px;border-radius:14px;overflow:hidden}
.mw-alert .mw-words{padding:19px 16px;text-align:center;overflow:auto}
.mw-alert b{display:block;font-weight:600}
.mw-alert p{margin:2px 0 0;font-size:13px;line-height:18px;}
.mw-alert .mw-actions{display:flex;border-top:.5px solid var(--separator)}
.mw .mw-alert .mw-actions button{flex:1 1 0;min-height:44px;padding:0 8px;color:var(--tint)}
.mw-alert .mw-actions button+button{border-left:.5px solid var(--separator)}
.mw-alert .mw-actions.many{flex-direction:column}
.mw-alert .mw-actions.many button+button{border-left:0;border-top:.5px solid var(--separator)}
.mw-alert button:active{background:var(--fill3)}`}
.mw .mw-alert button.destructive{color:var(--red)}
.mw .mw-alert button.cancel{font-weight:600}
`)
const panelClass = glass ? 'mw-glass' : 'mw-thick'

/** Keeps something for as long as it takes to leave. Gives whether it is there, and whether it is in its place. */
export function usePresence(isOpen, time = 250) {
  const [isThere, setThere] = useState(isOpen), [isIn, setIn] = useState(false)
  if (isOpen && !isThere) setThere(true)
  useEffect(() => {
    if (!isThere) return
    if (isOpen) {
      // Two frames, so that it is drawn where it comes from first.
      let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setIn(true)) })
      return () => cancelAnimationFrame(frame)
    }
    setIn(false)
    const timer = setTimeout(() => setThere(false), time)
    return () => clearTimeout(timer)
  }, [isOpen, isThere])
  return [isThere, isOpen && isIn]
}

const quiet = event => event.stopPropagation()
/** Something over the whole app. What happens in it is nothing that happens to what opened it. */
export function Over({ children, className = '', scheme, ...rest }) {
  const own = useLook()
  return createPortal(<div className={`${scheme ? look(scheme) : own} mw-over ${className}`} onClick={quiet} onPointerDown={quiet} onPointerUp={quiet} onKeyDown={quiet} {...rest}>{children}</div>, layer())
}

/** Where something is in the app. */
export function placeOf(element) {
  const box = element.getBoundingClientRect(), all = layer().getBoundingClientRect()
  return { left: box.left - all.left, top: box.top - all.top, width: box.width, height: box.height, right: box.right - all.left, bottom: box.bottom - all.top }
}

const Close = createContext(() => {})
/** What closes the menu, popover or alert this is in. */
export const useClose = () => useContext(Close)

/**
 * A panel next to what opened it, out of which it grows. `anchor` is that place, `side` where it goes if there is room, and
 * `align` whether it starts or ends where that does. `cover` is the gap to it.
 */
export function Popover({ open, onClose, anchor, side = 'bottom', align = 'auto', gap = glass ? 8 : 10, arrow = false, width, className = panelClass, style, dim = false, scheme, children }) {
  const [isThere, isIn] = usePresence(open), panel = useRef(), [place, setPlace] = useState()
  const kept = useRef(anchor)
  if (open && anchor) kept.current = anchor
  const from = kept.current
  useLayoutEffect(() => {
    if (!isThere || !from || !panel.current) return
    const put = () => {
      const all = layer(), { offsetWidth, offsetHeight } = panel.current ?? {}
      if (!offsetWidth) return
      const safe = side => Number.parseFloat(getComputedStyle(all).getPropertyValue(`--safe-${side}`)) || 0
      const top = Math.max(safe('top'), 8), bottom = all.clientHeight - Math.max(safe('bottom'), 8), edge = 8
      const under = bottom - from.bottom - gap, over = from.top - gap - top
      const isAbove = side === 'top' ? over >= offsetHeight || over > under : under < offsetHeight && over > under
      const isBeside = align === 'center' ? (from.left + from.right) / 2 - offsetWidth / 2 : align === 'end' || (align === 'auto' && (from.left + from.right) / 2 > all.clientWidth / 2) ? from.right - offsetWidth : from.left
      const left = range(isBeside, edge, Math.max(all.clientWidth - edge - offsetWidth, edge)), y = isAbove ? from.top - gap - offsetHeight : from.bottom + gap
      const at = range(y, top, Math.max(bottom - offsetHeight, top))
      setPlace({ left, top: at, maxHeight: bottom - top, x: range((from.left + from.right) / 2 - left, 20, offsetWidth - 20), isAbove, origin: `${(from.left + from.right) / 2 - left}px ${isAbove ? '100%' : '0%'}` })
    }
    put()
    const observer = new ResizeObserver(put)
    observer.observe(panel.current)
    return () => observer.disconnect()
  }, [isThere, from])
  if (!isThere) return null
  return (
    <Over scheme={scheme} style={open ? undefined : { pointerEvents: 'none' }}>
      <div className="mw-dim" style={{ opacity: dim && isIn ? 1 : 0 }} onClick={onClose} />
      <div ref={panel} className={`mw-panel ${className} ${isIn && place ? 'in' : 'out'}`} style={{ left: place?.left ?? 0, top: place?.top ?? 0, maxHeight: place?.maxHeight, transformOrigin: place?.origin, width, ...style }}>
        {arrow && !glass && place ? <span className="mw-arrow" style={{ left: place.x - 13, [place.isAbove ? 'bottom' : 'top']: -7 }} /> : null}
        <div className="mw-inside"><Close.Provider value={onClose}>{children}</Close.Provider></div>
      </div>
    </Over>
  )
}

/** One line of a menu. `symbol` is the name of one, `icon` any element, and `isOn` leaves room for a check mark. */
export function MenuItem({ title, subtitle, symbol, icon, isOn, destructive, disabled, keepsOpen, onPress, children, color }) {
  const close = useClose(), side = icon ?? (symbol ? <Icon name={symbol} size={17} /> : null)
  const press = () => { if (!keepsOpen) close(); onPress?.() }
  return (
    <button type="button" role={isOn === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={isOn} disabled={disabled} className={`mw-item${destructive ? ' destructive' : ''}`} style={color && { color }} onClick={press}>
      {isOn === undefined ? null : <span className="mw-check">{isOn ? <Icon name={isOn === 'mixed' ? 'minus' : 'checkmark'} size={14} weight="semibold" /> : null}</span>}
      {side ? <span className="mw-side">{side}</span> : null}
      {title != null || children || subtitle ? <span className="mw-words">{title}{children}{subtitle ? <small>{subtitle}</small> : null}</span> : null}
    </button>
  )
}
export const MenuGap = () => <div className="mw-gap" role="separator" />
export const MenuHead = ({ children }) => <div className="mw-head">{children}</div>
/** Small items next to each other. */
export const MenuStrip = ({ children }) => <div className="mw-strip">{children}</div>

const Inner = createContext()
/** The inside of a menu. What opens from one of its lines takes its place, with that line over it. */
function MenuList({ children, width }) {
  const [inner, setInner] = useState()
  return (
    <Inner.Provider value={setInner}>
      <div className="mw-menu" role="menu" style={{ width }}>
        {/* The lines stay, because what is open belongs to one of them. */}
        <div style={{ display: inner ? 'none' : undefined }}>{children}</div>
        {inner ? <><MenuItem keepsOpen title={<b style={{ fontWeight: 600 }}>{inner.title}</b>} symbol="chevron.down" onPress={() => setInner()} /><MenuGap /><Inner.Provider value={setInner}>{inner.children}</Inner.Provider></> : null}
      </div>
    </Inner.Provider>
  )
}
export function MenuMore({ title, subtitle, symbol, icon, isOn, disabled, destructive, children }) {
  const setInner = useContext(Inner), owner = useRef()
  useEffect(() => { setInner(now => (now?.owner === owner ? { owner, title, children } : now)) })
  return (
    <button type="button" role="menuitem" aria-haspopup="menu" disabled={disabled} className={`mw-item${destructive ? ' destructive' : ''}`} onClick={() => setInner({ owner, title, children })}>
      {isOn === undefined ? null : <span className="mw-check" />}
      {icon || symbol ? <span className="mw-side">{icon ?? <Icon name={symbol} size={17} />}</span> : null}
      <span className="mw-words">{title}{subtitle ? <small>{subtitle}</small> : null}</span>
      <Icon name="chevron.right" size={13} weight="semibold" style={{ order: glass ? 0 : 3, opacity: 0.5 }} />
    </button>
  )
}

/**
 * The lines of a menu from data: `{title, subtitle, symbol, icon, isOn, disabled, destructive, keepsOpen, onPress, items, inline}`,
 * where one with `items` opens those, or shows them in place if it is `inline`, and `strip` puts them next to each other.
 */
export function MenuItems({ items }) {
  return items.map((item, index) => {
    if (!item) return null
    const { items: inner, inline, strip, ...rest } = item, key = `${index}:${rest.title}`
    if (!inner) return <MenuItem key={key} {...rest} />
    if (strip) return <MenuStrip key={key}><MenuItems items={inner} /></MenuStrip>
    return inline ? <div key={key} style={{ display: 'contents' }}><MenuGap />{rest.title ? <MenuHead>{rest.title}</MenuHead> : null}<MenuItems items={inner} /><MenuGap /></div> : <MenuMore key={key} {...rest}><MenuItems items={inner} /></MenuMore>
  })
}
export const Menu = ({ children, width, ...rest }) => <Popover {...rest}><MenuList width={width}>{children}</MenuList></Popover>

/**
 * What a long press opens: what was pressed comes up over the app, and its menu is next to it. `target` is that element. It is
 * shown as a copy, as in iOS, or `preview` is. `beside` goes to the other side of it: `{child, gap, align, width, height}`.
 */
export function ContextMenu({ open, onClose, target, children, preview, onPreview, radius: corner = 14, scheme, beside }) {
  const [isThere, isIn] = usePresence(open, 280), copy = useRef(), menu = useRef(), other = useRef(), [place, setPlace] = useState()
  useLayoutEffect(() => {
    if (!isThere || !target) return
    const from = placeOf(target), all = layer()
    if (!preview && copy.current && !copy.current.childElementCount) {
      const same = target.cloneNode(true)
      Object.assign(same.style, { position: 'static', margin: 0, width: `${from.width}px`, height: `${from.height}px`, flex: 'none' })
      copy.current.append(same)
    }
    const { offsetWidth: width, offsetHeight: height } = copy.current, { offsetWidth: wide, offsetHeight: tall } = menu.current, edge = 16, gap = 12, extra = other.current ? other.current.offsetHeight + (beside.gap ?? gap) : 0, top = 60 + extra, bottom = all.clientHeight - 30
    const shrink = Math.min(1, Math.max((bottom - top - tall - gap) / height, 0.3), (all.clientWidth - 2 * edge) / width), high = height * shrink
    const y = range(from.top + from.height / 2 - high / 2, top, Math.max(bottom - tall - gap - high, top)), x = range(from.left + from.width / 2 - width * shrink / 2, edge, Math.max(all.clientWidth - edge - width * shrink, edge))
    setPlace({ from, x, y, shrink, width, height, left: range(from.left + from.width / 2 > all.clientWidth / 2 ? x + width * shrink - wide : x, edge, all.clientWidth - edge - wide), top: Math.min(y + high + gap, bottom - tall) })
  }, [isThere, target, preview])
  if (!isThere) return null
  const { from } = place ?? {}
  return (
    <Over scheme={scheme} style={open ? undefined : { pointerEvents: 'none' }} onContextMenu={event => event.preventDefault()}>
      <div className="mw-ultraThin" onClick={onClose} style={{ position: 'absolute', inset: 0, opacity: isIn ? 1 : 0, transition: 'opacity .28s' }} />
      <div ref={copy} onClick={() => { onPreview?.(); onClose() }} style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', borderRadius: corner, overflow: 'hidden', pointerEvents: 'auto', visibility: place ? undefined : 'hidden', background: preview && 'var(--raised)',
        transform: !place ? undefined : isIn ? `translate(${place.x}px,${place.y}px) scale(${place.shrink})` : `translate(${from.left + from.width / 2 - place.width * place.shrink / 2}px,${from.top + from.height / 2 - place.height * place.shrink / 2}px) scale(${place.shrink})`,
        opacity: preview && !isIn ? 0 : 1, boxShadow: isIn ? '0 12px 40px rgba(0,0,0,.18)' : 'none', transition: isIn || !open ? `transform .36s ${ease},opacity .2s,box-shadow .3s` : undefined }}>{preview}</div>
      {beside ? <div ref={other} className={`mw-panel ${isIn && place ? 'in' : 'out'}`} style={{ left: 0, width: beside.width, height: beside.height, top: (place?.y ?? 0) - (beside.gap ?? 12), boxShadow: 'none', translate: place && `${beside.align === 'Center' ? place.x + place.width * place.shrink / 2 - other.current.offsetWidth / 2 : beside.align === 'Trailing' ? place.x + place.width * place.shrink - other.current.offsetWidth : place.x}px -100%` }}>{beside.child}</div> : null}
      <div ref={menu} className={`mw-panel ${panelClass} ${isIn ? 'in' : 'out'}`} style={{ left: place?.left ?? 0, top: place?.top ?? 0, transformOrigin: place && from.left + from.width / 2 > layer().clientWidth / 2 ? '85% 0' : '15% 0' }}>
        <div className="mw-inside"><Close.Provider value={onClose}><MenuList>{children}</MenuList></Close.Provider></div>
      </div>
    </Over>
  )
}

/** Calls `onLong` after a long press, or for the mouse's other button. The press doesn't count as a tap then. */
export function useLongPress(onLong, time = 500) {
  const state = useRef({}).current, latest = useRef(onLong)
  latest.current = onLong
  useEffect(() => () => clearTimeout(state.timer), [])
  if (!onLong) return {}
  const stop = () => clearTimeout(state.timer)
  const fire = () => { stop(); state.isLong = true; latest.current() }
  return {
    onPointerDown: event => { state.isLong = false; state.at = [event.clientX, event.clientY]; stop(); if (event.button === 0) state.timer = setTimeout(fire, time) },
    onPointerMove: event => { if (state.at && Math.hypot(event.clientX - state.at[0], event.clientY - state.at[1]) > 10) stop() },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: event => { event.preventDefault(); if (!state.isLong) fire() },
    onClickCapture: event => { if (state.isLong) { state.isLong = false; event.stopPropagation(); event.preventDefault() } },
  }
}

/** Whether something between an element and the sheet can still scroll up, so that a finger moves that and not the sheet. */
function scrolls(element, until) {
  for (let one = element; one && one !== until; one = one.parentElement) {
    if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)) return one
  }
}

/**
 * A sheet that comes from below. `detents` are the heights it can have: 'medium', 'large', `{height}` or `{fraction}`, and
 * without them it is as tall as what is in it if it `fits`.
 */
export function Sheet({ open, onClose, onClosed, detents = ['large'], detent, onDetent, grabber = detents.length > 1, corner, background, dismissable = true, interactive, fits, scheme, children, className = '' }) {
  const [isThere, isIn] = usePresence(open, 380), sheet = useRef(), content = useRef(), [pulled, setPulled] = useState(), [chosen, setChosen] = useState(0), [natural, setNatural] = useState(0)
  const all = layer(), room = all.clientHeight, top = Math.max(Number.parseFloat(getComputedStyle(all).getPropertyValue('--safe-top')) || 0, 20) + 1
  const heightOf = one => Math.round(Math.min(one === 'large' ? room - top : one === 'medium' ? room * 0.53 : one?.height ?? (one?.fraction ?? 1) * (room - top), room - top))
  const all2 = fits ? [Math.min(natural, room - top)] : detents.map(heightOf), same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const given = detent === undefined ? -1 : detents.findIndex(one => same(one, detent)), index = range(given >= 0 ? given : chosen, 0, all2.length - 1), height = all2[index]
  useEffect(() => { if (!open) setChosen(0) }, [open])
  const last = useRef()
  last.current = onClosed
  const was = useRef(false)
  useEffect(() => { if (was.current && !isThere) last.current?.(); was.current = isThere }, [isThere])
  useLayoutEffect(() => {
    if (!isThere || !fits) return
    const measure = () => content.current && setNatural(content.current.scrollHeight)
    measure()
    const observer = new ResizeObserver(measure)
    for (const one of content.current.children) observer.observe(one)
    return () => observer.disconnect()
  }, [isThere, fits])
  if (!isThere) return null

  const choose = next => { setChosen(next); if (next !== index) onDetent?.(detents[next]) }
  const down = event => {
    if (event.button || event.target.closest('input,textarea,.mw-slider,.mw-wheel,.mw-switch,.mw-segments')) return
    const inner = scrolls(event.target, sheet.current)
    // A finger scrolls what is under it, by the browser. The sheet only follows from its top, or the mouse.
    if (inner && (inner.scrollTop > 0 || event.pointerType !== 'mouse') && event.clientY - sheet.current.getBoundingClientRect().top > 40) return
    const target = event.target, highest = Math.max(...all2)
    let isMine = false
    drag({ currentTarget: sheet.current, clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId, timeStamp: event.timeStamp }, {
      move: (x, y) => {
        if (!isMine && Math.abs(y) < 6) return
        isMine = true
        const next = height - y
        setPulled(next > highest ? highest + (next - highest) / 6 : next)
      },
      end: (x, y, speed) => {
        if (!isMine) return
        const block = click => { click.stopPropagation(); click.preventDefault() }
        target.addEventListener('click', block, { capture: true, once: true })
        setTimeout(() => target.removeEventListener('click', block, { capture: true }))
        setPulled(undefined)
        const goal = height - y - speed.y * 180, options = [...all2.map((one, at) => [one, at]), ...dismissable ? [[0, -1]] : []].sort((a, b) => Math.abs(a[0] - goal) - Math.abs(b[0] - goal))
        if (options[0][1] < 0) onClose?.()
        else choose(options[0][1])
      },
    })
  }
  const shown = pulled ?? height, tallest = room - top, isFloating = glass && shown < tallest - 40, isHeld = pulled !== undefined
  const round = corner ?? (glass ? 38 : 10), under = interactive === true || (typeof interactive === 'number' && index <= interactive), move = `.5s ${ease}`
  const inset = isFloating ? 8 : 0
  return (
    <Over scheme={scheme} className={under ? 'through' : ''} style={open ? undefined : { pointerEvents: 'none' }}>
      {under ? null : <div className="mw-dim" style={{ opacity: isIn ? 1 : 0, transitionDuration: '.4s' }} onClick={() => dismissable && onClose?.()} />}
      <div ref={sheet} role="dialog" aria-modal className={`mw-sheet ${className}`} onPointerDown={down} style={{
        height: Math.max(shown, Math.min(...all2)) - inset, left: inset, right: inset, bottom: inset, borderRadius: isFloating ? (corner ?? 38) : `${round}px ${round}px 0 0`, background,
        transform: isIn ? `translateY(${Math.max(Math.min(...all2) - shown, 0)}px)` : `translateY(${height + 20}px)`, touchAction: 'none', boxShadow: under ? '0 0 30px rgba(0,0,0,.12)' : undefined,
        transition: isHeld ? 'none' : `transform ${open ? move : '.36s cubic-bezier(.4,0,.8,.4)'},height ${move},left ${move},right ${move},bottom ${move},border-radius ${move}`,
      }}>
        {grabber ? <span className="mw-grabber" /> : null}
        <div ref={content} className="mw-inside" style={{ '--safe-top': '0px', ...(isFloating && { '--safe-bottom': '12px' }) }}><Close.Provider value={onClose}>{children}</Close.Provider></div>
      </div>
    </Over>
  )
}

/** An alert, or with `anchor` the choices iOS 26 shows at what asked for them. Older ones come from below. */
export function Alert({ open, onClose, title, message, children, anchor, dialog, scheme, cancel, count = Children.count(children) }) {
  const words = title || message ? <div className="mw-words">{title ? <b>{title}</b> : null}{message ? typeof message === 'string' ? <p>{message}</p> : message : null}</div> : null
  const actions = <div className={`mw-actions${dialog || count !== 2 ? ' many' : ''}`}>{children}</div>
  const [isThere, isIn] = usePresence(open && !(dialog && glass && anchor))
  if (dialog && glass && anchor) return <Popover open={open} onClose={onClose} anchor={anchor} align="center" gap={6} style={{ borderRadius: 32 }} scheme={scheme}><div className="mw-alert dialog" style={{ background: 'none' }}>{words}{actions}</div></Popover>
  if (!isThere) return null
  const isBelow = dialog && !glass
  return (
    <Over scheme={scheme} style={{ display: 'grid', placeItems: 'center', ...(!open && { pointerEvents: 'none' }) }}>
      <div className="mw-dim" style={{ opacity: isIn ? 1 : 0 }} onClick={dialog ? onClose : undefined} />
      <div role="alertdialog" className={`mw-panel still mw-alert ${glass ? '' : 'mw-thick'} ${isIn || isBelow ? 'in' : 'out'}`} style={{ position: 'relative', ...(isBelow && { width: 'auto', justifySelf: 'stretch', alignSelf: 'end', margin: `0 8px calc(8px + var(--safe-bottom,0px) / 2)`, overflow: 'visible', background: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none', boxShadow: 'none', transform: isIn ? 'none' : 'translateY(120%)', transition: `transform .4s ${ease}` }) }}>
        <Close.Provider value={onClose}>{isBelow ? <><div className="mw-thick" style={{ borderRadius: 13, overflow: 'hidden' }}>{words}{actions}</div>{cancel ? <div className="mw-actions" style={{ marginTop: 8, borderTop: 0, borderRadius: 13, overflow: 'hidden', background: 'var(--raised)' }}>{cancel}</div> : null}</> : <>{words}{actions}</>}</Close.Provider>
      </div>
    </Over>
  )
}
