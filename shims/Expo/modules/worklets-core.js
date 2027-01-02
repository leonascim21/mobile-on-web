// react-native-worklets-core runs functions on threads of their own. Here there is one thread for all of them.
import { provide } from '../react-native/NativeModules'

const later = run => async (...args) => run(...args)
const context = name => ({ name, addDecorator(name, object) { globalThis[name] = object }, createRunAsync: later, runAsync: async run => run() })

function createSharedValue(value) {
  const listeners = new Set(), tell = () => { for (const one of [...listeners]) one() }
  // Changing what is in it also counts.
  const watched = value => (value && typeof value === 'object' && /^(?:Object|Array)$/.test(value.constructor?.name) ? new Proxy(value, { get: (target, name) => watched(target[name]), set(target, name, next) { target[name] = next; tell(); return true } }) : value)
  return { get value() { return watched(value) }, set value(next) { value = next; tell() }, addListener(listener) { listeners.add(listener); return () => listeners.delete(listener) } }
}

const defaultContext = context('default')
provide({
  Worklets: {
    install() {
      globalThis.Worklets ??= {
        defaultContext, currentContext: undefined, createContext: context, createSharedValue,
        createRunOnJS: later, runOnJS: async run => run(), createRunInJsFn: later, createRunInContextFn: later, getCurrentThreadId: () => 1,
        __jsi_is_array: Array.isArray, __jsi_is_object: one => typeof one === 'object' && one !== null,
      }
      return true
    },
  },
})
