// How pages move on an iPhone, without anything of a page in it.

/** The page that a finger leaves: the next one after a flick, and else the nearest. `velocity` is in pages per millisecond. */
export function pageAfter(at, velocity, from, count) {
  const wanted = Math.abs(velocity) > 0.0006 ? (velocity > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) : Math.round(at)
  return Math.max(0, Math.min(count - 1, Math.max(from - 1, Math.min(from + 1, wanted))))
}

/** Where a page is that was let go: it settles without swinging back. */
export function settle(from, to, velocity, time) {
  const pull = 0.0125, gap = from - to
  return to + (gap + (velocity + pull * gap) * time) * Math.exp(-pull * time)
}

/** How far something gives way past its end, as a part of a page. */
export const giveWay = over => (1 - 1 / (Math.abs(over) * 0.55 + 1)) * Math.sign(over)
