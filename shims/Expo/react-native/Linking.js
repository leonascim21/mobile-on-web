import { opened } from '../address'
import { scheme } from '../made-for'
import { kindOf, make, pageOf, validate } from './links'

/** What the app's own addresses start with. */
export const schemes = [scheme].flat().filter(Boolean)
if (!schemes.length) schemes.push('exp')
/** The address the app was opened with: none, as when its icon is tapped, unless the page's own address names a screen. */
export const first = opened === null ? null : make(schemes[0], opened.replace(/^https?:\/\/[^/]*\//, ''))

const listeners = new Map()
const Linking = {
  addEventListener(name, listener) {
    if (!listeners.has(name)) listeners.set(name, new Set())
    const call = event => listener(event)
    listeners.get(name).add(call)
    return { remove: () => { listeners.get(name).delete(call) } }
  },
  addListener: (name, listener) => Linking.addEventListener(name, listener),
  emit: (name, event) => { for (const listener of [...listeners.get(name) ?? []]) listener(event) },
  listenerCount: name => listeners.get(name)?.size ?? 0,
  removeAllListeners: name => { listeners.get(name)?.clear() },
  removeEventListener() {},
  getInitialURL: async () => first,
  async canOpenURL(url) { validate(url); return !!kindOf(url, schemes) },
  async openURL(url) {
    validate(url)
    const kind = kindOf(url, schemes)
    if (!kind) throw new Error(`Unable to open URL: ${url}`)
    // A call or a message leaves the app on a phone. Here the app just stays.
    if (kind === 'web') window.open(pageOf(url), '_blank', 'noopener')
    if (kind === 'own') setTimeout(() => Linking.emit('url', { url }))
    return true
  },
  openSettings: async () => {},
  sendIntent: async () => { throw new Error('Unsupported') },
}
export default Linking
