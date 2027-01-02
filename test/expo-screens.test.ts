import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error It has no types.
import { bezier, project, rubber, spring } from '../shims/Expo/modules/screens/motion.js'
// @ts-expect-error It has no types.
import { detentsOf, layoutOf, settle } from '../shims/Expo/modules/screens/sizes.js'

describe('sheets', () => {
  it('stops at the heights an app allows', () => {
    expect(detentsOf([0.4, 1], 802, 34)).toEqual([341, 802])
    expect(detentsOf('all', 802, 34)).toEqual([418, 802])
    expect(detentsOf('medium', 802, 34)).toEqual([418])
    expect(detentsOf('large', 802, 34)).toEqual([802])
    expect(detentsOf(undefined, 802, 34)).toEqual([802])
  })
  it('is as high as what is in it, and not higher than the screen', () => {
    expect(detentsOf('fitToContents', 802, 34, 200)).toEqual([200])
    expect(detentsOf([-1], 802, 34, 2000)).toEqual([802])
  })
  it('goes to the nearest height, or where it is thrown', () => {
    expect(settle(600, 0, [341, 802], true)).toBe(802)
    expect(settle(560, 0, [341, 802], true)).toBe(341)
    expect(settle(780, 4000, [341, 802], true)).toBe(341)
    expect(settle(300, 3000, [341, 802], true)).toBe(0)
  })
  it('stays if it may not leave', () => {
    expect(settle(50, 3000, [341, 802], false)).toBe(341)
  })
})

describe('floating tabs', () => {
  it('has the buttons in the middle', () => {
    const { capsule, item } = layoutOf(402, 2, {})
    expect(item).toBe(94)
    expect(capsule.left * 2 + capsule.width).toBe(402)
  })
  it('makes them narrower if there are many', () => {
    const { capsule } = layoutOf(402, 5, {})
    expect(capsule).toEqual({ left: 21, width: 360 })
  })
  it('keeps search on its own at the end', () => {
    const { capsule, alone } = layoutOf(402, 3, { hasAlone: true })
    expect(alone).toEqual({ left: 319, width: 62 })
    expect(capsule.left + capsule.width).toBeLessThanOrEqual(alone.left - 8)
  })
  it('leaves room between two circles when it is small', () => {
    const { capsule, alone, free } = layoutOf(402, 3, { hasAlone: true, isSmall: true })
    expect(free.left).toBe(capsule.left + capsule.width + 8)
    expect(free.left + free.width).toBe(alone.left - 8)
  })
})

describe('motion', () => {
  it('springs from one end to the other', () => {
    expect(spring(0)).toBe(1)
    expect(spring(0.55)).toBeLessThan(0.001)
    expect(spring(0.1, 5)).toBeGreaterThan(spring(0.1))
  })
  it('follows curves as CSS does', () => {
    const ease = bezier(0.42, 0, 0.58, 1)
    expect([ease(0), ease(0.5), ease(1)].map(one => Math.round(one * 1000) / 1000)).toEqual([0, 0.5, 1])
  })
  it('gives less the further it is pulled', () => {
    expect(rubber(-100, 400)).toBe(-rubber(100, 400))
    expect(rubber(200, 400)).toBeLessThan(2 * rubber(100, 400))
    expect(project(1000)).toBeCloseTo(499)
  })
})

describe('the address that navigation packages see', () => {
  it('goes back as often as it is asked, and never to another server', async () => {
    const opened: string[] = []
    vi.stubGlobal('document', { querySelector: () => ({ dataset: { path: '/\\/evil.example/a' } }) })
    vi.stubGlobal('window', { dispatchEvent: () => true, open: (url: URL) => opened.push(url.href) })
    vi.stubGlobal('PopStateEvent', class {})
    // @ts-expect-error It has no types.
    const { history, location } = await import('../shims/Expo/address.js')
    expect(location.href).toBe('http://localhost/evil.example/a')
    for (const url of ['/b', '/c', '/d']) history.pushState(null, '', url)
    history.back()
    history.back()
    await new Promise(done => setTimeout(done, 20))
    expect(location.pathname).toBe('/b')
    history.go(5)
    await new Promise(done => setTimeout(done, 20))
    expect(location.pathname).toBe('/b')
    location.assign('mailto:someone@example.com')
    location.href = 'https://example.com/'
    expect([opened, location.pathname]).toEqual([['https://example.com/'], '/b'])
    vi.unstubAllGlobals()
  })
})
