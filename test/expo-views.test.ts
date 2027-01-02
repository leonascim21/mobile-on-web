import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript
import { both, partsOf, systemColor } from '../shims/Expo/react-native/inside/colors.js'
// @ts-expect-error plain JavaScript
import { fontFor } from '../shims/Expo/react-native/inside/fonts.js'
// @ts-expect-error plain JavaScript
import { onlyPlaces, isLayoutOnly, shapedBy, widestOf } from '../shims/Expo/react-native/inside/layout.js'
// @ts-expect-error plain JavaScript
import { glide, landing, restOf, restsOf, speedOf, stretched, unstretched } from '../shims/Expo/react-native/inside/physics.js'
// @ts-expect-error plain JavaScript
import { shorten } from '../shims/Expo/react-native/inside/shorten.js'
// @ts-expect-error plain JavaScript
import { springCurve } from '../shims/Expo/react-native/inside/spring.js'
// @ts-expect-error plain JavaScript
import { forBrowser, shadowOf } from '../shims/Expo/react-native/inside/style.js'
// @ts-expect-error plain JavaScript
import assets from '../shims/Expo/assets.cjs'

describe('views that an iPhone leaves out', () => {
  it('only places', () => {
    expect(onlyPlaces({ flex: 1, paddingTop: 3, position: 'absolute', backgroundColor: 'transparent', opacity: 1, borderRadius: 4, zIndex: undefined })).toBe(true)
    expect(onlyPlaces({ $$css: true, 'flex-1 px-4 dark:mt-2': 'flex-1 px-4 dark:mt-2' })).toBe(true)
  })
  it.each([{ backgroundColor: 'red' }, { opacity: 0.5 }, { zIndex: 1 }, { overflow: 'hidden' }, { borderWidth: 1 }, { transform: [{ scale: 2 }] }, { boxShadow: '0 0 1px red' }, { $$css: true, 'flex-1 bg-white': 'flex-1 bg-white' }])('draws %j', style => expect(onlyPlaces(style)).toBe(false))
  it('goes by props as well', () => {
    expect(isLayoutOnly({ children: 1, onLayout() {}, testID: undefined }, {})).toBe(true)
    for (const props of [{ testID: 'a' }, { collapsable: false }, { onTouchStart() {} }, { accessibilityLabel: 'a' }]) expect(isLayoutOnly(props, {})).toBe(false)
  })
})

it('keeps a view as wide as what it is in', () => {
  expect(widestOf({})).toBe('100%')
  expect(widestOf({ marginLeft: 8, margin: 4 })).toBe('calc(100% - 8px - 4px)')
  expect(widestOf({ maxWidth: 800 })).toBe('min(100%, 800px)')
  for (const style of [{ width: 500 }, { position: 'absolute' }, { maxWidth: '50%' }, { flexBasis: 10 }]) expect(widestOf(style)).toBeUndefined()
})

it('gives what has a shape the other side from the one along its parent', () => {
  const column = { flexDirection: 'column', alignItems: 'normal' }, row = { flexDirection: 'row', alignItems: 'center' }
  // A browser stretches it.
  expect(shapedBy({ height: 90, aspectRatio: 1 }, { width: 300, height: 90 }, column)).toEqual({ width: 'auto', alignSelf: 'flex-start' })
  expect(shapedBy({ width: '100%', height: 60, aspectRatio: '5/2' }, { width: 300, height: 60 }, row)).toEqual({ height: 'auto' })
  expect(shapedBy({ flex: 1, aspectRatio: 2, alignSelf: 'center' }, { width: 300, height: 200 }, column)).toEqual({ width: 'auto' })
  // Without room, what grows would be gone.
  expect(shapedBy({ flex: 1, height: 60, aspectRatio: 2 }, { width: 0, height: 0 }, { ...column, alignItems: 'center' })).toEqual({ width: 'auto', flexBasis: 'auto' })
  for (const style of [{ width: '100%', aspectRatio: 1.5 }, { flex: 1, aspectRatio: 1.5 }]) expect(shapedBy(style, { width: 301, height: 201 }, column)).toBeUndefined()
})

it('knows the fonts of iOS', () => {
  expect(fontFor('System')).toMatchObject({ isSystem: true, isKnown: true })
  expect(fontFor('ui-rounded').family).toContain('Demo Rounded')
  expect(fontFor('AvenirNext-DemiBoldItalic')).toMatchObject({ weight: '600', style: 'italic', isKnown: true })
  expect(fontFor('Inter_700Bold')).toMatchObject({ isKnown: false, isSystem: false })
  expect(fontFor('Inter_700Bold').family).toMatch(/^"Inter_700Bold", /)
})

