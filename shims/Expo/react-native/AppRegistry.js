import { AppRegistry } from 'react-native-web'

// Work without a screen, which a demo never does.
for (const name of ['registerHeadlessTask', 'registerCancellableHeadlessTask', 'startHeadlessTask', 'cancelHeadlessTask', 'setWrapperComponentProvider', 'registerSection']) AppRegistry[name] ??= () => {}

const { runApplication } = AppRegistry
let hasRun = false
AppRegistry.runApplication = (...args) => { hasRun = true; return runApplication(...args) }

/** What an app registers without running it: on a phone that is up to the native half. */
export function runRegistered() {
  const names = AppRegistry.getAppKeys()
  if (!hasRun && names.length) AppRegistry.runApplication(names.includes('main') ? 'main' : names[0], { rootTag: document.getElementById('root') })
}
export default AppRegistry
