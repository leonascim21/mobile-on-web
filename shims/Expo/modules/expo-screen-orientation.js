// Turns the phone that the page draws around the app.
import { useEffect, useState } from 'react'
import { onTurn, orientation, turn } from '../phone'

export const Orientation = { UNKNOWN: 0, PORTRAIT_UP: 1, PORTRAIT_DOWN: 2, LANDSCAPE_LEFT: 3, LANDSCAPE_RIGHT: 4 }
export const OrientationLock = { DEFAULT: 0, ALL: 1, PORTRAIT: 2, PORTRAIT_UP: 3, PORTRAIT_DOWN: 4, LANDSCAPE: 5, LANDSCAPE_LEFT: 6, LANDSCAPE_RIGHT: 7, OTHER: 8, UNKNOWN: 9 }
export const SizeClassIOS = { REGULAR: 0, COMPACT: 1, UNKNOWN: 2 }
export const WebOrientationLock = { PORTRAIT_PRIMARY: 'portrait-primary', PORTRAIT_SECONDARY: 'portrait-secondary', PORTRAIT: 'portrait', LANDSCAPE_PRIMARY: 'landscape-primary', LANDSCAPE_SECONDARY: 'landscape-secondary', LANDSCAPE: 'landscape', ANY: 'any', NATURAL: 'natural', UNKNOWN: 'unknown' }
export const WebOrientation = { PORTRAIT_PRIMARY: 'portrait-primary', PORTRAIT_SECONDARY: 'portrait-secondary', LANDSCAPE_PRIMARY: 'landscape-primary', LANDSCAPE_SECONDARY: 'landscape-secondary' }

let lock = OrientationLock.DEFAULT
const subscriptions = new Set()
const now = () => (orientation() === 'landscape' ? Orientation.LANDSCAPE_RIGHT : Orientation.PORTRAIT_UP)
const isLandscape = one => one >= OrientationLock.LANDSCAPE && one <= OrientationLock.LANDSCAPE_RIGHT
const info = () => (orientation() === 'landscape'
  ? { orientation: now(), horizontalSizeClass: SizeClassIOS.COMPACT, verticalSizeClass: SizeClassIOS.COMPACT }
  : { orientation: now(), horizontalSizeClass: SizeClassIOS.COMPACT, verticalSizeClass: SizeClassIOS.REGULAR })
onTurn(() => { for (const listener of [...subscriptions]) listener({ orientationInfo: info(), orientationLock: lock }) })

export async function lockAsync(wanted) {
  if (!Object.values(OrientationLock).includes(wanted)) throw new TypeError(`Invalid Orientation Lock: ${wanted}`)
  lock = wanted
  // Nobody holds this phone, so it stays as it is where the app allows that.
  if (wanted !== OrientationLock.ALL && wanted !== OrientationLock.OTHER) turn(wanted === OrientationLock.DEFAULT ? undefined : isLandscape(wanted) ? 'landscape' : 'portrait')
}
export const lockPlatformAsync = async ({ screenOrientationArrayIOS: list } = {}) => {
  lock = OrientationLock.OTHER
  if (list?.length && !list.includes(now())) turn(list[0] >= Orientation.LANDSCAPE_LEFT ? 'landscape' : 'portrait')
}
// A phone that is free again goes back to how it is held, which is upright. Not at once: the next screen often says what it wants.
export async function unlockAsync() {
  lock = OrientationLock.DEFAULT
  setTimeout(() => { if (lock === OrientationLock.DEFAULT) turn() }, 50)
}
export const getOrientationAsync = async () => now()
export const getOrientationLockAsync = async () => lock
export const getPlatformOrientationLockAsync = async () => ({ screenOrientationArrayIOS: isLandscape(lock) ? [Orientation.LANDSCAPE_LEFT, Orientation.LANDSCAPE_RIGHT] : [Orientation.PORTRAIT_UP] })
export const supportsOrientationLockAsync = async one => one !== OrientationLock.PORTRAIT_DOWN && one in Object.values(OrientationLock)
export function addOrientationChangeListener(listener) {
  subscriptions.add(listener)
  return { remove: () => subscriptions.delete(listener) }
}
export const removeOrientationChangeListener = subscription => subscription.remove()
export const removeOrientationChangeListeners = () => subscriptions.clear()
export function useOrientation() {
  const [value, set] = useState(now)
  useEffect(() => onTurn(() => set(now())), [])
  return value
}
