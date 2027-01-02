import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, which Metro loads.
import { answers, forPhone } from '../shims/Expo/nativewind.cjs'

test('has the styles of NativeWind ask the phone and not the browser', () => {
  const css = '.a{padding-top:calc(env(safe-area-inset-top) + 1rem)}'
  expect(forPhone(css)).toBe('html{font-size:14px}\n.a{padding-top:calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 1rem)}')
  expect(forPhone('.a{color:red}', 16)).toBe('html{font-size:16px}\n.a{color:red}')
  expect(forPhone('.a{color:red}', false)).toBe('.a{color:red}')
})

test('answers what Tailwind settings ask about an iPhone', () => {
  expect(answers.platformSelect({ ios: 1, default: 2 })).toBe(1)
  expect(answers.platformSelect({ android: 1, default: 2 })).toBe(2)
  expect(answers.pixelScaleSelect({ 1: 'a', 2: 'b', 4: 'c', default: 'd' })).toBe('b')
  expect(answers.pixelScale(2)).toBe(6)
})
