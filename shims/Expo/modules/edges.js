// What a style sheet asks about the phone: the room at its edges, which the page knows, and how it is held.
import { onTurn, orientation, scheme } from '../phone'

const sides = ['top', 'right', 'bottom', 'left']
let probe
/** In points. Nothing where no phone is drawn. */
export function insets() {
  if (!probe) {
    probe = document.body.appendChild(document.createElement('div'))
    probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;${sides.map(side => `padding-${side}:var(--safe-${side},env(safe-area-inset-${side},0px))`).join(';')}`
  }
  const style = getComputedStyle(probe)
  return Object.fromEntries(sides.map(side => [side, Number.parseFloat(style.getPropertyValue(`padding-${side}`)) || 0]))
}
export { orientation, scheme }
/** When the phone turns, or the room around it changes, or the look of the computer. */
export function onChange(listener) {
  addEventListener('resize', listener)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', listener)
  onTurn(listener)
}
