// The controls of iOS, at the sizes they have there: those of iOS 26 for an app that is made for it, or those before.
import { useEffect, useRef, useState } from 'react'
import { glass } from '../made-for'
import { drag } from './drag'
import { css, range } from './style'

const [switchWidth, switchHeight, knobWidth, knobHeight] = glass ? [63, 28, 37, 24] : [51, 31, 27, 27]
css(`
.mw .mw-switch{position:relative;flex:none;width:${switchWidth}px;height:${switchHeight}px;border-radius:99px;background:var(--fill2);transition:background .25s;touch-action:pan-y}
.mw .mw-switch[aria-checked=true]{background:var(--on,var(--green))}
.mw .mw-switch::before{content:"";position:absolute;left:2px;top:2px;width:${knobWidth}px;height:${knobHeight}px;border-radius:99px;background:#fff;box-shadow:0 3px 8px rgba(0,0,0,${glass ? '.08' : '.15'}),0 1px 1px rgba(0,0,0,.06);transition:transform .3s cubic-bezier(.3,1.3,.6,1),width .2s,background .2s}
.mw .mw-switch[aria-checked=true]::before{transform:translateX(${switchWidth - knobWidth - 4}px)}
${glass ? '.mw .mw-switch:active::before{scale:1.12 1.25;background:rgba(255,255,255,.9)}' : `.mw .mw-switch:active::before{width:${knobWidth + 5}px}.mw .mw-switch[aria-checked=true]:active::before{transform:translateX(${switchWidth - knobWidth - 9}px)}`}
.mw .mw-switch:disabled{opacity:.5}
.mw .mw-slider{position:relative;height:${glass ? 31 : 32}px;min-width:60px;touch-action:pan-y;outline:none}
.mw-slider i{position:absolute;left:0;right:0;top:50%;height:${glass ? 6 : 4}px;margin-top:-${glass ? 3 : 2}px;border-radius:9px;background:var(--rest,var(--fill2))}
.mw-slider i+i{right:auto;background:var(--done,var(--tint))}
.mw-slider b{position:absolute;top:50%;width:${glass ? 37 : 28}px;height:${glass ? 24 : 28}px;margin-top:-${glass ? 12 : 14}px;border-radius:99px;background:var(--knob,#fff);box-shadow:0 .5px 5px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.08);transition:scale .25s cubic-bezier(.3,1.3,.6,1)}
${glass ? '.mw-slider.on b{scale:1.25 1.35;background:rgba(255,255,255,.75)}' : ''}
.mw-slider[aria-disabled=true]{opacity:.5}
.mw-stepper{display:flex;flex:none;width:94px;height:32px;border-radius:${glass ? 16 : 8}px;background:var(--fill3)}
.mw .mw-stepper button{flex:1;display:grid;place-items:center;touch-action:manipulation}
.mw-stepper button+button{position:relative}
.mw-stepper button+button::before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:1px;background:var(--label4)}
.mw-stepper button:disabled{color:var(--label3)}
.mw-stepper button:active{background:var(--fill3);border-radius:inherit}
.mw-segments{position:relative;display:flex;height:32px;min-width:0;border-radius:${glass ? 16 : 9}px;background:var(--segments,var(--fill3));touch-action:pan-y;isolation:isolate}
.mw-segments.on .mw-pill{scale:${glass ? '1.04 1.12' : '.95'}}
.mw .mw-segments button{flex:1 1 0;min-width:0;padding:0 8px;font-size:13px;font-weight:400;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;justify-content:center;gap:4px}
.mw .mw-segments button[aria-selected=true]{font-weight:500}
.mw-segments button:disabled{opacity:.35}
.mw-pill{position:absolute;z-index:-1;top:2px;bottom:2px;border-radius:${glass ? 14 : 7}px;background:var(--pill,#fff);box-shadow:0 3px 8px rgba(0,0,0,.1),0 0 1px rgba(0,0,0,.06);transition:left .32s cubic-bezier(.3,1.15,.5,1),scale .2s}
.dark .mw-pill,.dark.mw-pill{background:var(--pill,#636366)}
${glass ? '' : '.mw-segments hr{position:absolute;z-index:-2;top:8px;bottom:8px;width:1px;margin:0;border:0;background:var(--label4)}'}
.mw-spinner{display:block;flex:none;animation:mw-spin .8s steps(8) infinite}
@keyframes mw-spin{to{transform:rotate(360deg)}}
.mw-bar{position:relative;height:4px;border-radius:2px;overflow:hidden;background:var(--fill)}
.mw-bar i{position:absolute;inset:0 auto 0 0;border-radius:2px;background:var(--tint);transition:width .25s}
.mw-bar.free i{width:40%;animation:mw-free 1.4s ease-in-out infinite}
@keyframes mw-free{from{left:-40%}to{left:100%}}
`)

/** `on` is its colour while it is on. */
export function Switch({ value, onChange, disabled, on, style, ...rest }) {
  const dragged = useRef(false)
  const down = event => {
    dragged.current = false
    drag(event, { move: x => { if (!dragged.current && (value ? x < -10 : x > 10)) { dragged.current = true; onChange?.(!value) } } })
  }
  return <button type="button" role="switch" className="mw-switch" aria-checked={!!value} disabled={disabled} onPointerDown={down} onClick={event => { event.stopPropagation(); if (!dragged.current) onChange?.(!value) }} style={{ ...(on && { '--on': on }), ...style }} {...rest} />
}

export const snapped = (value, step, min, max) => range(step ? Number((min + Math.round((value - min) / step) * step).toFixed(8)) : value, min, max)

