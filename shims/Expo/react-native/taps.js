import { isField } from './Keyboard'

/** What each list around this says a tap does while there is a keyboard: `never`, `handled` or `always`. */
export function tapsAround(target) {
  const all = []
  for (let one = target; one?.style; one = one.parentElement) {
    const { taps = 'never' } = one.dataset
    if (/auto|scroll/.test(getComputedStyle(one).overflow)) all.push(taps === 'true' ? 'always' : taps === 'false' ? 'never' : taps)
  }
  return all
}

let isLast = false
/** Whether this tap only puts the keyboard away. Somebody with a real keyboard sees none, and nothing keeps the tap from what is there. */
export const isForKeyboard = () => isLast
window.addEventListener('pointerdown', ({ pointerType, target }) => {
  isLast = pointerType === 'touch' && isField(document.activeElement) && !isField(target) && !target.closest('[role=switch]') && tapsAround(target).includes('never')
}, true)
window.addEventListener('click', event => {
  if (!isLast) return
  isLast = false
  document.activeElement.blur()
  event.preventDefault()
  event.stopImmediatePropagation()
}, true)
