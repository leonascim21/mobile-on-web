// The native halves of packages that keep small values: in the user defaults, or encrypted in the keychain. Both last until the
// visitor clears the browser's storage, and AsyncStorage doesn't see them.
import { app } from './app'
import { CodedError, kept } from '../native/base'
import { defaults, textOf } from '../native/system/defaults'
import { recognise } from '../native/system/face'
import { provideHybrids } from './nitro'
import { provide } from '../react-native/NativeModules'

/** A part of the keychain: its entries by their names. */
const chain = name => {
  const place = `keychain-of/${name}`
  return { get all() { return kept.get(place, {}) }, put: all => kept.set(place, Object.keys(all).length ? all : undefined) }
}
function change(name, work) { const one = chain(name), { all } = one, answer = work(all); one.put(all); return answer }

let suite
provide({
  RNEncryptedStorage: {
    setItem: async (key, value) => change('encrypted', all => { all[key] = String(value); return value }),
    getItem: async key => chain('encrypted').all[key] ?? null,
    removeItem: async key => change('encrypted', all => {
      if (!(key in all)) throw new CodedError('-25300', 'RNEncryptedStorageError: An error occured while removing value')
      delete all[key]
      return key
    }),
    clear: async () => { chain('encrypted').put({}); return null },
  },

  RNDefaultPreference: {
    setName: async name => { suite = name; return null }, getName: async () => suite ?? null,
    get: async key => textOf(defaults(suite).get(key)), set: async (key, value) => { defaults(suite).set({ [key]: value }); return null }, clear: async key => { defaults(suite).set({ [key]: null }); return null },
    getMultiple: async keys => keys.map(key => textOf(defaults(suite).get(key))), setMultiple: async values => { defaults(suite).set(values); return null }, clearMultiple: async keys => { defaults(suite).set(Object.fromEntries(keys.map(key => [key, null]))); return null },
    getAll: async () => Object.fromEntries(Object.entries(defaults(suite).values).map(([key, value]) => [key, textOf(value)])),
    clearAll: async () => { const all = defaults(suite); all.set(Object.fromEntries(Object.keys(all.values).map(key => [key, null]))); return null },
  },

  UserDefaults: {
    setObject(key, value, name, done) { defaults(name).set({ [key]: value }); setTimeout(() => done(null, 'Save success')) },
    getObject(key, name, done) { const value = textOf(defaults(name).get(key)); setTimeout(() => (value === null ? done(true) : done(null, value))) },
    removeObject(key, name, done) { defaults(name).set({ [key]: null }); setTimeout(() => done(null, 'Remove success')) },
    empty(name, done) { const all = defaults(name); all.set(Object.fromEntries(Object.keys(all.values).map(key => [key, null]))); setTimeout(() => done(null, 'Empty success')) },
  },

  RNReactNativeSharedGroupPreferences: {
    // 1 is its number for a key that isn't there.
    getItem(key, group, options, done) { const value = defaults(group).get(key); setTimeout(() => (value === undefined ? done(1) : done(null, value))) },
    setItem(key, value, group, options, done) { defaults(group).set({ [key]: value }); setTimeout(() => done(null)) },
    isAppInstalledAndroid: (name, done) => setTimeout(() => done(false)),
  },

  // react-native-sensitive-info until version 5.
  RNSensitiveInfo: {
    setItem: async (key, value, { keychainService = 'app' } = {}) => change(keychainService, all => { all[key] = { value }; return value }),
    async getItem(key, { keychainService = 'app', touchID } = {}) { if (touchID) await recognise(); return chain(keychainService).all[key]?.value ?? null },
    getAllItems: async ({ keychainService } = {}) => [(keychainService ? [keychainService] : services()).flatMap(service => Object.entries(chain(service).all).map(([key, { value }]) => ({ service, key, value })))],
    deleteItem: async (key, { keychainService = 'app' } = {}) => change(keychainService, all => { delete all[key]; return null }),
    isSensorAvailable: async () => 'Face ID', hasEnrolledFingerprints: async () => true,
  },
})
const services = () => Object.keys(window.localStorage).filter(key => key.startsWith('phone/keychain-of/')).map(key => key.slice('phone/keychain-of/'.length)).filter(name => name !== 'encrypted')

// The same package since version 6.
const levels = { secureEnclaveBiometry: 'secureEnclave', biometryCurrentSet: 'biometry', biometryAny: 'biometry', devicePasscode: 'deviceCredential', none: 'software' }
const serviceOf = request => request?.service ?? app.id
const version = service => kept.get(`keychain-version/${service}`, 1)
const itemOf = (service, key, { value, ...metadata }, withValue) => ({ key, service, ...withValue ? { value } : {}, metadata })
const needsFace = request => /biometry/i.test(request.metadata?.accessControl)
provideHybrids({
  SensitiveInfo: () => ({
    setItem: async ({ key, value, accessControl = 'secureEnclaveBiometry', ...request }) => change(serviceOf(request), all => {
      const metadata = { securityLevel: levels[accessControl], backend: 'keychain', accessControl, timestamp: Date.now(), keyVersion: version(serviceOf(request)) }
      all[key] = { value, ...metadata }
      return { metadata }
    }),
    async getItem({ key, includeValue = true, ...request }) {
      const service = serviceOf(request), one = chain(service).all[key]
      if (!one) return null
      const item = itemOf(service, key, one, includeValue)
      if (includeValue && needsFace(item)) await recognise()
      return item
    },
    deleteItem: async ({ key, ...request }) => change(serviceOf(request), all => { const had = key in all; delete all[key]; return had }),
    hasItem: async ({ key, ...request }) => key in chain(serviceOf(request)).all,
    async getAllItems({ includeValues = false, ...request } = {}) {
      const service = serviceOf(request), items = Object.entries(chain(service).all).map(([key, one]) => itemOf(service, key, one, includeValues))
      if (includeValues && items.some(needsFace)) await recognise()
      return items
    },
    clearService: async request => { chain(serviceOf(request)).put({}) },
    getSupportedSecurityLevels: async () => ({ secureEnclave: true, strongBox: false, biometry: true, biometryStatus: 'available', deviceCredential: true }),
    async rotateKeys({ reEncryptEagerly, ...request } = {}) {
      const service = serviceOf(request), previousVersion = version(service), newVersion = previousVersion + 1
      kept.set(`keychain-version/${service}`, newVersion)
      if (reEncryptEagerly) change(service, all => { for (const one of Object.values(all)) one.keyVersion = newVersion })
      return { previousVersion, newVersion, reEncryptedCount: reEncryptEagerly ? Object.keys(chain(service).all).length : 0 }
    },
    getKeyVersion: async request => version(serviceOf(request)),
  }),
})
