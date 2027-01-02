// The phone around the app: what the page (index.html) draws and turns. It reads these from the page's `#app`.
const app = () => document.querySelector('#app')

export const scheme = () => {
  const wanted = app()?.dataset.scheme
  return wanted === 'light' || wanted === 'dark' ? wanted : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** The colour of the clock: `light` is white. Nothing goes by the app's light or dark look. */
export function setStatusBar({ style, hidden }) {
  const white = style === 'light' ? true : style === 'dark' ? false : scheme() === 'dark'
  app().dataset.statusBar = hidden ? 'hidden' : white ? 'dark' : 'light'
}

const first = app()?.dataset.orientation === 'landscape'
let locked = first ? 'landscape' : 'portrait'
const listeners = new Set()
export const orientation = () => locked
export const onTurn = listener => { listeners.add(listener); return () => listeners.delete(listener) }
export function turn(to = first ? 'landscape' : 'portrait') {
  if (to === locked) return
  locked = to
  app().dataset.orientation = to
  for (const listener of listeners) listener(to)
}
