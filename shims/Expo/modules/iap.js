// The App Store for packages that speak to it themselves: react-native-iap in all its versions, and expo-iap.
import { DeviceEventEmitter } from 'react-native'
import { provide, silent } from '../react-native/NativeModules'
import { app } from './app'
import { provideHybrids } from './nitro'
import { buy, manage, owned, product, purchases } from './store'

const units = { W: 'week', M: 'month', Y: 'year' }, country = 'USA', receipt = 'ZGVtbw=='
const timeOf = period => ({ unit: units[period?.at(-1)], value: Number(period?.slice(1, -1)) })
const json = one => JSON.stringify({ id: one.id, productId: one.productId, transactionId: one.id, demo: true })
const wantsSubs = type => (/^subs/.test(type) ? true : /^in-?app/.test(type) ? false : undefined)

export const asProduct = one => {
  const isSubscription = one.kind === 'subscription', { unit, value } = timeOf(one.period)
  return {
    id: one.id, title: one.title, displayName: one.title, displayNameIOS: one.title, description: one.description, type: isSubscription ? 'subs' : 'in-app', platform: 'ios', price: one.price, displayPrice: one.priceString, currency: one.currency, debugDescription: null,
    typeIOS: isSubscription ? 'auto-renewable-subscription' : one.kind === 'consumable' ? 'consumable' : 'non-consumable', isFamilyShareableIOS: false, jsonRepresentationIOS: '{}', introductoryPricePaymentModeIOS: 'empty',
    ...isSubscription && { subscriptionGroupIdIOS: '21000001', subscriptionPeriodNumberIOS: String(value), subscriptionPeriodUnitIOS: unit, subscriptionInfoIOS: { subscriptionGroupId: '21000001', subscriptionPeriod: { unit, value }, introductoryOffer: null, promotionalOffers: [] } },
  }
}
export const asPurchase = one => one && {
  id: one.id, transactionId: one.id, productId: one.product.id, ids: [one.product.id], transactionDate: one.at, purchaseToken: `demo.${one.id}`, store: 'apple', storeId: 'apple', platform: 'ios', quantity: 1, quantityIOS: 1, purchaseState: 'purchased', isAutoRenewing: !!one.ends && !one.cancelled,
  originalTransactionDateIOS: one.first, originalTransactionIdentifierIOS: one.id, appBundleIdIOS: app.id, countryCodeIOS: 'US', storefrontCountryCodeIOS: country, currencyCodeIOS: 'USD', currencySymbolIOS: '$', environmentIOS: 'Sandbox', expirationDateIOS: one.ends, isUpgradedIOS: false,
  ownershipTypeIOS: 'purchased', reasonIOS: 'purchase', transactionReasonIOS: 'PURCHASE', subscriptionGroupIdIOS: one.ends ? '21000001' : null, renewalInfoIOS: one.ends ? { willAutoRenew: !one.cancelled, autoRenewPreference: one.product.id, renewalDate: one.ends } : null,
}
const last = id => [...purchases()].reverse().find(one => one.product.id === id) ?? null
const active = ids => owned().filter(one => one.ends && (!ids?.length || ids.includes(one.product.id)))
const cancelled = id => Object.assign(new Error('User cancelled the purchase flow'), { code: 'user-cancelled', responseCode: 2, productId: id })

/** What both newer packages ask the App Store, in the words of OpenIAP. `tell` gets what was bought and what went wrong. */
export const openIap = tell => silent({
  initConnection: async () => true, endConnection: async () => true, canMakePaymentsIOS: async () => true,
  async buy(id) {
    const purchase = asPurchase(await buy(product(id)))
    if (purchase) tell.bought(purchase)
    else { tell.failed({ code: 'user-cancelled', message: 'User cancelled the purchase flow', responseCode: 2, productId: id }); throw cancelled(id) }
    return purchase
  },
  getActiveSubscriptions: async ids => active(ids).map(one => ({ productId: one.product.id, isActive: true, transactionId: one.id, transactionDate: one.at, purchaseToken: `demo.${one.id}`, expirationDateIOS: one.ends, environmentIOS: 'Sandbox', daysUntilExpirationIOS: Math.ceil((one.ends - Date.now()) / 864e5), renewalInfoIOS: asPurchase(one).renewalInfoIOS })),
  hasActiveSubscriptions: async ids => active(ids).length > 0,
  finishTransaction: async () => true, claimFirstPurchaseNotice: () => false, getAppTransactionIOS: async () => null, getPromotedProductIOS: async () => null,
  verifyAppOwnership: async () => JSON.stringify({ isOwned: true }), openRedeemOfferCode: async () => null, isExternalPurchaseLinkAvailable: async () => false,
  beginRefundRequestIOS: async () => 'userCancelled',
  subscriptionStatusIOS: async id => { const one = last(id); return one?.ends ? [{ state: one.ends < Date.now() ? 'expired' : 'subscribed', platform: 'ios', renewalInfo: asPurchase(one).renewalInfoIOS }] : [] },
  currentEntitlementIOS: async id => asPurchase(owned().find(one => one.product.id === id) ?? null), latestTransactionIOS: async id => asPurchase(last(id)),
  getPendingTransactionsIOS: async () => [], getAllTransactionsIOS: async () => purchases().map(asPurchase), restorePurchases: async () => true, syncIOS: async () => true,
  showManageSubscriptionsIOS: async () => { await manage(); return active().map(asPurchase) }, deepLinkToSubscriptionsIOS: async () => { await manage(); return true },
  isEligibleForIntroOfferIOS: async () => false, getReceiptDataIOS: async () => receipt, requestReceiptRefreshIOS: async () => receipt, isTransactionVerifiedIOS: async id => !!last(id), getTransactionJwsIOS: async id => (last(id) ? receipt : null),
  verifyPurchase: async ({ apple, sku } = {}) => ({ isValid: !!last(apple?.sku ?? sku), receiptData: receipt, jwsRepresentation: receipt, latestTransaction: asPurchase(last(apple?.sku ?? sku)) }),
  getStorefront: async () => country, getStorefrontIOS: async () => country, canPresentExternalPurchaseNoticeIOS: async () => false, isEligibleForExternalPurchaseCustomLinkIOS: async () => false,
})
export const find = async (ids, type) => ids.map(id => asProduct(product(id, wantsSubs(type))))

