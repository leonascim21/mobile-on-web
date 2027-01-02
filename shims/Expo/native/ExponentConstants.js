import { config } from '../about'
import { native } from './base'

const sessionId = crypto.randomUUID?.() ?? `${Date.now()}`
const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
/** The clock's row, which is a little lower than the room that iOS keeps free for it. None where no phone is drawn. */
function statusBarHeight() {
  const room = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))
  return room > 20 ? room - 8 : room || 0
}
export default native('ExponentConstants', {
  appOwnership: null, executionEnvironment: 'bare', sessionId, isHeadless: false, isDevice: true, debugMode: false, deviceName: 'iPhone', deviceYearClass: 2025, expoVersion: null, expoRuntimeVersion: null,
  platform: { ios: { buildNumber: config.ios.buildNumber ?? '1', platform: 'iPhone18,1', model: 'iPhone 17 Pro', userInterfaceIdiom: 'handset', systemVersion: '26.0' } },
  systemFonts: ['Academy Engraved LET', 'American Typewriter', 'Arial', 'Avenir', 'Avenir Next', 'Baskerville', 'Chalkboard SE', 'Chalkduster', 'Cochin', 'Copperplate', 'Courier New', 'Didot', 'Futura', 'Georgia', 'Gill Sans', 'Helvetica', 'Helvetica Neue', 'Hoefler Text', 'Marker Felt', 'Menlo', 'Noteworthy', 'Optima', 'Palatino', 'Snell Roundhand', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Zapfino'],
  get statusBarHeight() { return statusBarHeight() },
  manifest: config,
  getWebViewUserAgentAsync: async () => agent,
})
