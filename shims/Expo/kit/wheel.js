// The wheels of a picker, which a finger, the mouse and its wheel turn.
import { useEffect, useRef, useState } from 'react'
import { animate, drag } from './drag'
import { css, range } from './style'

const row = 32, turn = 20, radius = row / 2 / Math.tan(turn * Math.PI / 360)
css(`
.mw-wheels{position:relative;display:flex;justify-content:center;overflow:hidden;padding:0 8px;-webkit-mask:linear-gradient(transparent,#000 30%,#000 70%,transparent);mask:linear-gradient(transparent,#000 30%,#000 70%,transparent)}
.mw-wheels::before{content:"";position:absolute;left:8px;right:8px;top:50%;height:${row + 2}px;margin-top:-${row / 2 + 1}px;border-radius:${row / 3}px;background:var(--band,var(--fill3))}
.mw-wheel{position:relative;flex:1 1 0;min-width:0;height:100%;touch-action:none;perspective:900px;outline:none}
.mw-wheel>div{position:absolute;left:0;right:0;top:50%;height:${row}px;margin-top:-${row / 2}px;line-height:${row}px;font-size:22px;white-space:nowrap;text-overflow:ellipsis;backface-visibility:hidden;padding:0 8px;display:flex;align-items:center}
.mw-wheel>div>span{overflow:hidden;text-overflow:ellipsis}
`)
const sides = { left: 'flex-start', center: 'center', right: 'flex-end' }

/** The frame around wheels next to each other. */
export const Wheels = ({ height = 216, children, style, band }) => <div className="mw-wheels" style={{ height, ...(band && { '--band': band }), ...style }}>{children}</div>

/**
 * One wheel. `items` are texts or elements, or anything with a `length` and `at`, and with `loops` the first comes after the last. `onChange` hears of a new one
 * once the wheel stands still.
 */
export function Wheel({ items, index = 0, onChange, loops = false, align = 'center', flex, disabled, color, itemStyle, label }) {
  const count = items.length, [at, setAt] = useState(index), state = useRef({ at: index })
  const now = state.current
  now.index = index
  const put = next => { now.at = next; setAt(next) }
  const wrap = place => (count ? ((place % count) + count) % count : 0)
  const stop = () => { now.stop?.(); now.stop = undefined; clearTimeout(now.timer) }
  const settle = (to, time = 300) => {
    stop()
    to = Math.round(loops ? to : range(to, 0, count - 1))
    const from = now.at
    now.stop = animate(Math.max(time, 1), part => put(from + (to - from) * (1 - (1 - part) ** 3)), () => {
      now.stop = undefined
      put(wrap(to))
      if (wrap(to) !== now.index) onChange?.(wrap(to))
    })
  }
  const latest = useRef(settle)
  latest.current = settle
  useEffect(() => {
    // It goes back to what it is told, also if that is not what it was turned to.
    if (now.stop || now.isHeld) return
    const near = loops ? now.at + ((index - now.at) % count + count * 1.5) % count - count / 2 : index
    if (wrap(Math.round(now.at)) !== index) { const from = now.at; now.stop = animate(300, part => put(from + (near - from) * (1 - (1 - part) ** 3)), () => { now.stop = undefined; put(index) }) }
  }, [index, count])
  useEffect(() => stop, [])

  const down = event => {
    if (disabled) return
    event.stopPropagation()
    const isMoving = !!now.stop
    stop()
    now.isHeld = true
    const from = now.at, box = event.currentTarget.getBoundingClientRect(), place = Math.asin(range((event.clientY - box.top - box.height / 2) / radius, -1, 1)) * 180 / Math.PI / turn
    let isTap = !isMoving
    drag(event, {
      move: (x, y) => {
        if (Math.abs(y) > 4) isTap = false
        const next = from - y / row
        put(loops ? next : next < 0 ? next / 3 : next > count - 1 ? count - 1 + (next - count + 1) / 3 : next)
      },
      end: (x, y, speed) => {
        now.isHeld = false
        const far = -speed.y * 260 / row
        settle(isTap ? now.at + place : now.at + far, range(Math.abs(far) * 90, 250, 1100))
      },
    })
  }
  const element = useRef()
  useEffect(() => {
    // React's own listener can't keep the page from moving.
    const wheel = event => {
      event.preventDefault()
      if (disabled) return
      stop()
      put(loops ? now.at + event.deltaY / 60 : range(now.at + event.deltaY / 60, 0, count - 1))
      now.timer = setTimeout(() => latest.current(now.at, 180), 120)
    }
    const on = element.current
    on.addEventListener('wheel', wheel, { passive: false })
    return () => on.removeEventListener('wheel', wheel)
  }, [count, loops, disabled])
  const key = event => { const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (by && !disabled) { event.preventDefault(); settle(Math.round(now.at) + by, 180) } }

  const rows = [], middle = Math.round(at)
  for (let place = middle - 4; place <= middle + 4; place++) {
    if (!count || (!loops && (place < 0 || place >= count)) || (loops && count < 9 && Math.abs(place - middle) >= count / 2)) continue
    const angle = (at - place) * turn, far = Math.abs(at - place)
    rows.push(
      <div key={place} aria-hidden={place !== middle} style={{ transform: `translateZ(${-radius}px) rotateX(${angle}deg) translateZ(${radius}px)`, opacity: far < 0.5 ? 1 : range(0.62 - far * 0.12, 0, 1), justifyContent: sides[align], color, ...itemStyle }}>
        <span>{items.at(wrap(place))}</span>
      </div>)
  }
  return <div ref={element} role="spinbutton" aria-label={label} aria-valuenow={wrap(middle)} aria-valuetext={typeof items.at(wrap(middle)) === 'string' ? items.at(wrap(middle)) : undefined} tabIndex={disabled ? undefined : 0} className="mw-wheel" onPointerDown={down} onKeyDown={key} style={{ flex, opacity: disabled ? 0.5 : undefined }}>{rows}</div>
}
