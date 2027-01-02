// How things move on iOS.

/** UIKit's spring for screens and sheets (a mass of 3, a stiffness of 1000): from 1 to 0, `time` in seconds, with a first speed in lengths per second. */
export const spring = (time, speed = 0, stiffness = 18.257) => Math.exp(-stiffness * time) * (1 + (speed + stiffness) * time)

/** A curve of CSS, `cubic-bezier(x1, y1, x2, y2)`. */
export const bezier = (x1, y1, x2, y2) => {
  const at = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t
  return x => {
    let low = 0, high = 1, t = x
    for (let step = 0; step < 20; step++) {
      if (at(x1, x2, t) < x) low = t
      else high = t
      t = (low + high) / 2
    }
    return x <= 0 ? 0 : x >= 1 ? 1 : at(y1, y2, t)
  }
}
export const easeInOut = bezier(0.42, 0, 0.58, 1)

/**
 * Moves a number to another and calls `step` with it for every frame. Without a duration it is a spring, which goes on with the
 * speed it is given (per second). Returns what ends it early: at its end, or where it is with `stop(false)`.
 */
export function move({ from, to, speed = 0, duration, step, done }) {
  const start = performance.now(), way = from - to
  let frame, isOver = false
  const end = (finish = true) => {
    if (isOver) return
    isOver = true
    cancelAnimationFrame(frame)
    if (finish) { step(to); done?.() }
  }
  const draw = now => {
    const time = Math.max(0, now - start) / 1000
    // A spring is as good as there after this. One that starts fast toward its end would go past it.
    if (time >= (duration ?? 0.55) || !way) return end()
    const left = duration ? 1 - easeInOut(time / duration) : Math.min(1.5, Math.max(speed / way < 0 ? 0 : -1, spring(time, speed / way)))
    step(to + way * left)
    if (!isOver) frame = requestAnimationFrame(draw)
  }
  step(from)
  frame = requestAnimationFrame(draw)
  return end
}

/** How far something gives when it is pulled further than it goes. */
export const rubber = (distance, size, give = 0.55) => Math.sign(distance) * (1 - 1 / (Math.abs(distance) * give / size + 1)) * size

/** Where something thrown comes to rest, as UIScrollView has it. */
export const project = (speed, rate = 0.998) => (speed / 1000) * rate / (1 - rate)
