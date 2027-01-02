// The native halves of packages that run their own code for iOS here. A stand-in provides them before its package starts.
import { useImperativeHandle, useLayoutEffect } from 'react'
import UIManager from './UIManager'
import { defaults } from '../native/system/defaults'
import { scheme } from '../phone'
import * as replaced from '../replaced'

const locale = () => navigator.language.replaceAll('-', '_')
/** Those of React Native itself that apps ask without its help, most of all for the language. */
const NativeModules = {
  UIManager,
  get SettingsManager() { const settings = { AppleLocale: locale(), AppleLanguages: [...navigator.languages], AppleInterfaceStyle: scheme() === 'dark' ? 'Dark' : undefined, ...defaults().values }; return { settings, getConstants: () => ({ settings }), setValues: values => require('./Settings').default.set(values), deleteValues: names => require('./Settings').default.set(Object.fromEntries(names.map(name => [name, null]))) } },
  get I18nManager() { const all = require('./I18nManager').default, own = { ...all, ...all.getConstants() }; return { ...own, getConstants: all.getConstants } },
  get PlatformConstants() { const { constants } = require('../platform').Platform; return { ...constants, getConstants: () => constants } },
  get StatusBarManager() { const HEIGHT = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0; return { HEIGHT, DEFAULT_BACKGROUND_COLOR: null, getConstants: () => ({ HEIGHT, DEFAULT_BACKGROUND_COLOR: null }), getHeight: done => done({ height: HEIGHT }), addListener() {}, removeListeners() {} } },
  get DevSettings() { const all = require('./inside/rest').DevSettings; return { ...all, addListener() {}, removeListeners() {} } },
  SourceCode: { scriptURL: 'file:///var/containers/Bundle/Application/App.app/main.jsbundle', getConstants: () => NativeModules.SourceCode },
}
export const views = {}
export default NativeModules

/** What the app gives itself in place of one stays. */
export const provide = modules => { for (const [name, one] of Object.entries(modules)) if (!(name in replaced.modules)) NativeModules[name] = one }
const commands = new Proxy({}, { get: (_, name) => name })
/** Components by their native names. What a native view can be told to do are methods of its ref. */
export const provideViews = components => { Object.assign(views, components) }
/** What a native view says about itself, nothing if there is none. Some ask for that before they use one, and for its own `Constants`. */
export const configOf = name => (name in views || name in replaced.views || replaced.ownModules.some(one => one.isView && one.name === name) ? { Commands: commands, Constants: views[name]?.Constants } : null)
/** What a native view can be told to do, on its element. A package can also look that up itself, without a ref. */
export const useCommands = (ref, box, commands) => {
  useLayoutEffect(() => { Object.assign(box.current, commands) })
  useImperativeHandle(ref, () => box.current)
}
/** A native module of which nobody sees a thing: whatever it is asked to do is done at once, also for who waits with a function. `known` are the answers that matter. */
export const silent = (known = {}) => new Proxy(known, {
  get: (target, name) => (name in target || typeof name === 'symbol' || name === 'then' ? target[name]
    : name === 'getConstants' ? () => target
    // Something to listen to, which never happens.
    : /^on[A-Z]/.test(name) ? target[name] = () => ({ remove() {} })
    // Nor is one called that is only to be kept for later.
    : /^set.*(?:Handler|Listener|Callback)$/.test(name) ? target[name] = async () => null
    : target[name] = async (...told) => { const done = told.find(one => typeof one === 'function'); if (done) setTimeout(() => done(null)); return null }),
  has: () => true,
})
/** A module of the app's own native code with its constants, whose functions do nothing and answer with nothing of the right kind. */
function standIn({ constants, answers }) {
  const names = Object.keys(answers)
  if (!names.length) return silent({ ...constants })
  const own = { ...constants, getConstants: () => constants, addListener() {}, removeListeners() {} }
  for (const name of names) {
    const { how, value = null } = answers[name], copy = () => (typeof value === 'object' ? structuredClone(value) : value)
    own[name] = how === 'listen' ? () => ({ remove() {} }) : (...told) => {
      const done = told.find(one => typeof one === 'function')
      if (done) setTimeout(() => done(null))
      return how === 'later' ? Promise.resolve(copy()) : copy() ?? undefined
    }
  }
  return own
}
// The app's own native code isn't in a demo. Its JavaScript finds these, so that it goes on without what they do.
// The functions of a view are on its manager, which is most often called that.
for (const one of replaced.ownModules) if (!one.isView) NativeModules[one.name] = standIn(one); else if (Object.keys(one.answers).length) NativeModules[one.name] = NativeModules[`${one.name}Manager`] = standIn(one)
// What the app gives in place of them can use React Native, so it only starts when something asks for it.
for (const [name, { get }] of Object.entries(Object.getOwnPropertyDescriptors(replaced.modules))) Object.defineProperty(NativeModules, name, { enumerable: true, configurable: true, get, set(value) { Object.defineProperty(NativeModules, name, { value, writable: true }) } })
