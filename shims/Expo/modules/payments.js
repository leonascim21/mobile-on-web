// Paying with other services. Nobody can pay in a demo, so it ends as if the visitor closed the window.
import { DeviceEventEmitter } from 'react-native'
import { openBrowser } from '../native/system/browser'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, body) => DeviceEventEmitter.emit(name, body), leave = (host, what = 'Paying') => openBrowser(`https://${host}`, { isSignIn: true, what })
const functions = told => told.filter(one => typeof one === 'function')

provide({
  RazorpayEventEmitter: silent(),
  RNRazorpayCheckout: silent({
    async open() {
      await leave('api.razorpay.com')
      const error = { code: 'BAD_REQUEST_ERROR', description: 'Payment processing cancelled by user', source: 'customer', step: 'payment_authentication', reason: 'payment_cancelled' }
      emit('Razorpay::PAYMENT_ERROR', { code: 2, description: JSON.stringify({ error }), details: { error } })
    },
  }),
})

// Square tells a function: the last one is for who cancels.
let square
const cancel = async (...told) => { await leave('connect.squareup.com'); functions(told).at(-1)?.() }
provide({
  SQIPCore: silent({ setSquareApplicationId(id) { square = id }, getSquareApplicationId: () => square ?? '' }),
  SQIPCardEntry: silent({ startCardEntryFlow: cancel, startGiftCardEntryFlow: cancel, startCardEntryFlowWithBuyerVerification: cancel, startBuyerVerificationFlow: cancel }),
  SQIPBuyer: silent({ async startBuyerVerificationFlow(...told) { functions(told).at(-1)?.({ code: 'CANCELED', message: 'Buyer verification was canceled.', debugCode: 'buyer_verification_canceled', debugMessage: '' }) } }),
  SQIPApplePay: silent({ canUseApplePay: async () => false, requestApplePayNonce: async (...told) => { functions(told).at(-1)?.() } }), SQIPGooglePay: silent({ canUseGooglePay: async () => false }),
})

// Plaid up to version 12. Later ones are modules of Expo's kind, which `native` has.
const metadata = { status: null, institution: null, requestId: '', linkSessionId: '', metadataJson: null }
provide({ RNLinksdk: silent({ async open(isFull, onSuccess, onExit) { await leave('secure.plaid.com', 'Connecting a bank'); onExit(null, { metadata }) } }) })
