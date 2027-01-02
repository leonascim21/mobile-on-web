// The native halves of packages that run their own code for iOS here. A stand-in provides them before its package starts.
import { UIManager } from 'react-native-web'

const NativeModules = { UIManager }
export const views = {}
export default NativeModules

export const provide = modules => { Object.assign(NativeModules, modules) }
/** Components by their native names. What a native view can be told to do are methods of its ref. */
export const provideViews = components => {
  Object.assign(views, components)
  // Some ask whether a view is there before they use it.
  Object.assign(require('./UIManager').default, { getViewManagerConfig: name => (views[name] ? { Commands: {} } : null), hasViewManagerConfig: name => name in views })
}
/** A native module of which nobody sees a thing: whatever it is asked to do is done at once, also for who waits with a function. `known` are the answers that matter. */
export const silent = (known = {}) => new Proxy(known, {
  get: (target, name) => (name in target || typeof name === 'symbol' || name === 'then' ? target[name]
    : name === 'getConstants' ? () => target
    // Something to listen to, which never happens.
    : /^on[A-Z]/.test(name) ? target[name] = () => ({ remove() {} })
    : target[name] = async (...told) => { const done = told.find(one => typeof one === 'function'); if (done) setTimeout(() => done(null)); return null }),
  has: () => true,
})
