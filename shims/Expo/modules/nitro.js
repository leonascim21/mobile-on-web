// The native halves of packages made with Nitro Modules, whose own code runs as on iOS.
import { views } from '../react-native/NativeModules'

const makers = {}
/** What makes each native object, by its name. */
export const provideHybrids = more => { Object.assign(makers, more) }

const box = one => ({ unbox: () => one })
export const NitroModules = {
  name: 'NitroModules', version: '0.37.2', buildType: 'release', isDebugBuild: false, hasJsi: true,
  createHybridObject(name) {
    if (!makers[name]) throw new Error(`Cannot create an instance of HybridObject "${name}" - It has not yet been registered in the Nitro Modules HybridObjectRegistry!`)
    return makers[name]()
  },
  hasHybridObject: name => name in makers, getAllHybridObjectNames: () => Object.keys(makers),
  hasNativeState: () => false, isHybridObject: () => false, updateMemorySize: () => {}, removeNativeState() {}, strictEquals: Object.is, box,
  createNativeArrayBuffer: size => new ArrayBuffer(size), isRuntimeAlive: () => true, toString: () => '[HybridObject NitroModules]', equals: one => one === NitroModules, dispose() {},
}
export const getHybridObjectConstructor = name => function Hybrid() { return NitroModules.createHybridObject(name) }
export const isRuntimeAlive = () => true
export const callback = run => (typeof run === 'function' ? { f: run } : run)

const wrapped = new Map()
/** A native view, whose functions come in a box each. */
export function getHostComponent(name) {
  if (!wrapped.has(name)) wrapped.set(name, props => {
    const View = views[name], open = Object.fromEntries(Object.entries(props).map(([key, value]) => [key, typeof value?.f === 'function' ? value.f : value]))
    return View ? <View {...open} /> : null
  })
  return wrapped.get(name)
}
