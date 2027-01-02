/** What a pull moves when it goes further than it should: less and less, as in iOS. */
export const stretch = (distance, size = 874) => distance <= 0 ? 0 : (1 - 1 / (distance * 0.55 / size + 1)) * size

/** Points per millisecond at the end of a movement, from its last places. */
export function speed(samples, now) {
  const recent = samples.filter(({ at }) => now - at < 100)
  if (recent.length < 2) return 0
  const first = recent[0], last = recent.at(-1)
  return last.at === first.at ? 0 : (last.y - first.y) / (last.at - first.at)
}
