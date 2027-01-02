// How large sheets and the floating bar of tabs are.
import { project } from './motion'

/** The room around that bar, and between its parts. */
export const side = 21, gap = 8

/** The heights a sheet stops at, from the lowest. `whole` is that of the largest, `bottom` what the phone's own bar takes of it. */
export function detentsOf(allowed, whole, bottom, content) {
  if (allowed === 'fitToContents' || allowed?.[0] === -1) return [Math.min(content, whole)]
  const parts = allowed === 'medium' ? [0.5] : allowed === 'all' ? [0.5, 1] : Array.isArray(allowed) && allowed.length ? allowed : [1]
  return parts.map(part => (part >= 1 ? whole : Math.round(Math.max(0, part) * (whole - bottom) + bottom)))
}

/** Where a sheet goes that is let go: to one of its heights, or to 0. */
export function settle(height, speed, detents, canLeave) {
  const aim = height - project(speed, 0.99), stops = canLeave ? [0, ...detents] : detents
  // Nobody throws one away that only moved a little.
  return stops.reduce((best, stop) => (Math.abs(stop - aim) < Math.abs(best - aim) ? stop : best))
}

/** Where everything in the floating bar goes. */
export function layoutOf(width, count, { hasAlone, isSmall, isSearching, isInline, inset = 0 }) {
  const room = width - 2 * (side + inset), small = 48, height = isInline ? 48 : 62
  if (isSearching) return { height: small, capsule: { left: side + inset, width: small }, alone: undefined, free: { left: side + inset + small + gap, width: room - small - gap } }
  if (isSmall) {
    const last = side + inset + room - small
    return { height: small, capsule: { left: side + inset, width: small }, alone: hasAlone ? { left: last, width: small } : undefined, free: { left: side + inset + small + gap, width: room - (small + gap) * (hasAlone ? 2 : 1) } }
  }
  const all = room - (hasAlone ? height + gap : 0), item = Math.min(isInline ? 130 : 94, (all - 8) / Math.max(1, count)), own = item * count + 8
  return { height, item, capsule: { left: hasAlone ? side + inset : side + inset + (room - own) / 2, width: own }, alone: hasAlone ? { left: side + inset + room - height, width: height } : undefined, free: { left: side + inset, width: room } }
}
