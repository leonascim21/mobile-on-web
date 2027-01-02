import { scheme } from '../phone'

// An app is light unless its settings say otherwise, whatever the visitor's browser prefers.
let chosen
const listeners = new Set(), now = () => chosen ?? scheme()
const tell = () => { for (const listener of [...listeners]) listener({ colorScheme: now() }) }
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tell)
export const onScheme = listener => { listeners.add(listener); return () => listeners.delete(listener) }

export default {
  getColorScheme: now,
  setColorScheme(next) {
    const before = now()
    chosen = next === 'light' || next === 'dark' ? next : undefined
    document.documentElement.style.colorScheme = chosen ?? ''
    if (now() !== before) tell()
  },
  addChangeListener: listener => ({ remove: onScheme(state => listener(state)) }),
}
