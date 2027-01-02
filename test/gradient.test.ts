import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, for the demo.
import { gradient } from '../shims/Expo/modules/gradient.js'

const colors = ['red', 'blue']

test('a gradient goes from point to point as on an iPhone, and not from corner to corner', () => {
  expect(gradient({ colors }, 200, 100)).toBe('linear-gradient(180deg, red 0px, blue 100px)')
  expect(gradient({ colors, start: { x: 0, y: 0 }, end: { x: 0.5, y: 0 }, locations: [0.5, 1] }, 200, 100)).toBe('linear-gradient(90deg, red 50px, blue 100px)')
  // In a square it is the same line as the browser's.
  expect(gradient({ colors, start: { x: 0, y: 0 }, end: { x: 1, y: 1 } }, 100, 100)).toBe('linear-gradient(135deg, red 0px, blue 141.42px)')
  // And the other way round, or only a part of it.
  expect(gradient({ colors, start: { x: 1, y: 0.5 }, end: { x: 0.5, y: 0.5 } }, 200, 100)).toBe('linear-gradient(-90deg, red 0px, blue 100px)')
})

test('a gradient at an angle fills the box', () => {
  expect(gradient({ colors, useAngle: true, angle: 90 }, 200, 100)).toBe('linear-gradient(90deg, red 0px, blue 200px)')
  expect(gradient({ colors, useAngle: true, angle: 45 }, 200, 100)).toBe('linear-gradient(45deg, red 0px, blue 212.13px)')
  expect(gradient({ colors: ['red'] }, 10, 10)).toBe('linear-gradient(red, red)')
})
