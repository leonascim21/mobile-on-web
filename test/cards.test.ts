import { expect, test } from 'vitest'
// @ts-expect-error Plain JavaScript that runs in the demo.
import { brandOf, readCard, writeDate, writeNumber } from '../shims/Expo/modules/cards.js'

const now = new Date(2026, 5, 15)
const read = (number: string, date = '12/34', code = '123', more = {}) => readCard({ number, date, code, zip: '', ...more }, { now, ...more })

test('writes the number and the date of a card as they are typed', () => {
  expect(writeNumber('42424242424242429')).toBe('4242 4242 4242 4242')
  expect(writeNumber('378282246310005')).toBe('3782 822463 10005')
  expect(writeNumber('42 424')).toBe('4242 4')
  expect(['1', '12', '123', '1/2', '5', '12345'].map(writeDate)).toEqual(['1', '12', '12/3', '12', '05', '12/34'])
  expect(['4', '5105', '2223', '2221', '6011', '36', '9'].map(one => brandOf(one).brand)).toEqual(['Visa', 'MasterCard', 'MasterCard', 'MasterCard', 'Discover', 'DinersClub', 'Unknown'])
})
test('knows a whole card from a wrong or an old one', () => {
  expect(read('4242 4242 4242 4242')).toMatchObject({ complete: true, last4: '4242', expiryMonth: 12, expiryYear: 34, brand: 'Visa' })
  expect(read('4242 4242 4242 4241')).toMatchObject({ complete: false, validNumber: 'Invalid' })
  expect(read('4242 4242')).toMatchObject({ complete: false, validNumber: 'Incomplete', last4: null })
  expect(read('4242 4242 4242 4242', '06/26').validExpiryDate).toBe('Valid')
  expect(read('4242 4242 4242 4242', '05/26').validExpiryDate).toBe('Invalid')
  expect(read('4242 4242 4242 4242', '13').validExpiryDate).toBe('Invalid')
  expect(read('3782 822463 10005', '12/34', '123').complete).toBe(false)
  expect(read('4242 4242 4242 4242', '12/34', '123', { needsZip: true }).complete).toBe(false)
  expect(read('4242 4242 4242 4242', '12/34', '123', { needsZip: true, zip: '94107' }).complete).toBe(true)
})
