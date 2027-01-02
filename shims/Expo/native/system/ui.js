// The windows that iOS itself puts over an app: sheets, and what comes down from the top.
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { glass } from '../../made-for'
import { scheme } from '../../phone'

const look = `
.over { position: fixed; inset: 0; z-index: 2147480000; font: 17px/22px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif; letter-spacing: -.43px; color: var(--label); user-select: none; -webkit-user-select: none; overflow: hidden;
  --label: #000; --second: rgba(60,60,67,.6); --third: rgba(60,60,67,.3); --line: rgba(60,60,67,.29); --fill: rgba(120,120,128,.12); --back: #fff; --grouped: #f2f2f7; --cell: #fff; --blue: #007aff; --red: #ff3b30; --green: #34c759; --glass: rgba(255,255,255,.72); --edge: rgba(255,255,255,.9) }
.over[data-scheme=dark] { --label: #fff; --second: rgba(235,235,245,.6); --third: rgba(235,235,245,.3); --line: rgba(84,84,88,.6); --fill: rgba(118,118,128,.24); --back: #1c1c1e; --grouped: #1c1c1e; --cell: #2c2c2e; --blue: #0a84ff; --red: #ff453a; --green: #30d158; --glass: rgba(50,50,54,.72); --edge: rgba(255,255,255,.18) }
.over.glass { --blue: #0088ff; --red: #ff383c }
.over.glass[data-scheme=dark] { --blue: #0091ff; --red: #ff4245 }
.over * { box-sizing: border-box }
.over button, .over input, .over textarea { font: inherit; letter-spacing: inherit; color: inherit; border: 0; padding: 0; margin: 0; background: none; outline: none }
.over button { cursor: pointer }
.over button:active { opacity: .5 }
/* A notification or a call stays in front of a sheet that opens after it. */
.over.through { pointer-events: none; z-index: 2147480001 }
.over .dim { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity .4s }
.over .sheet { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; background: var(--back); border-radius: 10px 10px 0 0; overflow: hidden; transform: translateY(100%); transition: transform .5s cubic-bezier(.32,.72,0,1); touch-action: none }
.over.glass .sheet { border-radius: 38px 38px 0 0 }
.over .sheet.low { border-radius: 14px 14px 0 0 }
.over.glass .sheet.low { left: 8px; right: 8px; bottom: 8px; border-radius: 34px 34px 46px 46px }
.over.glass .sheet.low[data-shown=false] { transform: translateY(calc(100% + 8px)) }
.over .full { top: 0; border-radius: 0 !important }
.over [data-shown=true].dim { opacity: .2 }
.over[data-scheme=dark] [data-shown=true].dim { opacity: .48 }
.over [data-shown=true].sheet { transform: none }
.over .grab { position: absolute; top: 5px; left: 50%; width: 36px; height: 5px; margin-left: -18px; border-radius: 3px; background: var(--third); z-index: 3 }
.over .bar { position: relative; flex: none; display: flex; align-items: center; justify-content: space-between; height: 56px; padding: 0 16px; z-index: 2 }
.over.glass .bar { height: 68px; padding: 8px 16px 0 }
.over .bar > b { position: absolute; left: 90px; right: 90px; text-align: center; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none }
.over .bar small { display: block; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--second); letter-spacing: 0 }
.over .bar button { color: var(--blue); min-width: 44px; height: 44px; text-align: start }
.over .bar button:last-child { text-align: right }
.over .bar button.strong { font-weight: 600 }
.over .bar button:disabled { color: var(--third); pointer-events: none }
.over.glass .bar button, .over .round { display: grid; place-items: center; min-width: 44px; height: 44px; border-radius: 22px; color: var(--label); background: var(--glass); box-shadow: 0 0 0 .5px rgba(0,0,0,.06), 0 4px 18px rgba(0,0,0,.1), inset 0 .5px 0 var(--edge); -webkit-backdrop-filter: blur(16px) saturate(1.8); backdrop-filter: blur(16px) saturate(1.8) }
.over.glass .bar button.strong { background: var(--blue); color: #fff }
.over.glass .bar button.strong:disabled { background: var(--fill); color: var(--third) }
.over .body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; touch-action: pan-y; scrollbar-width: none }
/* A date opens its picker as a whole. */
.over input::-webkit-calendar-picker-indicator { display: none }
.over .row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 11px 16px; text-align: start; position: relative }
.over .row + .row::before { content: ""; position: absolute; top: 0; left: 16px; right: 0; height: .5px; background: var(--line) }
.over .group { margin: 0 16px 16px; border-radius: 10px; background: var(--cell); overflow: hidden }
.over.glass .group { border-radius: 26px }
.over .second { color: var(--second) }
.over .small { font-size: 13px; line-height: 18px; letter-spacing: -.08px }
.over .main { display: block; width: 100%; height: 50px; border-radius: 12px; background: var(--blue); color: #fff; font-weight: 600; text-align: center }
.over.glass .main { border-radius: 25px }
`

