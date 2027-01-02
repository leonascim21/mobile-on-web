// How a UIScrollView moves. Places are in points and times in milliseconds, so speeds are in points per millisecond.

/** How far content follows a finger that is `distance` past its end, in a view of this size. */
export const stretched = (distance, size) => Math.sign(distance) * (1 - 1 / (Math.abs(distance) * 0.55 / size + 1)) * size
/** The distance of the finger for content that is this far past its end. */
export const unstretched = (shown, size) => (Math.abs(shown) < size ? Math.sign(shown) * (1 / (1 - Math.abs(shown) / size) - 1) * size / 0.55 : shown)

export const rateOf = rate => (rate === 'fast' ? 0.99 : rate === 'normal' || rate == null ? 0.998 : Math.min(0.9999, Math.max(0.5, Number(rate) || 0.998)))
/** Where content that is let go at this speed comes to a stop. */
export const landing = (from, speed, rate) => from - speed / Math.log(rate)

/** Where a view with pages or with places to stop at comes to rest instead, or nothing if it has none. All of it is in React Native's numbers. */
export function restOf({ pagingEnabled, snapToOffsets, snapToInterval, snapToAlignment, snapToStart = true, snapToEnd = true, disableIntervalMomentum }, { at, from, target, speed, size, end }) {
  const within = place => Math.min(Math.max(0, place), end)
  if (snapToOffsets?.length) {
    const first = Math.min(...snapToOffsets), last = Math.max(...snapToOffsets), aim = disableIntervalMomentum ? at : target
    if (!snapToEnd && aim >= last) return at >= last ? undefined : last
    if (!snapToStart && aim <= first) return at <= first ? undefined : first
    const before = Math.max(0, ...snapToOffsets.filter(one => one <= aim)), after = Math.min(end, ...snapToOffsets.filter(one => one >= aim))
    return within(speed > 0 ? after : speed < 0 ? before : aim - before < after - aim ? before : after)
  }
  if (snapToInterval > 0) {
    const shift = snapToAlignment === 'center' ? (size + snapToInterval) / 2 : snapToAlignment === 'end' ? size : 0
    const index = ((disableIntervalMomentum ? at : target) + shift) / snapToInterval
    return within((speed > 0 ? Math.ceil(index) : speed < 0 ? Math.floor(index) : Math.round(index)) * snapToInterval - shift)
  }
  if (pagingEnabled) {
    // One page at most, and a slow drag only turns one when it is more than half of the way.
    const page = Math.round(from / size), wanted = Math.abs(speed) > 0.2 ? (speed > 0 ? Math.floor(at / size) + 1 : Math.ceil(at / size) - 1) : Math.round(at / size)
    return within(Math.min(page + 1, Math.max(page - 1, wanted)) * size)
  }
}

/** All the places where such a view can rest, for a browser that scrolls it by itself. */
export function restsOf(props, size, end) {
  const { pagingEnabled, snapToOffsets, snapToInterval, snapToAlignment } = props, within = place => Math.min(Math.max(0, place), end)
  if (snapToOffsets?.length) return [...new Set([0, ...snapToOffsets.map(within), end])]
  const step = snapToInterval > 0 ? snapToInterval : pagingEnabled ? size : 0
  if (!step) return []
  const shift = snapToInterval > 0 ? snapToAlignment === 'center' ? (size + step) / 2 : snapToAlignment === 'end' ? size : 0 : 0
  return [...new Set(Array.from({ length: Math.min(2000, Math.ceil((end + shift) / step) + 1) }, (_, index) => within(index * step - shift)))]
}

const spring = 0.0109
/** From one place to another with the speed it has, and without going back and forth. */
const settle = (from, to, speed) => {
  const way = from - to, push = speed + spring * way, length = Math.log(Math.max(2, 20 * (Math.abs(way) + Math.abs(push) / spring))) / spring + 120
  return { length, at: time => (time >= length ? to : to + (way + push * time) * Math.exp(-spring * time)) }
}

/**
 * The movement after content is let go: `length` is how long it takes, and `at(time)` where it is then. `to` is where it has to
 * stop, and without it the content glides. At `low` and `high` it goes on for a bit and comes back, unless it can't.
 */
export function glide({ from, speed, rate, to, low, high, bounces }) {
  const inside = place => Math.min(Math.max(low, place), high)
  if (from < low || from > high) return settle(from, to ?? inside(from), speed)
  if (to !== undefined) {
    const way = to - from, pull = speed / way
    if (Math.abs(way) < 0.5) return settle(from, to, speed)
    // As if it slowed down a little more or less than it would by itself.
    if (pull > 0.006 && pull < 0.02) {
      const length = Math.log(Math.max(2, 2 * Math.abs(way))) / pull
      return { length, at: time => (time >= length ? to : to - way * Math.exp(-pull * time)) }
    }
    return settle(from, to, speed)
  }
  const fall = Math.log(rate), free = time => from + speed * (Math.exp(fall * time) - 1) / fall, end = free(Infinity)
  const length = Math.abs(speed) < 0.02 ? 0 : Math.log(0.02 / Math.abs(speed)) / fall
  if (free(length) >= low && free(length) <= high) return { length, at: free }
  const edge = end < low ? low : high, hit = Math.log(1 + (edge - from) * fall / speed) / fall
  if (!bounces) return { length: hit, at: time => inside(free(time)) }
  const back = settle(edge, edge, speed * Math.exp(fall * hit))
  return { length: hit + back.length, at: time => (time < hit ? free(time) : back.at(time - hit)) }
}

/** The speed of a drag at its end, from its last places. It is none if the pointer was held still. */
export function speedOf(samples, now) {
  const recent = samples.filter(({ time }) => now - time < 100)
  if (recent.length < 2) return 0
  const first = recent[0], last = recent[recent.length - 1]
  return last.time > first.time ? (last.at - first.at) / (last.time - first.time) : 0
}