describe('styles', () => {
  it('has no shadow without an opacity', () => {
    expect(shadowOf({ shadowColor: 'red', shadowRadius: 4 })).toBeUndefined()
    expect(shadowOf({ shadowColor: 'red', shadowRadius: 4, shadowOpacity: 1, shadowOffset: { width: 1, height: 2 } })).toBe('1px 2px 8px red')
  })
  it('translates what CSS says differently', () => {
    expect(forBrowser({ height: 1 / 3 }, 2)).toEqual({ height: 0.5 })
    expect(forBrowser({ flex: 0 })).toEqual({ flexGrow: 0, flexShrink: -0, flexBasis: 'auto' })
    expect(forBrowser({ boxShadow: [{ offsetX: 1, offsetY: 2, color: 'red', inset: true }] })).toEqual({ boxShadow: 'inset 1px 2px 0px 0px red' })
    expect(forBrowser({ filter: [{ brightness: 0.5 }, { blur: 4 }] })).toEqual({ filter: 'brightness(0.5)' })
  })
  it('keeps both looks of a colour', () => {
    const color = both('#fff', '#000')
    expect(partsOf(color)).toEqual(['#fff', '#000'])
    expect(partsOf(systemColor('systemBlue', true))).toHaveLength(2)
  })
})

describe('scrolling', () => {
  it('stretches less and less, and back', () => {
    expect(stretched(100, 800)).toBeCloseTo(51.46, 1)
    expect(stretched(-100, 800)).toBeCloseTo(-51.46, 1)
    expect(unstretched(stretched(250, 800), 800)).toBeCloseTo(250)
  })
  it('measures the speed at the end of a drag', () => {
    expect(speedOf([{ time: 0, at: 0 }, { time: 950, at: 10 }, { time: 1000, at: 60 }], 1000)).toBe(1)
    expect(speedOf([{ time: 0, at: 0 }, { time: 50, at: 60 }], 1000)).toBe(0)
  })
  it('glides to where it lands', () => {
    const way = glide({ from: 0, speed: 1, rate: 0.998, low: 0, high: 5000, bounces: true })
    expect(landing(0, 1, 0.998)).toBeCloseTo(499.5, 0)
    expect(way.at(way.length)).toBeCloseTo(489.5, 0)
  })
  it('comes back from behind an end', () => {
    const way = glide({ from: 900, speed: 2, rate: 0.998, low: 0, high: 1000, bounces: true }), places = Array.from({ length: 200 }, (_, index) => way.at(way.length * index / 199))
    expect(Math.max(...places)).toBeGreaterThan(1010)
    expect(places.at(-1)).toBe(1000)
    const stiff = glide({ from: 900, speed: 2, rate: 0.998, low: 0, high: 1000, bounces: false })
    expect(stiff.at(stiff.length)).toBe(1000)
  })
  it.each([0.1, 1, -2])('ends at a place whatever its speed: %d', speed => {
    const way = glide({ from: 120, speed, rate: 0.99, to: 300, low: 0, high: 1000, bounces: true })
    expect(way.at(way.length)).toBe(300)
  })
  const drag = { at: 60, from: 0, target: 560, speed: 1, size: 400, end: 2000 }
  it('turns one page at a time', () => {
    expect(restOf({ pagingEnabled: true }, drag)).toBe(400)
    expect(restOf({ pagingEnabled: true }, { ...drag, speed: 0 })).toBe(0)
    expect(restOf({ pagingEnabled: true }, { ...drag, at: 250, speed: 0 })).toBe(400)
    expect(restOf({ pagingEnabled: true }, { ...drag, at: 390, from: 400, speed: -1 })).toBe(0)
  })
  it('stops at steps and at places', () => {
    expect(restOf({ snapToInterval: 210 }, drag)).toBe(630)
    expect(restOf({ snapToInterval: 210, disableIntervalMomentum: true }, drag)).toBe(210)
    expect(restOf({ snapToOffsets: [0, 150, 400, 700] }, drag)).toBe(700)
    expect(restOf({ snapToOffsets: [0, 150, 400], snapToEnd: false }, { ...drag, at: 500, target: 900 })).toBeUndefined()
    expect(restOf({}, drag)).toBeUndefined()
    expect(restsOf({ pagingEnabled: true }, 400, 1000)).toEqual([0, 400, 800, 1000])
  })
})

it('leaves out the start or the middle of a text', () => {
  const fits = (text: string) => text.length <= 8
  expect(shorten('abcdefghijkl', 'head', fits)).toBe('…fghijkl')
  expect(shorten('abcdefghijkl', 'middle', fits)).toMatch(/^abc.?….*jkl$/)
  expect(shorten('short', 'middle', fits)).toBe('short')
})

it('makes a curve of a spring', () => {
  const values = springCurve(0.4).slice(7, -1).split(', ').map(Number)
  expect(values[0]).toBe(0)
  expect(values.at(-1)).toBe(1)
  expect(Math.max(...values)).toBeGreaterThan(1.2)
})

it('takes the picture for a screen with three pixels for a point', () => {
  expect(assets({ httpServerLocation: '/assets', name: 'a', scales: [1, 2, 3], files: ['1', '2', '3'] })).toMatchObject({ name: 'a@3x', scales: [1], files: ['3'] })
  expect(assets({ httpServerLocation: '/assets', name: 'a', scales: [1, 2], files: ['1', '2'] })).toMatchObject({ name: 'a@2x', files: ['2'] })
  expect(assets({ httpServerLocation: '/assets', name: 'a', scales: [1], files: ['1'] })).toMatchObject({ name: 'a' })
})
