// Which ways a finger can still scroll the page where a gesture is listened for.
const isSet = value => value !== undefined && Math.abs(value) !== Number.MAX_SAFE_INTEGER

/** On a phone a gesture leaves the scrolling to the list until it's sure that it is meant. `one` has the settings of a pan. */
export function freeFor(kind, one = {}) {
  if (['Tap', 'LongPress', 'Hover', 'Pinch', 'Rotation'].includes(kind)) return 'xy'
  if (kind !== 'Pan') return ''
  if (one.activateAfterLongPress > 0) return 'xy'
  const starts = axis => isSet(one[`activeOffset${axis}Start`]) || isSet(one[`activeOffset${axis}End`]), fails = axis => isSet(one[`failOffset${axis}Start`]) || isSet(one[`failOffset${axis}End`])
  // With a distance of its own it starts in every direction.
  const isOpen = one.minDistSq !== undefined && one.minDistSq !== Number.MAX_SAFE_INTEGER
  return [['x', 'X', 'Y'], ['y', 'Y', 'X']].filter(([, axis, other]) => fails(axis) || (!isOpen && starts(other) && !starts(axis))).map(([axis]) => axis).join('')
}
/** What all the gestures of a view leave, where something scrolls at all. */
export const touchActionOf = (frees, scrolls) => [...scrolls].filter(axis => frees.every(free => free.includes(axis))).map(axis => `pan-${axis}`).join(' ') || 'none'
