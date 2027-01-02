// Safari over the app. Signing in with another service can't work here, so it ends as if the visitor closed the window.
import { DeviceEventEmitter } from 'react-native'
import { closeBrowser, openBrowser } from '../native/system/browser'
import { provide, silent } from '../react-native/NativeModules'

const failed = (code, message) => Object.assign(new Error(message), { code }), color = number => (typeof number === 'number' ? `#${(number & 0xffffff).toString(16).padStart(6, '0')}` : number ?? undefined)
let isOpen = false
async function open(url, options) {
  if (isOpen) throw failed('RNInAppBrowser', 'Another InAppBrowser is already being presented.')
  isOpen = true
  try { return { type: await openBrowser(url, options) } } finally { isOpen = false }
}
provide({
  RNInAppBrowser: silent({
    isAvailable: async () => true, open: ({ url, dismissButtonStyle, preferredControlTintColor }) => open(url, { dismissButtonStyle, controlsColor: color(preferredControlTintColor) }), openAuth: url => open(url, { isSignIn: true }), close: () => closeBrowser(), closeAuth: () => closeBrowser(),
  }),
  SafariViewManager: silent({
    async isAvailable() { return true }, dismiss: () => closeBrowser(),
    async show({ url, tintColor } = {}) {
      if (!url) throw failed('E_SAFARI_VIEW_NO_URL', 'You must specify a url.')
      const closed = openBrowser(url, { controlsColor: color(tintColor) })
      setTimeout(() => DeviceEventEmitter.emit('SafariViewOnShow'))
      closed.then(() => DeviceEventEmitter.emit('SafariViewOnDismiss'))
      return true
    },
  }),
})