// Version 14 and later.
provideHybrids({
  RnIap() {
    let token = 0
    const listeners = new Map(), failures = new Set()
    const store = openIap({ bought: purchase => listeners.forEach(run => run(purchase)), failed: error => failures.forEach(run => run(error)) })
    return Object.assign(store, {
      fetchProducts: find,
      async requestPurchase({ apple, ios }) { await store.buy((apple ?? ios).sku); return null },
      getAvailablePurchases: async () => owned().map(asPurchase),
      addPurchaseUpdatedListener(run) { listeners.set(++token, run); return token },
      // Before version 15 a listener was taken away by itself.
      removePurchaseUpdatedListener(one) { for (const [key, run] of listeners) if (key === one || run === one) listeners.delete(key) },
      addPurchaseErrorListener: run => { failures.add(run) }, removePurchaseErrorListener: run => { failures.delete(run) },
      ...Object.fromEntries(['PromotedProductListenerIOS', 'UserChoiceBillingListenerAndroid', 'DeveloperProvidedBillingListenerAndroid', 'SubscriptionBillingIssueListener'].flatMap(name => [[`add${name}`, () => {}], [`remove${name}`, () => {}]])),
    })
  },
})

// Before, once for each of Apple's two ways.
const oldProduct = one => {
  const { unit, value } = timeOf(one.period), isSubscription = one.kind === 'subscription'
  return {
    productId: one.id, title: one.title, description: one.description, type: isSubscription ? 'subs' : 'iap', platform: 'ios', price: String(one.price), localizedPrice: one.priceString, currency: one.currency, countryCode: 'US', discounts: [],
    introductoryPrice: '', introductoryPriceAsAmountIOS: '', introductoryPricePaymentModeIOS: '', introductoryPriceNumberOfPeriodsIOS: '', introductoryPriceSubscriptionPeriodIOS: '', ...isSubscription && { subscriptionPeriodNumberIOS: String(value), subscriptionPeriodUnitIOS: unit.toUpperCase() },
  }
}
const oldPurchase = one => ({ productId: one.product.id, transactionId: one.id, transactionDate: one.at, transactionReceipt: receipt, purchaseToken: '', quantityIOS: 1, originalTransactionDateIOS: one.first, originalTransactionIdentifierIOS: one.id, verificationResultIOS: 'verified', appAccountToken: '' })
const newProduct = one => { const time = timeOf(one.period); return { id: one.id, displayName: one.title, description: one.description, price: one.price, currency: one.currency, displayPrice: one.priceString, isFamilyShareable: false, jsonRepresentation: '{}', type: one.period ? 'autoRenewable' : one.kind, ...one.period && { subscription: { subscriptionGroupID: '21000001', subscriptionPeriod: time, promotionalOffers: [] } } } }
const transaction = one => ({ id: one.id, originalID: one.id, productID: one.product.id, productType: one.ends ? 'autoRenewable' : one.product.kind, purchaseDate: one.at, originalPurchaseDate: one.first, expirationDate: one.ends, purchasedQuantity: 1, appBundleID: app.id, appAccountToken: '', environment: 'Sandbox', isUpgraded: false, ownershipType: 'purchased', jsonRepresentation: '{}', verificationResult: 'verified', signedDate: one.at })

const old = (drawn, paid) => silent({
  initConnection: async () => true, endConnection: async () => true, disable: async () => null, isAvailable: () => 1,
  getItems: async ids => ids.map(id => drawn(product(id))), getAvailableItems: async () => owned().map(paid), getPendingTransactions: async () => [], currentEntitlement: async id => { const one = owned().find(had => had.product.id === id); return one ? paid(one) : null },
  latestTransaction: async id => { const one = last(id); return one && paid(one) }, subscriptionStatus: async id => (last(id)?.ends ? [{ state: 'subscribed', renewalInfo: { willAutoRenew: !last(id).cancelled } }] : []), isEligibleForIntroOffer: async () => false,
  async buyProduct(id) {
    const purchase = await buy(product(id)), sent = purchase && paid(purchase)
    if (!sent) {
      const error = { code: 'E_USER_CANCELLED', message: 'The payment was canceled.', responseCode: '2', debugMessage: '', productId: id }
      DeviceEventEmitter.emit('purchase-error', error)
      throw Object.assign(new Error(error.message), error)
    }
    DeviceEventEmitter.emit('purchase-updated', sent)
    return sent
  },
  finishTransaction: async () => true, requestReceipt: async () => receipt, sync: async () => null, showManageSubscriptions: async () => { await manage(); return null },
})
provide({ RNIapIos: old(oldProduct, oldPurchase), RNIapIosSk2: old(newProduct, transaction) })
