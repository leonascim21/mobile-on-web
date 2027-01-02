import { expect, test } from 'vitest'
// @ts-expect-error Plain JavaScript that runs in the demo.
import { endOf, perTime, productOf } from '../shims/Expo/modules/products.js'

const short = (id: string, more?: object) => { const { title, kind, period, price } = productOf(id, more); return [title, kind, period, price] }

test('tells a product of the App Store from its id', () => {
  expect(short('pro_monthly')).toEqual(['Pro Monthly', 'subscription', 'P1M', 9.99])
  expect(short('com.acme.app.proYearly')).toEqual(['Pro Yearly', 'subscription', 'P1Y', 59.99])
  expect(short('premium.annual.4999')).toEqual(['Premium Annual', 'subscription', 'P1Y', 49.99])
  expect(short('rc_299_1w', { app: 'Acme' })).toEqual(['Acme', 'subscription', 'P1W', 2.99])
  expect(short('pro_3_months')).toEqual(['Pro 3 Months', 'subscription', 'P3M', 19.99])
  expect(short('lifetime')).toEqual(['Lifetime', 'nonConsumable', null, 99.99])
  expect(short('coins_500')).toEqual(['Coins 500', 'consumable', null, 4.99])
  expect(short('remove_ads')).toEqual(['Remove Ads', 'nonConsumable', null, 4.99])
  expect(short('premium')).toEqual(['Premium', 'nonConsumable', null, 4.99])
  expect(short('premium', { isSubscription: true })).toEqual(['Premium', 'subscription', 'P1M', 9.99])
  expect(short('year_pack', { isSubscription: false })).toEqual(['Year Pack', 'consumable', null, 0.99])
})
test('says how long a subscription lasts', () => {
  expect(perTime(productOf('pro_monthly'))).toBe('$9.99 per month')
  expect(perTime(productOf('pro_3_months'))).toBe('$19.99 every 3 months')
  expect(endOf(new Date(2026, 0, 31), 'P1M')).toBe(+new Date(2026, 1, 28))
  expect(endOf(new Date(2026, 0, 31), 'P1Y')).toBe(+new Date(2027, 0, 31))
  expect(endOf(new Date(2026, 0, 30), 'P1W')).toBe(+new Date(2026, 1, 6))
})
