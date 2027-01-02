import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, for the browser.
import { freeFor, touchActionOf } from '../shims/Expo/modules/touch-action.js'

const unset = Number.MAX_SAFE_INTEGER
// A pan as the package has it: what nobody set is as far away as it gets.
const pan = (more = {}) => freeFor('Pan', { activateAfterLongPress: 0, activeOffsetXStart: -unset, activeOffsetXEnd: -unset, failOffsetXStart: -unset, failOffsetXEnd: unset, activeOffsetYStart: -unset, activeOffsetYEnd: -unset, failOffsetYStart: -unset, failOffsetYEnd: unset, minDistSq: unset, ...more })

test('leaves the scrolling to lists where a gesture goes another way', () => {
  expect(freeFor('Tap')).toBe('xy')
  expect(freeFor('Fling')).toBe('')
  expect(pan({ minDistSq: 100 })).toBe('')
  expect(pan({ activeOffsetXStart: -10, activeOffsetXEnd: 10 })).toBe('y')
  expect(pan({ activeOffsetXEnd: 10, activeOffsetYEnd: 10 })).toBe('')
  expect(pan({ activeOffsetXEnd: 10, minDistSq: 100 })).toBe('')
  expect(pan({ minDistSq: 100, failOffsetYStart: -5 })).toBe('y')
  expect(pan({ minDistSq: 100, activateAfterLongPress: 300 })).toBe('xy')
})

test('lets a page scroll only where all gestures of a view do, and where there is something to scroll', () => {
  expect(touchActionOf(['xy', 'y'], ['y', 'x'])).toBe('pan-y')
  expect(touchActionOf(['xy'], [])).toBe('none')
  expect(touchActionOf(['y', 'x'], ['y', 'x'])).toBe('none')
})
