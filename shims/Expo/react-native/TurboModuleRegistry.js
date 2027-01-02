import NativeModules from './NativeModules'

export const get = name => NativeModules[name] ?? null
export function getEnforcing(name) {
  if (!NativeModules[name]) throw new Error(`TurboModuleRegistry.getEnforcing(...): '${name}' could not be found. It has no version for a browser.`)
  return NativeModules[name]
}
export default { get, getEnforcing }
