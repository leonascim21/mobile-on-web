// RevenueCat with the made-up products of the demo's App Store. What a product unlocks is only known to RevenueCat, so one purchase unlocks everything.
import { DeviceEventEmitter } from 'react-native'
import { kept, newId } from '../native/base'
import { config } from '../about'
import { provide, silent } from '../react-native/NativeModules'
import { app } from './app'
import { money } from './products'
import { buy, manage, owned, product, purchases } from './store'

const time = at => (at ? new Date(at).toISOString() : null), millis = at => at ?? null
const perYear = { W: 52, M: 12, Y: 1 }
/** Something for each name, whatever it is asked for, but only the known names in a list. */
const any = (known, make) => new Proxy(known, {
  get: (target, name) => (typeof name === 'symbol' || name in target || ['toJSON', 'then', '$$typeof'].includes(name) ? target[name] : make(name)),
  has: (target, name) => typeof name === 'string' || name in target,
  getOwnPropertyDescriptor: (target, name) => Reflect.getOwnPropertyDescriptor(target, name) ?? (typeof name === 'string' && name !== 'toJSON' ? { value: make(name), configurable: true, enumerable: true, writable: true } : undefined),
})

export const asProduct = (one, offering = null) => {
  const count = one.period ? Number(one.period.slice(1, -1)) : 1, yearly = one.period ? one.price * perYear[one.period.at(-1)] / count : null
  const by = parts => (yearly === null ? null : Math.round(yearly / parts * 100) / 100), text = parts => (yearly === null ? null : money(by(parts)))
  const context = offering && { offeringIdentifier: offering, placementIdentifier: null, targetingContext: null }
  return {
    identifier: one.id, title: one.title, description: one.description, price: one.price, priceString: one.priceString, currencyCode: one.currency, pricePerWeek: by(52), pricePerMonth: by(12), pricePerYear: by(1), pricePerWeekString: text(52), pricePerMonthString: text(12), pricePerYearString: text(1),
    introPrice: null, discounts: [], productCategory: one.period ? 'SUBSCRIPTION' : 'NON_SUBSCRIPTION', productType: one.period ? 'AUTO_RENEWABLE_SUBSCRIPTION' : one.kind === 'consumable' ? 'CONSUMABLE' : 'NON_CONSUMABLE', subscriptionPeriod: one.period,
    defaultOption: null, subscriptionOptions: null, presentedOfferingIdentifier: offering, presentedOfferingContext: context, installmentsInfo: null,
  }
}
const kinds = { weekly: ['$rc_weekly', 'WEEKLY', 'weekly'], monthly: ['$rc_monthly', 'MONTHLY', 'monthly'], annual: ['$rc_annual', 'ANNUAL', 'yearly'], lifetime: ['$rc_lifetime', 'LIFETIME', 'lifetime'] }
const prefix = `${config.slug ?? 'app'}_pro`.replaceAll('-', '_')
/** The same two subscriptions in every offering. */
export function offering(identifier = 'default') {
  const make = kind => {
    const [id, packageType, name] = kinds[kind], own = asProduct(product(`${prefix}_${name}`), identifier)
    return { identifier: id, packageType, product: own, offeringIdentifier: identifier, presentedOfferingContext: own.presentedOfferingContext, webCheckoutUrl: null }
  }
  const monthly = make('monthly'), annual = make('annual')
  return { identifier, serverDescription: `${app.name} Pro`, metadata: {}, availablePackages: [annual, monthly], annual, monthly, lifetime: null, sixMonth: null, threeMonth: null, twoMonth: null, weekly: null, webCheckoutUrl: null }
}

