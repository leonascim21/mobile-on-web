import { CodedError, native } from './base'
import { closeBrowser, openBrowser } from './system/browser'

let isOpen = false
const isAddress = url => { try { return /^https?:$/.test(new URL(url).protocol) } catch { return false } }
/** One at a time, as on a phone. */
async function open(url, options, isSignIn) {
  if (!isAddress(url)) throw new CodedError('ERR_WEB_BROWSER_INVALID_URL', `The provided URL is not valid: ${url}`)
  if (isOpen) throw new CodedError('ERR_WEB_BROWSER_ALREADY_OPEN', 'Another web browser is already open')
  isOpen = true
  try { return { type: await openBrowser(url, { ...options, isSignIn }) } } finally { isOpen = false }
}
const service = async () => ({})
export default native('ExpoWebBrowser', {
  openBrowserAsync: (url, options) => open(url, options),
  dismissBrowser: async () => { closeBrowser(); return { type: 'dismiss' } },
  // Nobody can sign in with another service here, so it ends as if the visitor closed the window.
  openAuthSessionAsync: (url, _, options) => open(url, options, true),
  dismissAuthSession: () => closeBrowser(),
  warmUpAsync: service, coolDownAsync: service, mayInitWithUrlAsync: service, getCustomTabsSupportingBrowsersAsync: async () => ({ browserPackages: [], servicePackages: [] }),
})
