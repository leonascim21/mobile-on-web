// Packages that run trained models on a phone's own chips. A demo has no such thing, so they say so, in the way in which they say that a model didn't load.
import { provide } from '../react-native/NativeModules'
import { provideHybrids } from './nitro'

const why = 'Trained models don’t run in a demo.'
const fail = () => { throw new Error(why) }
const no = async () => fail()
provideHybrids({ AssetLoader: () => ({ loadAsset: no }), TfliteModule: () => ({ createModel: fail }) })
// Before version 3 it was a function that its native half left behind.
provide({ Tflite: { install() { globalThis.__loadTensorflowModel = no; return true } } })

/** Everything that the native half of executorch has, each of which fails. */
const parts = ['cv', 'llm', 'math', 'nlp', 'speech']
const nothing = names => new Proxy(fail, { get: (target, name) => (typeof name === 'symbol' || name === 'then' ? undefined : names.includes(name) ? nothing([]) : name === 'getRegisteredBackends' ? () => [] : name === 'isEmulator' ? () => false : fail) })
globalThis.__rnexecutorch_jsi__ = nothing(parts)
provide({ RnExecutorch: { install: () => true }, ETInstaller: { install: () => true } })
