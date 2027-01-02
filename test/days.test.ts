import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, for a demo.
import { daysBetween, firstDay, inZone, moved, orderOf, weeksOf, within } from '../shims/Expo/kit/days.js'

test('the clock of another time zone, and back', () => {
  const date = new Date(Date.UTC(2026, 6, 1, 23, 30))
  const tokyo = inZone(date, 'Asia/Tokyo')
  expect([tokyo.getDate(), tokyo.getHours(), tokyo.getMinutes()]).toEqual([2, 8, 30])
  expect(+inZone(tokyo, 'Asia/Tokyo', true)).toBe(+date)
  expect(inZone(date, -60).getHours()).toBe(22)
  expect(inZone(date, undefined)).toBe(date)
})

test('another month has its own last day', () => {
  const date = new Date(2026, 0, 31, 9, 41)
  expect(moved(date, { month: 1 })).toEqual(new Date(2026, 1, 28, 9, 41))
  expect(moved(new Date(2028, 1, 29), { year: 2027 })).toEqual(new Date(2027, 1, 28))
  expect(daysBetween(new Date(2026, 2, 1, 23), new Date(2026, 3, 1, 1))).toBe(31)
  expect(within(date, new Date(2026, 1, 1))).toEqual(new Date(2026, 1, 1))
})

test('the weeks of a month', () => {
  expect(weeksOf(2026, 1)).toEqual([[1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14], [15, 16, 17, 18, 19, 20, 21], [22, 23, 24, 25, 26, 27, 28]])
  expect(weeksOf(2027, 0, 1)[0]).toEqual([null, null, null, null, 1, 2, 3])
})

test('languages start weeks and dates with something else', () => {
  expect([firstDay('en-US'), firstDay('de-DE')]).toEqual([0, 1])
  expect([orderOf('en-US'), orderOf('en-GB'), orderOf('ja-JP')]).toEqual([['month', 'day', 'year'], ['day', 'month', 'year'], ['year', 'month', 'day']])
})
