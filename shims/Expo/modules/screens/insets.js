// The room that bars take from what is below them. The page says how much its phone's own bars take, in CSS variables. What draws
// bars itself (a stack, tabs, a sheet) is marked with `data-safe` and sets them anew for what is in it, counted from its own edges.
const sides = ['top', 'left', 'bottom', 'right']

let probe
function ofPage() {
  if (!probe) {
    probe = document.createElement('div')
    probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;${sides.map(side => `padding-${side}:var(--safe-${side},env(safe-area-inset-${side},0px))`).join(';')}`
  }
  if (!probe.isConnected) document.body.append(probe)
  const style = getComputedStyle(probe)
  return Object.fromEntries(sides.map(side => [side, Number.parseFloat(style.getPropertyValue(`padding-${side}`)) || 0]))
}

/** Where an element is in one around it, without what moves it: a screen that slides in has the room it will have in the end. */
export function placeIn(element, container) {
  let x = 0, y = 0
  for (let one = element; one && one !== container; one = one.offsetParent) { x += one.offsetLeft; y += one.offsetTop }
  return { x, y }
}

export const windowFrame = () => ({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight })

/** What bars cover of an element. */
export function insetsOf(element) {
  if (!element) return ofPage()
  const around = element.closest('[data-safe]'), style = around && getComputedStyle(around), page = ofPage()
  const room = Object.fromEntries(sides.map(side => {
    const own = style?.getPropertyValue(`--safe-${side}`).trim()
    return [side, own ? Number.parseFloat(own) || 0 : page[side]]
  }))
  if (around === element) return room
  const { x, y } = placeIn(element, around), { offsetWidth: width, offsetHeight: height } = element
  const whole = around ? { width: around.offsetWidth, height: around.offsetHeight } : windowFrame()
  // What is longer than the screen has no more covered than what ends with it.
  const left = (side, by) => Math.max(0, Math.min(room[side], room[side] - by))
  return { top: left('top', y), left: left('left', x), bottom: left('bottom', whole.height - y - height), right: left('right', whole.width - x - width) }
}

const listeners = new Set()
// Scroll views, which know nothing of this file, hear of it from the window.
const tell = () => { for (const listener of [...listeners]) listener(); window.dispatchEvent(new Event('safearea')) }
window.addEventListener('resize', tell)
export const onInsets = listener => { listeners.add(listener); return () => listeners.delete(listener) }

/** Says how much is covered of what an element holds. */
export function setSafe(element, insets) {
  let changed = !('safe' in element.dataset)
  element.dataset.safe = ''
  for (const side of sides) {
    const value = insets[side] === undefined ? '' : `${insets[side]}px`
    if (element.style.getPropertyValue(`--safe-${side}`) === value) continue
    if (value) element.style.setProperty(`--safe-${side}`, value)
    else element.style.removeProperty(`--safe-${side}`)
    changed = true
  }
  if (changed) tell()
}
export function unsetSafe(element) {
  if (!('safe' in element.dataset)) return
  setSafe(element, {})
  delete element.dataset.safe
  tell()
}
