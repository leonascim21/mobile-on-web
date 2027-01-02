import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, for the demo.
import { giveWay, pageAfter, settle } from '../shims/Expo/modules/paging.js'

test('a page that is let go comes to rest on the nearest, or the next after a flick', () => {
  expect([pageAfter(0.4, 0, 0, 3), pageAfter(0.6, 0, 0, 3), pageAfter(0.1, 0.002, 0, 3), pageAfter(0.9, -0.002, 1, 3)]).toEqual([0, 1, 1, 0])
  // Never past the ends, and never more than one page at once.
  expect([pageAfter(2, 0.01, 2, 3), pageAfter(0, -0.01, 0, 3), pageAfter(1.9, 0.01, 0, 3), pageAfter(0, 0, 0, 1)]).toEqual([2, 0, 1, 0])
})

test('it starts where the finger left it and doesn’t swing past', () => {
  expect(settle(0.3, 1, 0.001, 0)).toBeCloseTo(0.3)
  const way = Array.from({ length: 60 }, (_, index) => settle(0.3, 1, 0.001, index * 16))
  expect(way.every((at, index) => at <= 1.0001 && at >= (way[index - 1] ?? 0))).toBe(true)
  expect(way.at(-1)).toBeCloseTo(1, 2)
  expect([giveWay(0), giveWay(1) < 0.4, giveWay(-1)]).toEqual([0, true, -giveWay(1)])
})
