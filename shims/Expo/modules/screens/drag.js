// Gestures of the screens themselves: a swipe back, a sheet pulled down. With a finger and with a mouse.
// They decide late, once it is clear which way it goes, and what is inside keeps what is its own.

import { isRTL } from '../../react-native/inside/direction'

/** Where the mouse is, or the finger with that number if the event is about it. */
const point = (event, finger) => (event.touches ? [...event.changedTouches].find(one => finger === undefined || one.identifier === finger) : event)

/** Whether something between the two can itself scroll further that way, or has gestures of its own. */
export function isTaken(target, until, axis, way) {
  for (let one = target; one && one !== until; one = one.parentElement) {
    const { overflowX, overflowY, touchAction } = getComputedStyle(one)
    if (one.matches('input[type=range], [role=slider], canvas, iframe')) return true
    if (axis === 'x') {
      if (/auto|scroll/.test(overflowX) && one.scrollWidth > one.clientWidth + 1 && ((way > 0) !== isRTL() ? one.scrollLeft > 0 : one.scrollLeft < one.scrollWidth - one.clientWidth - 1)) return true
      if (/^(?:none|pan-y|pinch-zoom)$/.test(touchAction)) return true
    } else if (/auto|scroll/.test(overflowY) && one.scrollHeight > one.clientHeight + 1) {
      if (way > 0 ? one.scrollTop > 0 : one.scrollTop < one.scrollHeight - one.clientHeight - 1) return true
    } else if (/^(?:none|pan-x|pinch-zoom)$/.test(touchAction)) return true
  }
  return false
}

/** The scroll view a touch is in, as far up as `until`. */
export function scrollerOf(target, until) {
  for (let one = target; one && one !== until; one = one.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(one).overflowY) && one.scrollHeight > one.clientHeight + 1) return one
  }
  return undefined
}

let pointer
window.addEventListener('pointerdown', event => { pointer = event.pointerId }, { capture: true })
/** What was pressed isn't any more, and the click that the browser sends after this is for nobody. */
function takeOver(element, target) {
  target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: pointer }))
  // react-native-web lets go of what is pressed in something that scrolls.
  element.dispatchEvent(new Event('scroll'))
  window.getSelection()?.removeAllRanges()
}
function swallowClick() {
  const stop = event => { event.stopPropagation(); event.preventDefault() }
  window.addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50)
}

/**
 * `start(event)` says whether a touch there can become this gesture, `decide({ x, y })` once it went a few points whether it does
 * (undefined: too early to say), and then `move({ x, y })` and `end({ x, y, speedX, speedY })` follow.
 */
export function onDrag(element, { start, decide, begin, move, end }) {
  const down = event => {
    if (event.touches ? event.touches.length > 1 : event.button !== 0) return
    const first = point(event), { target } = event
    if (!start(first, target)) return
    const moved = event.touches ? 'touchmove' : 'mousemove', over = event.touches ? ['touchend', 'touchcancel'] : ['mouseup']
    let isOn = false, trace = []
    const at = event => { const now = point(event, first.identifier); return now && { x: now.clientX - first.clientX, y: now.clientY - first.clientY } }
    const stop = () => {
      // A touch's events go to where it began, even if that is gone by now.
      target.removeEventListener(moved, go)
      window.removeEventListener(moved, go, { capture: true })
      for (const name of over) { target.removeEventListener(name, finish); window.removeEventListener(name, finish, { capture: true }) }
    }
    const go = event => {
      // Only for the innermost screen that wants it, and once.
      if (event.dragSeen) return
      event.dragSeen = true
      const now = at(event)
      if (!now) return
      if (!isOn) {
        if (Math.hypot(now.x, now.y) < 8) return
        const does = !event.defaultPrevented && decide(now, target)
        if (does === undefined) return
        if (!does) return stop()
        isOn = true
        takeOver(element, target)
        begin?.(now)
      }
      if (event.cancelable) event.preventDefault()
      event.stopPropagation()
      trace = [...trace.filter(one => event.timeStamp - one.time < 80), { ...now, time: event.timeStamp }]
      move(now)
    }
    const finish = event => {
      const now = at(event)
      if (!now) return
      stop()
      if (!isOn) return
      if (event.type !== 'touchcancel') swallowClick()
      const past = trace[0] ?? { ...now, time: 0 }, seconds = Math.max(event.timeStamp - past.time, 16) / 1000
      // A finger that rested before it let go has no speed.
      const rested = event.timeStamp - (trace.at(-1)?.time ?? 0) > 60
      end({ ...now, speedX: rested ? 0 : (now.x - past.x) / seconds, speedY: rested ? 0 : (now.y - past.y) / seconds })
    }
    target.addEventListener(moved, go, { passive: false })
    window.addEventListener(moved, go, { capture: true, passive: false })
    for (const name of over) { target.addEventListener(name, finish); window.addEventListener(name, finish, { capture: true }) }
  }
  element.addEventListener('touchstart', down, { passive: true })
  element.addEventListener('mousedown', down)
  return () => { element.removeEventListener('touchstart', down); element.removeEventListener('mousedown', down) }
}
