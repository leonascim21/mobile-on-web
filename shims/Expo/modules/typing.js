// The keyboard of a phone with a real one connected, like the visitor's: it comes and goes with the field, and covers nothing.
const fields = 'textarea, [contenteditable=true], input:not([type=button], [type=checkbox], [type=color], [type=file], [type=radio], [type=range], [type=submit])'
const isField = node => !!node?.matches?.(fields) && !node.closest('.ios-layer')
const listeners = new Set()
let field = null

function look() {
  const next = isField(document.activeElement) ? document.activeElement : null
  if (next === field) return
  const before = field
  field = next
  for (const listener of [...listeners]) listener(next, before)
}
document.addEventListener('focusin', look)
document.addEventListener('focusout', () => setTimeout(look))

/** The field that someone types in, or null. */
export const typedIn = () => field
/** Calls with the field that someone types in from now on, or null, and the one before. */
export const onTyping = listener => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const fieldsNow = () => [...document.querySelectorAll(fields)].filter(one => !one.disabled && !one.readOnly && one.offsetParent)
/** Goes to another field, as the arrows over a keyboard do. */
export function goTo(direction) {
  const all = fieldsNow(), at = all.indexOf(field)
  all[direction === 'next' ? at + 1 : direction === 'prev' ? at - 1 : at]?.focus()
}
