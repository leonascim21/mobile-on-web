// Passwords in the browser's storage, where AsyncStorage doesn't look. Face ID always recognises the visitor.
import { app } from './app'
import { provide } from '../react-native/NativeModules'

const place = (kind, name) => `phone/keychain/${kind}/${name}`
const names = kind => Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index)).filter(key => key.startsWith(place(kind, ''))).map(key => key.slice(place(kind, '').length))
const serviceOf = options => (typeof options === 'string' ? options : options?.service) ?? app.id
const serverOf = options => (typeof options === 'string' ? options : options?.server)
const save = (kind, name, username, password) => { window.localStorage.setItem(place(kind, name), JSON.stringify({ username, password })); return { service: name, storage: 'keychain' } }
const read = (kind, name) => { const text = window.localStorage.getItem(place(kind, name)); return text === null ? false : { [kind === 'server' ? 'server' : 'service']: name, ...JSON.parse(text), storage: 'keychain' } }
const remove = (kind, name) => { window.localStorage.removeItem(place(kind, name)); return true }

provide({
  RNKeychainManager: {
    setGenericPasswordForOptions: async (options, username, password) => save('service', serviceOf(options), username, password),
    getGenericPasswordForOptions: async options => read('service', serviceOf(options)),
    hasGenericPasswordForOptions: async options => !!read('service', serviceOf(options)),
    resetGenericPasswordForOptions: async options => remove('service', serviceOf(options)),
    getAllGenericPasswordServices: async () => names('service'),
    setInternetCredentialsForServer: async (server, username, password) => save('server', server, username, password),
    getInternetCredentialsForServer: async server => read('server', server),
    hasInternetCredentialsForServer: async server => !!read('server', server),
    hasInternetCredentialsForOptions: async options => !!read('server', serverOf(options)),
    resetInternetCredentialsForServer: async server => remove('server', server),
    resetInternetCredentialsForOptions: async options => remove('server', serverOf(options)),
    getAllInternetPasswordServers: async () => names('server'), getAllInternetCredentialServers: async () => names('server'),
    getSupportedBiometryType: async () => 'FaceID', canCheckAuthentication: async () => true, isPasscodeAuthAvailable: async () => true, getSecurityLevel: async () => null,
    requestSharedWebCredentials: async () => false, setSharedWebCredentialsForServer: async () => undefined,
  },
})