const entitlement = one => identifier => ({
  identifier, isActive: true, willRenew: !!one.ends && !one.cancelled, periodType: 'NORMAL', latestPurchaseDate: time(one.at), latestPurchaseDateMillis: one.at, originalPurchaseDate: time(one.first), originalPurchaseDateMillis: one.first, expirationDate: time(one.ends), expirationDateMillis: millis(one.ends),
  store: 'APP_STORE', productIdentifier: one.product.id, productPlanIdentifier: null, isSandbox: true, unsubscribeDetectedAt: one.cancelled ? time(one.at) : null, unsubscribeDetectedAtMillis: one.cancelled ? one.at : null, billingIssueDetectedAt: null, billingIssueDetectedAtMillis: null, ownershipType: 'PURCHASED', verification: 'NOT_REQUESTED',
})
const transaction = one => ({ transactionIdentifier: one.id, revenueCatIdentifier: one.id, productIdentifier: one.product.id, purchaseDate: time(one.at), purchaseDateMillis: one.at, quantity: 1 })
const anonymous = () => { let id = kept.get('purchases-id'); if (!id) kept.set('purchases-id', id = `$RCAnonymousID:${newId().replaceAll('-', '').toLowerCase()}`); return id }
const userId = () => kept.get('purchases-user') ?? anonymous()
export function customerInfo() {
  const mine = owned(), all = purchases(), best = mine.at(-1), make = best && entitlement(best), unlocked = () => (best ? any({ pro: make('pro') }, make) : {}), subscriptions = all.filter(one => one.ends)
  const first = kept.get('purchases-first') ?? (kept.set('purchases-first', Date.now()), Date.now()), by = (list, value) => Object.fromEntries(list.map(one => [one.product.id, value(one)]))
  return {
    entitlements: { all: unlocked(), active: unlocked(), verification: 'NOT_REQUESTED' }, activeSubscriptions: mine.filter(one => one.ends).map(one => one.product.id), allPurchasedProductIdentifiers: [...new Set(all.map(one => one.product.id))],
    latestExpirationDate: time(mine.find(one => one.ends)?.ends), latestExpirationDateMillis: millis(mine.find(one => one.ends)?.ends), firstSeen: time(first), firstSeenMillis: first, originalAppUserId: anonymous(), requestDate: time(Date.now()), requestDateMillis: Date.now(),
    allExpirationDates: by(subscriptions, one => time(one.ends)), allExpirationDatesMillis: by(subscriptions, one => one.ends), allPurchaseDates: by(all, one => time(one.at)), allPurchaseDatesMillis: by(all, one => one.at),
    originalApplicationVersion: app.build, originalPurchaseDate: time(first), originalPurchaseDateMillis: first, managementURL: mine.some(one => one.ends) ? 'https://apps.apple.com/account/subscriptions' : null, nonSubscriptionTransactions: all.filter(one => !one.ends).map(transaction),
    subscriptionsByProductIdentifier: by(subscriptions, one => ({ productIdentifier: one.product.id, purchaseDate: time(one.at), originalPurchaseDate: time(one.first), expiresDate: time(one.ends), store: 'APP_STORE', unsubscribeDetectedAt: null, isSandbox: true, billingIssuesDetectedAt: null, gracePeriodExpiresDate: null, ownershipType: 'PURCHASED', periodType: 'NORMAL', refundedAt: null, storeTransactionId: one.id, isActive: one.ends > Date.now(), willRenew: !one.cancelled })),
  }
}
export const tellInfo = () => { const info = customerInfo(); DeviceEventEmitter.emit('Purchases-CustomerInfoUpdated', info); return info }

const readable = 'PurchaseCancelledError', message = 'Purchase was cancelled.'
const cancelled = () => Object.assign(new Error(message), { code: '1', userInfo: { code: 1, message, readableErrorCode: readable, readable_error_code: readable, underlyingErrorMessage: '' }, readableErrorCode: readable, underlyingErrorMessage: '' })
export async function purchase(id) {
  const one = await buy(product(id))
  if (!one) throw cancelled()
  return { productIdentifier: id, customerInfo: tellInfo(), transaction: transaction(one) }
}
const idOf = name => { const kind = Object.values(kinds).find(([id]) => id === name); return kind ? `${prefix}_${kind[2]}` : name }
const info = async () => customerInfo(), offerings = async () => { const current = offering(); return { all: any({ default: current }, offering), current } }

let isSetUp = false
provide({
  RNPurchases: silent({
    setupPurchases: async (_key, user) => { if (user) kept.set('purchases-user', user); isSetUp = true; return null }, isConfigured: async () => isSetUp, isAnonymous: async () => !kept.get('purchases-user'), getAppUserID: async () => userId(), getStorefront: async () => ({ countryCode: 'US' }),
    getOfferings: offerings, syncAttributesAndOfferingsIfNeeded: offerings, getCurrentOfferingForPlacement: async () => offering(), getProductInfo: async ids => ids.map(id => asProduct(product(id))),
    purchaseProduct: purchase, purchaseProductWithWinBackOffer: purchase, purchasePackage: name => purchase(idOf(name)), purchasePackageWithWinBackOffer: name => purchase(idOf(name)),
    restorePurchases: async () => tellInfo(), getCustomerInfo: info, syncPurchases: async () => null, syncPurchasesForResult: async () => ({ customerInfo: customerInfo() }), recordPurchase: async id => ({ productIdentifier: id, customerInfo: customerInfo() }),
    logIn: async id => { const created = kept.get('purchases-user') !== id; kept.set('purchases-user', id); return { customerInfo: tellInfo(), created } }, logOut: async () => { kept.set('purchases-user', undefined); return tellInfo() },
    // There is no offer to begin with.
    checkTrialOrIntroductoryPriceEligibility: async ids => Object.fromEntries(ids.map(id => [id, { status: 3, description: 'Status indicating that there is no free trial or intro price for the product' }])), eligibleWinBackOffersForProductIdentifier: async () => [],
    canMakePayments: async () => true, beginRefundRequestForActiveEntitlement: async () => 1, beginRefundRequestForEntitlementId: async () => 1, beginRefundRequestForProductId: async () => 1, showManageSubscriptions: async () => { await manage(); tellInfo(); return null },
    isWebPurchaseRedemptionURL: async () => false, redeemWebPurchase: async () => ({ result: 'INVALID_TOKEN' }), getVirtualCurrencies: async () => ({ all: {} }), getCachedVirtualCurrencies: async () => null,
  }),
})
