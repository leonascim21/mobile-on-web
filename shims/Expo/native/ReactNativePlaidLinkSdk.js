import { native } from './base'
import { openBrowser } from './system/browser'

const exit = { error: null, metadata: { status: null, institution: null, requestId: '', linkSessionId: '', metadataJson: null } }
// Connecting a bank can't work here, so it ends as if the visitor closed the window.
async function open() { await openBrowser('https://secure.plaid.com', { isSignIn: true, what: 'Connecting a bank' }); module.emit('PlaidLink.onExit', exit) }
const nothing = async () => {}, leave = async () => { setTimeout(() => module.emit('PlaidLink.onExit', exit)) }
const module = native('ReactNativePlaidLinkSdk', {
  sdkVersion: '7.0.0', createPlaidLinkSession: nothing, createPlaidIdentityVerificationSession: nothing, createPlaidLayerSession: nothing, createPlaidHeadlessSession: nothing, openLinkSession: open, openLayerSession: open, startHeadlessSession: leave, submitLayerData: nothing, syncFinanceKit: nothing, getFinanceKitStatus: async () => 'unavailable',
})
export default module
/** The list of banks inside the app stays empty. */
export const views = { default: () => null }