const shapes = {
  close: 'M5 5l14 14M19 5L5 19', check: 'M4 13l5.5 6L20 5', back: 'M15 4l-8 8 8 8', forward: 'M9 4l8 8-8 8', reload: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.4M17.6 2.8v4.2h-4.2',
  share: 'M12 15V3M8 6.5L12 2.8l4 3.7M7 10H5.5v11h13V10H17', lock: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6 11h12v9.5H6z', compass: 'M12 21.5a9.5 9.5 0 1 1 0-19 9.5 9.5 0 0 1 0 19zM15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z',
  copy: 'M8.5 8V3h12v13h-5M3.5 8h12v13h-12z', save: 'M12 3v11M8 10.5l4 3.7 4-3.7M4 15v5h16v-5', bookmark: 'M4 5c3 0 6 .5 8 2 2-1.5 5-2 8-2v14c-3 0-6 .5-8 2-2-1.5-5-2-8-2zM12 7v14', print: 'M7 8V3h10v5M6.5 17H3.5V8h17v9h-3M7 14h10v7H7z',
  add: 'M12 4v16M4 12h16', up: 'M12 20V4M5.5 10.5L12 4l6.5 6.5', search: 'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13zM15.3 15.3L21 21', folder: 'M3 19V5.5h6l2 2.5h10v11z', file: 'M6 2.5h8l4.5 4.5v14.5H6zM14 2.5V7h4.5', bolt: 'M13 2L5 13.5h6L10 22l9-12h-6.5z', turn: 'M4 9a8.5 8.5 0 0 1 15-1.5M19.5 3.5v4.5H15M20 15a8.5 8.5 0 0 1-15 1.5M4.5 20.5V16H9',
}
export const Glyph = ({ name, size = 22, weight = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shapes[name]} /></svg>
)

/** The class of what looks like these windows. */
export function dress() {
  if (!document.querySelector('#over-look')) document.head.append(Object.assign(document.createElement('style'), { id: 'over-look', textContent: look }))
  return `over${glass ? ' glass' : ''}`
}

/** Draws something over the app until it calls what `draw` is given, which ends the promise with that value. */
export function show(draw, { through = false } = {}) {
  const place = Object.assign(document.createElement('div'), { className: `${dress()}${through ? ' through' : ''}` })
  place.dataset.scheme = scheme()
  document.body.append(place)
  // What is typed in the app stays behind it, as does its keyboard.
  if (!through) document.activeElement?.blur?.()
  const root = createRoot(place)
  return new Promise(done => root.render(draw(value => {
    done(value)
    setTimeout(() => { root.unmount(); place.remove() })
  })))
}

/** Whether what slides in has done so, and how it leaves again. */
export function useSlide(close, time = 420) {
  const [shown, set] = useState(false), left = useRef(false)
  useEffect(() => {
    // After it was drawn once where it comes from. Not by frame: a page in the background has none.
    const timer = setTimeout(() => set(true), 20)
    return () => clearTimeout(timer)
  }, [])
  return [shown && !left.current, value => {
    if (left.current) return
    left.current = true
    set(false)
    setTimeout(() => close(value), time)
  }]
}

/**
 * A sheet, which can be pulled down. `kind` is how much it covers: `page` all but the top, `low` as little as it can, `full`
 * everything. `children` gets what closes it with a value. Pulled away, it closes with `otherwise`.
 */
export function Sheet({ close, kind = 'page', otherwise, children, style, grouped, locked }) {
  const [shown, leave] = useSlide(close), sheet = useRef(null), from = useRef(null)
  const cancel = () => leave(otherwise)
  const move = event => {
    if (!from.current) return
    const by = Math.max(0, event.clientY - from.current.y)
    if (!from.current.moved && by < 6) return
    from.current.moved = true
    sheet.current.style.transition = 'none'
    sheet.current.style.transform = `translateY(${by}px)`
  }
  const end = event => {
    const start = from.current
    from.current = null
    if (!start?.moved) return
    sheet.current.style.transition = sheet.current.style.transform = ''
    const by = event.clientY - start.y
    if (by > sheet.current.offsetHeight / 3 || by / (event.timeStamp - start.time) > 0.5) cancel()
  }
  return (
    <>
      <div className="dim" data-shown={shown} onClick={locked ? undefined : cancel} />
      <div ref={sheet} role="dialog" aria-modal="true" className={`sheet ${kind}`} data-shown={shown}
        style={{ ...kind === 'page' && { top: 'calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 10px)' }, ...grouped && { background: 'var(--grouped)' }, ...style }}
        onPointerDown={event => { if (kind !== 'full' && !locked && !event.target.closest('.body, button, input, textarea')) { from.current = { y: event.clientY, time: event.timeStamp }; event.currentTarget.setPointerCapture(event.pointerId) } }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {kind !== 'full' && glass && <div className="grab" />}
        {children(leave)}
      </div>
    </>
  )
}

/** The bar on top of a sheet. iOS 26 has signs in place of the words. */
export const Bar = ({ title, under, onCancel, cancel = 'Cancel', done, onDone, disabled }) => (
  <div className="bar">
    {onCancel ? <button onClick={onCancel} aria-label={cancel}>{glass ? <Glyph name="close" /> : cancel}</button> : <span />}
    <b>{title}{under && <small>{under}</small>}</b>
    {done ? <button className="strong" onClick={onDone} disabled={disabled} aria-label={done}>{glass ? <Glyph name="check" /> : done}</button> : <span />}
  </div>
)

/** Room for the line at the bottom of the screen. */
export const bottom = 'var(--safe-bottom, env(safe-area-inset-bottom, 0px))'
export const top = 'var(--safe-top, env(safe-area-inset-top, 0px))'

/** Lets the visitor choose files of their own computer. Nothing, if they close it. */
export function choose({ accept = '', multiple = false, capture } = {}) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple })
  if (capture) input.capture = capture
  return new Promise(done => {
    input.onchange = () => done([...input.files])
    input.oncancel = () => done([])
    input.click()
  })
}
