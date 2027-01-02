import { asPurchase, find, openIap } from '../modules/iap'
import { owned } from '../modules/store'
import { native } from './base'

const module = native('ExpoIap', {})
const store = openIap({ bought: purchase => module.emit('purchase-updated', purchase), failed: error => module.emit('purchase-error', error) })
export default Object.assign(module, {
  ...store, ERROR_CODES: {}, USING_ONSIDE_SDK: false, HAS_EXPLICIT_STORE_PROVIDER: false,
  // The type came first for a while.
  fetchProducts: (wanted, ids) => (Array.isArray(wanted) ? find(wanted) : typeof wanted === 'string' ? find(ids, wanted) : find(wanted.skus, wanted.type)),
  requestPurchase: ({ sku, request, apple, ios }) => store.buy(sku ?? (apple ?? ios ?? request?.apple ?? request?.ios).sku),
  getAvailableItems: async () => owned().map(asPurchase), isTransactionVerifiedIOS: id => owned().some(one => one.product.id === id), setPurchaseUpdatedListenerOptions: async () => {},
  ...Object.fromEntries(['clearTransactionIOS', 'requestPurchaseOnPromotedProductIOS', 'presentCodeRedemptionSheetIOS', 'consumePurchaseAndroid', 'acknowledgePurchaseAndroid'].map(name => [name, async () => null])),
  validateReceiptIOS: id => store.verifyPurchase({ sku: id }), claimFirstPurchaseNotice: async () => false,
})
