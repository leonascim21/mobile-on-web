import { version } from 'real:react-native/package.json'

const [number, prerelease = null] = version.split('-'), [major, minor, patch] = number.split('.').map(Number)
// What `Platform` of React Native says on an iPhone 17 Pro.
export const Platform = {
  OS: 'ios',
  Version: '26.0',
  isPad: false, isTV: false, isVision: false, isMacCatalyst: false, isTesting: false, isDisableAnimations: false,
  constants: { osVersion: '26.0', interfaceIdiom: 'phone', isTesting: false, systemName: 'iOS', forceTouchAvailable: false, reactNativeVersion: { major, minor, patch, prerelease } },
  select: choices => ('ios' in choices ? choices.ios : 'native' in choices ? choices.native : choices.default),
  // Of `expo-modules-core`.
  canOpenURL: true, isDOMAvailable: false, canUseEventListeners: false, canUseViewport: false, isAsyncDebugging: false,
}
export default Platform
