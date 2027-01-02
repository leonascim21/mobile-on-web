import { useEffect, useRef } from 'react'

/**
 * Follows a finger or the mouse from where it went down. `move` and `end` get how far it went, and `end` also how fast it was,
 * in points per millisecond.
 */
export function drag(event, { move, end }) {
  const target = event.currentTarget, { clientX: x, clientY: y, pointerId } = event
  let last = [[x, y, event.timeStamp]], isFar = false
  const moved = next => {
    if (next.pointerId !== pointerId) return
    // Not before it moves, as what has the pointer gets the click too.
    if (!isFar && Math.hypot(next.clientX - x, next.clientY - y) > 6) {
      isFar = true
      try { target.setPointerCapture(pointerId) } catch { /* It is up again. */ }
    }
    last = [...last.filter(one => next.timeStamp - one[2] < 100), [next.clientX, next.clientY, next.timeStamp]]
    move?.(next.clientX - x, next.clientY - y, next)
  }
  const done = next => {
    if (next.pointerId !== pointerId) return
    for (const [name, listener] of listeners) window.removeEventListener(name, listener, true)
    const [fromX, fromY, from] = last[0], [toX, toY] = last.at(-1), time = Math.max(next.timeStamp - from, 1)
    end?.(toX - x, toY - y, { x: (toX - fromX) / time, y: (toY - fromY) / time }, next)
  }
  const listeners = [['pointermove', moved], ['pointerup', done], ['pointercancel', done]]
  for (const [name, listener] of listeners) window.addEventListener(name, listener, true)
}

/** Calls `step` with how much of `time` went by, from 0 to 1, until it is over. Returns what stops it. */
export function animate(time, step, done) {
  const start = performance.now()
  let frame = requestAnimationFrame(function next(now) {
    const part = Math.min((now - start) / time, 1)
    step(part)
    if (part < 1) frame = requestAnimationFrame(next)
    else done?.()
  })
  return () => cancelAnimationFrame(frame)
}

/**
 * Lets a mouse scroll an element as a finger does. `snap` gets where it would come to rest and where it was, and gives where it
 * stops instead.
 */
export function useMouseScroll(ref, across, snap) {
  const latest = useRef(snap)
  latest.current = snap
  useEffect(() => {
    const element = ref.current, name = across ? 'scrollLeft' : 'scrollTop'
    let stop
    const down = event => {
      stop?.()
      if (event.pointerType !== 'mouse' || event.button || event.target.closest('input,textarea,.mw-slider,.mw-wheel,.mw-switch,.mw-segments,.ui-grip')) return
      const from = element[name]
      let isMine
      drag({ currentTarget: element, clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId, timeStamp: event.timeStamp }, {
        move: (x, y) => {
          if (isMine === undefined && Math.hypot(x, y) > 6) { isMine = Math.abs(across ? x : y) > Math.abs(across ? y : x); if (isMine) element.style.scrollSnapType = 'none' }
          if (isMine) element[name] = from - (across ? x : y)
        },
        end: (x, y, speed) => {
          if (!isMine) return
          const start = element[name], rest = start - (across ? speed.x : speed.y) * 325, goal = latest.current?.(rest, from) ?? rest
          stop = animate(latest.current ? 350 : 1600, part => { element[name] = start + (goal - start) * (1 - (latest.current ? (1 - part) ** 3 : Math.exp(-part * 5))) }, () => { element.style.scrollSnapType = '' })
        },
      })
    }
    element.addEventListener('pointerdown', down)
    return () => { stop?.(); element.removeEventListener('pointerdown', down) }
  }, [across])
}
/** Stops at whole pages, at most one further. */
export const byPage = ref => (rest, from) => { const size = ref.current.clientWidth, at = Math.round(from / size); return Math.min(Math.max(Math.round(rest / size), at - 1), at + 1) * size }