/** It follows a finger from where it is, as the knob does on a phone. With `jumps` it goes to where it is touched. `image` is a knob of its own. */
export function Slider({ value = 0, min = 0, max = 1, step = 0, low = min, high = max, onChange, onStart, onEnd, disabled, done, rest, knob, image, jumps, style, ...other }) {
  const [isOn, setOn] = useState(false), latest = useRef(value)
  latest.current = value
  const width = glass ? 37 : 28, part = max > min ? range((value - min) / (max - min), 0, 1) : 0
  const set = next => { next = range(snapped(next, step, min, max), low, high); if (next !== latest.current) { latest.current = next; onChange?.(next) } }
  const down = event => {
    if (disabled) return
    event.stopPropagation()
    const box = event.currentTarget.getBoundingClientRect(), room = Math.max(box.width - width, 1)
    const from = jumps ? min + range((event.clientX - box.left - width / 2) / room, 0, 1) * (max - min) : latest.current
    setOn(true)
    onStart?.(latest.current)
    if (jumps) set(from)
    drag(event, { move: x => set(from + x / room * (max - min)), end: () => { setOn(false); onEnd?.(latest.current) } })
  }
  const key = event => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
    if (by && !disabled) { event.preventDefault(); set(latest.current + by * (step || (max - min) / 10)) }
  }
  return (
    <div role="slider" tabIndex={disabled ? undefined : 0} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} aria-disabled={disabled} className={`mw-slider${isOn ? ' on' : ''}`} onPointerDown={down} onKeyDown={key}
      style={{ ...(done && { '--done': done }), ...(rest && { '--rest': rest }), ...(knob && { '--knob': knob }), ...style }} {...other}>
      <i /><i style={{ width: `calc((100% - ${width}px) * ${part} + ${width / 2}px)` }} /><b style={{ left: `calc((100% - ${width}px) * ${part})`, ...(image && { display: 'grid', placeItems: 'center', background: 'none', boxShadow: 'none' }) }}>{image}</b>
    </div>
  )
}

const plus = <svg width="15" height="15" viewBox="0 0 15 15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M1 7.5H14" /></svg>
export function Stepper({ canLess = true, canMore = true, onStep, disabled }) {
  const timer = useRef(), step = useRef(onStep)
  step.current = onStep
  useEffect(() => () => clearTimeout(timer.current), [])
  const hold = by => {
    clearTimeout(timer.current)
    const again = () => { step.current(by); timer.current = setTimeout(again, 100) }
    timer.current = setTimeout(again, 500)
  }
  const button = (by, can, label, child) => (
    <button type="button" aria-label={label} disabled={disabled || !can} onPointerDown={() => hold(by)} onPointerUp={() => clearTimeout(timer.current)} onPointerLeave={() => clearTimeout(timer.current)} onClick={event => { event.stopPropagation(); onStep(by) }}>{child}</button>
  )
  return <div className="mw-stepper" role="group">{button(-1, canLess, 'Decrement', plus)}{button(1, canMore, 'Increment', <div style={{ position: 'relative', height: 15 }}>{plus}<div style={{ position: 'absolute', inset: 0, rotate: '90deg' }}>{plus}</div></div>)}</div>
}

/** `items` are texts or elements. */
export function Segments({ items, index, onChange, disabled, disabledItems = [], style, ...rest }) {
  const [over, setOver] = useState(), at = over ?? index, count = Math.max(items.length, 1)
  const down = event => {
    if (disabled || index == null || index < 0) return
    const box = event.currentTarget.getBoundingClientRect(), place = next => range(Math.floor((next.clientX - box.left) / box.width * count), 0, count - 1)
    // Only what starts on the chosen one drags it along.
    if (place(event) !== index) return
    let now = index
    setOver(index)
    drag(event, { move: (x, y, next) => { now = place(next); setOver(now) }, end: () => { setOver(undefined); if (now !== index) onChange?.(now) } })
  }
  return (
    <div role="tablist" className={`mw-segments${over === undefined ? '' : ' on'}`} onPointerDown={down} style={{ ...(disabled && { opacity: 0.5 }), ...style }} {...rest}>
      {at >= 0 ? <span className="mw-pill" style={{ left: `calc(${at * 100 / count}% + 2px)`, width: `calc(${100 / count}% - 4px)` }} /> : null}
      {glass ? null : items.slice(1).map((_, line) => <hr key={line} style={{ left: `${(line + 1) * 100 / count}%`, opacity: at === line || at === line + 1 ? 0 : 1 }} />)}
      {items.map((item, each) => <button type="button" role="tab" key={each} aria-selected={each === at} disabled={disabled || disabledItems.includes(each)} onClick={event => { event.stopPropagation(); if (each !== index) onChange?.(each) }}>{item}</button>)}
    </div>
  )
}

const spokes = Array.from({ length: 8 }, (_, index) => <line key={index} x1="10" y1="1.9" x2="10" y2="5.1" opacity={0.165 + 0.345 * Math.max(0, (index - 2) / 5)} transform={`rotate(${index * 45} 10 10)`} />)
/** The grey spokes that turn while something loads. */
export const Spinner = ({ size = 20, color, style }) => <svg className="mw-spinner" role="progressbar" width={size} height={size} viewBox="0 0 20 20" stroke={color ?? 'currentColor'} strokeWidth="2.5" strokeLinecap="round" style={style}>{spokes}</svg>

/** Without a part that is done, it moves. */
export const Bar = ({ part, style }) => <div className={`mw-bar${part == null ? ' free' : ''}`} role="progressbar" aria-valuenow={part == null ? undefined : Math.round(part * 100)} style={style}><i style={part == null ? undefined : { width: `${range(part, 0, 1) * 100}%` }} /></div>
