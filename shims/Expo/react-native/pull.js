import { getResponderNode, terminateResponder } from 'react-native-web/dist/modules/useResponderEvents/ResponderSystem'
import { speed } from './motion'

// Pulling something down with a finger or a mouse: a sheet, a list that refreshes.

const scrolls = element => /auto|scroll/.test(getComputedStyle(element).overflowY)
/** Whether everything that scrolls between the two is at its top, and has no use for a pull itself. */
export function isAtTop(target, until) {
  for (let one = target; one && one !== until.parentElement; one = one.parentElement) if (one.dataset.refreshes || (one.scrollTop > 0 && scrolls(one))) return false
  return true
}

/** Takes the touch away from what it started on: that isn't pressed any more, and gets no click either. */
export function takeOver() {
  if (getResponderNode()) terminateResponder()
  const stop = event => { event.stopPropagation(); event.preventDefault() }
  window.addEventListener('click', stop, { capture: true, once: true })
  window.addEventListener('pointerdown', () => window.removeEventListener('click', stop, true), { capture: true, once: true })
  return () => setTimeout(() => window.removeEventListener('click', stop, true), 50)
}

/** Follows pulls that start on `element`. `onMove` gets how far down it is, `onEnd` that and the speed. Returns what ends it. */
export function onPull(element, { canStart, onStart, onMove, onEnd }) {
  let from, taken, samples, free, touched = 0
  const point = event => event.touches?.[0] ?? event.changedTouches?.[0] ?? event
  const start = event => {
    if (event.button || event.touches?.length > 1 || event.target.closest('input[type=range]')) return
    const { clientX: x, clientY: y } = point(event)
    from = { x, y, target: event.target, isText: !!event.target.closest('input, textarea') }
    taken = false
    samples = []
    if (event.type === 'mousedown') {
      // A browser sends mouse events after a touch as well.
      if (Date.now() - touched < 800) { from = undefined; return }
      document.addEventListener('mousemove', move)
      document.addEventListener('mouseup', end)
    }
  }
  const move = event => {
    if (!from) return
    const { clientX, clientY } = point(event), x = clientX - from.x, y = clientY - from.y
    if (!taken) {
      if (Math.hypot(x, y) < 6) return
      // Something inside took it, or it goes another way, or a mouse selects text.
      if (event.defaultPrevented || y < Math.abs(x) * 1.2 || (from.isText && !event.touches) || !canStart(from.target)) { from = undefined; release(); return }
      taken = true
      free = takeOver()
      onStart?.()
      from.y = clientY
    }
    event.preventDefault()
    event.stopPropagation()
    samples.push({ at: event.timeStamp, y: clientY })
    onMove(Math.max(0, clientY - from.y))
  }
  const release = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', end) }
  const end = event => {
    if (event.type.startsWith('touch')) touched = Date.now()
    release()
    if (from && taken) {
      free()
      // What a mouse selected on its way would be dragged the next time.
      if (!event.touches) getSelection()?.removeAllRanges()
      onEnd(Math.max(0, point(event).clientY - from.y), event.type === 'touchcancel' ? 0 : speed(samples, event.timeStamp))
    }
    from = undefined
  }
  element.addEventListener('mousedown', start)
  element.addEventListener('touchstart', start, { passive: true })
  element.addEventListener('touchmove', move, { passive: false })
  for (const name of ['touchend', 'touchcancel']) element.addEventListener(name, end)
  return () => {
    release()
    element.removeEventListener('mousedown', start)
    element.removeEventListener('touchstart', start)
    element.removeEventListener('touchmove', move)
    for (const name of ['touchend', 'touchcancel']) element.removeEventListener(name, end)
  }
}
