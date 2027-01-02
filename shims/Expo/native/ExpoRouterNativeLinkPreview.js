// What expo-router's links show when they are held: a preview of the screen and a menu.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { css } from '../kit/style'
import { insetsOf, setSafe } from '../modules/screens/insets'
import { asItem, described, Describes, Mark } from '../modules/screens/marks'
import { Menu } from '../modules/screens/menu'

css(`
.rns-peek{position:absolute;inset:0;transition:background-color .3s,backdrop-filter .3s;-webkit-user-select:none;user-select:none}
.rns-peek.in{background:rgba(0,0,0,.16);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
.rns-card{position:absolute;overflow:hidden;background:var(--background);box-shadow:0 20px 60px rgba(0,0,0,.25);transition:all .38s cubic-bezier(.3,1.2,.4,1)}
.rns-card>div{position:absolute;left:0;top:0;display:flex;flex-direction:column;transform-origin:0 0;pointer-events:none}
.rns-lifted{position:absolute;pointer-events:none;transition:transform .3s cubic-bezier(.3,1.4,.5,1)}
`)

const Peek = createContext(null)

/** Where the preview is, with room for the menu below it. */
function frameOf({ width: wanted, height: high }, hasMenu) {
  const { innerWidth, innerHeight } = window, room = insetsOf().top
  const width = Math.min(wanted || Infinity, innerWidth - 32), height = Math.min(high || innerHeight * (hasMenu ? 0.52 : 0.7), innerHeight - room - 60)
  return new DOMRect((innerWidth - width) / 2, Math.max(room + 8, (innerHeight - height) / 2 - (hasMenu ? 90 : 0)), width, height)
}

/** The screen, as large as it would be, or what the app shows in its place. */
function Preview({ from, to, host, isOpen, isTaken, size, onTap }) {
  const inside = useRef(null), { innerWidth: width, innerHeight: height } = window
  useLayoutEffect(() => { inside.current.append(host) }, [])
  useLayoutEffect(() => { setSafe(inside.current, isTaken ? insetsOf() : { top: 0, bottom: 0 }) }, [isTaken])
  const frame = ({ x: left, y: top, width, height }, borderRadius) => ({ left, top, width, height, borderRadius })
  const place = isTaken ? frame({ x: 0, y: 0, width, height }, 0) : isOpen ? frame(to, 34) : { ...frame(from, 12), opacity: 0 }
  return (
    <div className="rns-card" style={place} onClick={event => { event.stopPropagation(); onTap() }}>
      <div ref={inside} style={{ width: isTaken || !size.width ? width : to.width, height: isTaken || !size.height ? height : to.height, transform: isOpen || isTaken ? undefined : `scale(${from.width / width})` }} />
    </div>
  )
}

function NativeLinkPreviewView({ children, previewActivationPath, onWillPreviewOpen, onDidPreviewOpen, onPreviewWillClose, onPreviewDidClose, onPreviewTapped, onPreviewTappedAnimationCompleted }) {
  const trigger = useRef(null), [from, setFrom] = useState(), [isTaken, setTaken] = useState(false), [, again] = useReducer(count => count + 1, 0)
  const host = useMemo(() => Object.assign(document.createElement('div'), { style: 'position:absolute;inset:0;display:flex;flex-direction:column' }), []), content = useRef(null), latest = useRef(), isOpen = useRef(false)
  latest.current = { open() {
    const [first] = [...trigger.current.children].filter(one => !('mark' in one.dataset)), items = described(trigger.current)
    if (!first || (!items.length && !content.current)) return false
    onWillPreviewOpen?.({ nativeEvent: {} })
    isOpen.current = true
    setTaken(false)
    setFrom({ place: first.getBoundingClientRect(), copy: first.cloneNode(true) })
    return true
  } }

  useEffect(() => {
    const { current: node } = trigger
    let timer, at, isHeld
    const stop = () => clearTimeout(timer)
    const down = event => {
      if (event.button) return
      at = { x: event.clientX, y: event.clientY }
      isHeld = false
      stop()
      timer = setTimeout(() => { isHeld = latest.current.open() }, 480)
    }
    const moved = event => { if (at && Math.hypot(event.clientX - at.x, event.clientY - at.y) > 10) stop() }
    const click = event => { stop(); if (isHeld) { event.stopPropagation(); event.preventDefault(); isHeld = false } }
    const menu = event => { if (!isOpen.current && described(node).length + (content.current ? 1 : 0) && event.pointerType !== 'touch') { stop(); latest.current.open() } event.preventDefault() }
    const all = { pointerdown: down, pointermove: moved, pointerup: stop, pointercancel: stop, click, contextmenu: menu }
    for (const [name, listener] of Object.entries(all)) node.addEventListener(name, listener, true)
    return () => { stop(); for (const [name, listener] of Object.entries(all)) node.removeEventListener(name, listener, true) }
  }, [])
  useEffect(() => { if (from) onDidPreviewOpen?.({ nativeEvent: {} }) }, [from])

  const items = from ? described(trigger.current) : [], only = items.length === 1 && items[0].items.length ? items[0] : undefined
  const ended = () => { isOpen.current = false; setFrom(undefined); onPreviewDidClose?.({ nativeEvent: {} }) }
  const take = () => {
    const screenId = previewActivationPath?.path.at(-1)?.key
    setTaken(true)
    onPreviewTapped?.({ nativeEvent: { screenId } })
    onPreviewWillClose?.({ nativeEvent: {} })
    setTimeout(() => { onPreviewTappedAnimationCompleted?.({ nativeEvent: {} }); ended() }, 420)
  }
  return (
    <div ref={trigger} style={{ display: 'contents' }}>
      <Peek.Provider value={{ host, content }}><Describes.Provider value={from ? again : undefined}>{children}</Describes.Provider></Peek.Provider>
      {from ? <Opened {...{ from, host, isTaken, take, size: content.current?.size, title: only?.title, items: (only?.items ?? items).map(asItem), onWillClose: () => onPreviewWillClose?.({ nativeEvent: {} }), onClose: ended }} /> : null}
    </div>
  )
}

function Opened({ from, host, isTaken, take, size, title, items, onWillClose, onClose }) {
  const lifted = useRef(null), { left, top, width, height } = from.place, [to] = useState(() => (size ? frameOf(size, items.length > 0) : from.place))
  useLayoutEffect(() => { lifted.current?.append(from.copy) }, [])
  return (
    <Menu from={to} title={title} items={isTaken ? [] : items} onWillClose={onWillClose} onClose={onClose}>{isOpen => (
      <div className={`rns-peek${isOpen ? ' in' : ''}`}>
        {size ? <Preview {...{ from: from.place, to, host, isOpen, isTaken, size, onTap: take }} /> : <div ref={lifted} className="rns-lifted" style={{ left, top, width, height, transform: isOpen ? 'scale(1.03)' : undefined }} />}
      </div>
    )}</Menu>
  )
}

function NativeLinkPreviewContentView({ children, preferredContentSize: size }) {
  const { host, content } = useContext(Peek)
  useLayoutEffect(() => { content.current = { size: size ?? {} }; return () => { content.current = null } })
  return createPortal(children, host)
}

const Through = ({ children }) => <div style={{ display: 'contents' }}>{children}</div>

export const views = {
  NativeLinkPreviewView, NativeLinkPreviewContentView, LinkPreviewNativeActionView: props => <Mark {...props} kind="menu" />,
  LinkZoomTransitionEnabler: Through, LinkZoomTransitionSource: Through, LinkZoomTransitionAlignmentRectDetector: Through,
}
export default {}
