// What covers the app until it is ready: here the page does, so there is nothing more to hide.
import { version } from 'react-native-bootsplash/package.json'
import { scheme } from '../phone'
import { provide, silent } from '../react-native/NativeModules'

let isVisible = true
const about = { darkModeEnabled: scheme() === 'dark', logoSizeRatio: 1, navigationBarHeight: 0, statusBarHeight: 54 }, isSync = parseInt(version) > 6
provide({
  RNBootSplash: silent({
    ...about, getConstants: () => about, async hide() { isVisible = false; return true }, isVisible: () => (isSync ? isVisible : Promise.resolve(isVisible)), getVisibilityStatus: async () => (isVisible ? 'visible' : 'hidden'),
  }),
})
