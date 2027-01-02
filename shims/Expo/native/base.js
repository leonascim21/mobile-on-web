// What the native modules of Expo's packages are made of here. Each file next to this one is the module of its name, and the
// package's own code for iOS runs on top of it. `views` are the native views that go with it.

/** What native modules and shared objects send events with. */
export class Emitter {
  addListener(name, listener) {
    this.listenersOf ??= new Map()
    if (!this.listenersOf.has(name)) this.listenersOf.set(name, new Set())
    const all = this.listenersOf.get(name), isFirst = !all.size
    all.add(listener)
    if (isFirst) this.startObserving?.(name)
    return { remove: () => this.removeListener(name, listener) }
  }
  removeListener(name, listener) {
    const all = this.listenersOf?.get(name)
    if (all?.delete(listener) && !all.size) this.stopObserving?.(name)
  }
  removeSubscription(subscription) { subscription.remove() }
  removeAllListeners(name) { for (const listener of [...this.listenersOf?.get(name) ?? []]) this.removeListener(name, listener) }
  listenerCount(name) { return this.listenersOf?.get(name)?.size ?? 0 }
  emit(name, ...values) {
    for (const listener of [...this.listenersOf?.get(name) ?? []]) try { listener(...values) } catch (error) { console.error(error) }
  }
}

/** An object that lives in native code, such as a player. */
export class Shared extends Emitter {
  release() {}
}

export const native = (name, members = {}) => Object.defineProperties(new Emitter(), {
  // Older packages put an emitter of their own around one without a name.
  __expo_module_name__: { value: name }, ...Object.getOwnPropertyDescriptors(members),
})

export class CodedError extends Error {
  constructor(code, message) { super(message); this.code = code }
}

const granted = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' }
/** The answer of a visitor who allows everything. */
export const allow = more => async () => ({ ...granted, ...more })

// The page's own: an app can put another in its place later, as Expo's SQLite has one.
const storage = window.localStorage
/** Something small that lasts, where the app's own storage doesn't see it. */
export const kept = {
  get(name, otherwise) {
    try { return JSON.parse(storage.getItem(`phone/${name}`)) ?? otherwise } catch { return otherwise }
  },
  set(name, value) {
    if (value === undefined) storage.removeItem(`phone/${name}`)
    else storage.setItem(`phone/${name}`, JSON.stringify(value))
  },
}

/** A name that nothing else has. A browser only makes one by itself for a page that came by `https`. */
export const newId = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, one => (one ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (one / 4)))).toString(16)).toUpperCase()

/** The same numbers for the same seed, so that a made-up thing looks the same every time. */
export function numbers(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let one = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    one = (one + Math.imul(one ^ (one >>> 7), 61 | one)) ^ one
    return ((one ^ (one >>> 14)) >>> 0) / 4294967296
  }
}
