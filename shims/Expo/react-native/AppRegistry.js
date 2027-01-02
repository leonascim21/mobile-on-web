import { AppRegistry } from 'react-native-web'

// Work without a screen, which a demo never does.
for (const name of ['registerHeadlessTask', 'registerCancellableHeadlessTask', 'startHeadlessTask', 'cancelHeadlessTask', 'setWrapperComponentProvider', 'registerSection']) AppRegistry[name] ??= () => {}

const { registerComponent, registerRunnable, runApplication } = AppRegistry, runnables = {}, components = {}
for (const [name, register] of [['registerComponent', registerComponent], ['registerRunnable', registerRunnable]]) AppRegistry[name] = (key, one) => { runnables[key] = all => AppRegistry.runApplication(key, all); if (name === 'registerComponent') components[key] = one; return register(key, one) }
Object.assign(AppRegistry, { getRunnable: key => runnables[key], getRegistry: () => ({ sections: [], runnables: { ...runnables } }), getSectionKeys: () => [], getSections: () => ({}), setRootViewStyleProvider() {}, setSurfaceProps: (key, all) => AppRegistry.runApplication(key, all) })
/** A component that an app registered, for a native half that shows several of them. */
export const componentOf = name => components[name]?.()

let hasRun = false, launch
/** For a native half that starts the app itself. `start` returns whether the app waits for it. */
export const launchWith = start => { launch = start }
/** On a phone the place for it is a number, which the app gets as well. */
AppRegistry.runApplication = (key, { rootTag, initialProps, ...more } = {}) => {
  hasRun = true
  return runApplication(key, { ...more, initialProps: { ...initialProps, rootTag: typeof rootTag === 'number' ? rootTag : 1 }, rootTag: rootTag instanceof Element ? rootTag : document.getElementById('root') })
}

/** What an app registers without running it: on a phone that is up to the native half, which also gives it its first properties. */
export function runRegistered(wanted = 'main', initialProps = {}) {
  if (!hasRun && launch?.()) return
  const names = AppRegistry.getAppKeys()
  if (!hasRun && names.length) AppRegistry.runApplication(names.includes(wanted) ? wanted : names[0], { rootTag: document.getElementById('root'), initialProps })
}
export default AppRegistry
