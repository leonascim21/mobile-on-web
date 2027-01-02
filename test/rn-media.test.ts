import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { demoCalls } from '../shell/demo.js'
// @ts-expect-error Plain JavaScript
import { pathOf } from '../shims/Expo/kit/art-path.js'
// @ts-expect-error Plain JavaScript
import { dated, digitsOf, eased, large, patterned, stepsOf, writerOf } from '../shims/Expo/kit/chart-maths.js'
// @ts-expect-error Plain JavaScript
import { fromBlurhash, fromThumbhash, isBlurhash, toBlurhash, toThumbhash } from '../shims/Expo/kit/hashes.js'
// @ts-expect-error Plain JavaScript
import { clustersOf } from '../shims/Expo/kit/map/clusters.js'
// @ts-expect-error Plain JavaScript
import { colorOf, evaluate, passes, plainStyle } from '../shims/Expo/kit/map/expressions.js'

const shims = join(import.meta.dirname, '../shims/Expo')

describe('the list of packages', () => {
  const rows: { names: string[], file?: string, parts?: Record<string, string>, before?: string, works?: boolean, note?: string }[] = JSON.parse(readFileSync(join(shims, 'modules/list.json'), 'utf8'))
  it('only names files that are there', () => {
    for (const { file, parts = {} } of rows) for (const one of [file, ...Object.values(parts)]) if (one) expect(existsSync(join(shims, 'modules', one)), one).toBe(true)
  })
  it('has each package once, or once more for older versions of it, which come first', () => {
    const last = new Map<string, string | undefined>()
    for (const { names, before } of rows) for (const name of names) {
      if (last.has(name)) expect(last.get(name), name).toBeTruthy()
      last.set(name, before)
    }
  })
  it('says of each that it works, or what doesn’t', () => { for (const { names, works, note } of rows) expect(works || note, names[0]).toBeTruthy() })
})

describe('blurred pictures', () => {
  const width = 32, height = 24, pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set([x * 8, y * 10, 128, 255], (x + y * width) * 4)
  const isNear = (made: ArrayLike<number>, x: number, y: number, size = width) => { for (const at of [0, 1, 2]) expect(Math.abs(made[(x + y * size) * 4 + at]! - pixels[(x + y * width) * 4 + at]!)).toBeLessThan(45) }
  it('come back from a BlurHash', () => {
    const hash = toBlurhash(pixels, width, height, 4, 3), made = fromBlurhash(hash, width, height)
    expect(hash).toHaveLength(28)
    for (const [x, y] of [[4, 4], [16, 12], [28, 20]] as const) isNear(made, x, y)
  })
  it('knows what is a BlurHash', () => expect(['LGFFaXYk^6#M@-5c,1J5@[or[Q6.', 'LGFFaXYk', 'https://example.com/a.jpg', ''].map(isBlurhash)).toEqual([true, false, false, false]))
  it('come back from a ThumbHash, as wide for their height', () => {
    const made = fromThumbhash(toThumbhash(pixels, width, height))
    expect(made.width / made.height).toBeCloseTo(width / height, 0)
    expect(made.pixels).toHaveLength(made.width * made.height * 4)
  })
})

describe('what the style of a map says', () => {
  const now = { zoom: 12, feature: { type: 'Feature', id: 7, properties: { kind: 'park', size: 3 }, geometry: { type: 'Point', coordinates: [0, 0] } } }
  it('goes from one value to the next', () => {
    expect(evaluate(['interpolate', ['linear'], ['zoom'], 10, 0, 14, 8], now)).toBe(4)
    expect(evaluate(['step', ['get', 'size'], 'few', 2, 'some', 5, 'many'], now)).toBe('some')
    expect(evaluate(['case', ['==', ['get', 'kind'], 'park'], '#0f0', '#000'], now)).toBe('#0f0')
    expect(evaluate(['interpolate', ['linear'], ['zoom'], 10, '#000', 14, '#fff'], now)).toEqual([0.5, 0.5, 0.5, 1])
  })
  it('reads colours', () => {
    expect(colorOf('#f00')).toEqual([1, 0, 0, 1])
    expect(colorOf('rgba(0, 255, 0, 0.5)')).toEqual([0, 1, 0, 0.5])
    expect(() => colorOf('#nothing')).toThrow()
  })
  it('leaves places out, the new way and the old one', () => {
    expect(passes(undefined, now)).toBe(true)
    expect(passes(['all', ['==', ['get', 'kind'], 'park'], ['>', ['get', 'size'], 2]], now)).toBe(true)
    expect(passes(['in', 'kind', 'road', 'park'], now)).toBe(true)
    expect(passes(['!has', 'kind'], now)).toBe(false)
  })
  it('is what is in the bridge’s wrapping', () => expect(plainStyle({ lineWidth: { styletype: 'constant', stylevalue: { type: 'number', value: 3 } } })).toEqual({ lineWidth: 3 }))
  it('puts places near each other together, until the map is near enough', () => {
    const features = [[0, 0], [0.001, 0], [90, 0]].map((coordinates, id) => ({ type: 'Feature', id, properties: {}, geometry: { type: 'Point', coordinates } })), made = clustersOf(features, { radius: 50, most: 14 })
    expect(made.at(3)).toHaveLength(2)
    expect(made.at(20)).toHaveLength(3)
  })
})

describe('the numbers of charts', () => {
  it('puts round ones at the sides', () => {
    expect(stepsOf(0, 100).values).toEqual([0, 20, 40, 60, 80, 100])
    expect(stepsOf(0, 100, { labelCount: 3, labelCountForce: true }).values).toEqual([0, 50, 100])
    expect(stepsOf(0, 1).decimals).toBe(1)
    expect(stepsOf(3, 3).values).toEqual([])
  })
  it('writes them as the app wants', () => {
    expect([large(1234), large(-2500000), large(12)]).toEqual(['1.23k', '-2.5m', '12'])
    expect(patterned(1234.5, '#,##0.00 €')).toBe('1,234.50 €')
    expect(patterned(0.256, '#%')).toBe('26%')
    expect(writerOf({ valueFormatter: ['Jan', 'Feb'] })(1)).toBe('Feb')
    expect(writerOf({ valueFormatter: ['Jan', 'Feb'] })(0.5)).toBe('')
    expect(writerOf({}, 1)(1234)).toBe('1,234.0')
    expect(dated(new Date(2027, 0, 5, 9, 7).getTime(), "d MMM yyyy 'at' HH:mm")).toBe('5 Jan 2027 at 09:07')
    expect(digitsOf(10)).toBe(1)
  })
  it('starts and ends where it should, however it moves', () => { for (const name of ['Linear', 'EaseInQuad', 'EaseOutBounce', 'EaseInOutBack', 'EaseOutElastic']) expect([eased(name, 0), eased(name, 1)].map(one => Math.round(one * 1e6) / 1e6 + 0)).toEqual([0, 1]) })
})

it('draws the shapes of the old drawing package', () => {
  expect(pathOf([0, 1, 2, 2, 3, 4, 1])).toBe('M1 2L3 4Z')
  expect(pathOf([4, 0, 0, 10, 0, Math.PI / 2, 1])).toBe('M10 0A10 10 0 0 1 0 10')
  // All the way round.
  expect(pathOf([4, 0, 0, 10, 0, 2 * Math.PI, 1]).match(/A/g)).toHaveLength(2)
})

describe('calls', () => {
  class Real extends EventTarget {
    options: unknown
    added: unknown[] = []
    constructor(options?: unknown) { super(); this.options = options }
    setConfiguration(options: unknown) { this.options = options }
    sdp = ''
    async setLocalDescription({ sdp }: { sdp: string }) { this.sdp = `${sdp}a=candidate:1 1 udp 1 me.local 9 typ host\r\n` }
    async setRemoteDescription({ sdp }: { sdp: string }) { this.added.push(sdp) }
    async addIceCandidate({ candidate }: { candidate: string }) { this.added.push(candidate) }
    get localDescription() { return { sdp: this.sdp } }
  }
  const servers = [{ urls: ['stun:stun.example.com:3478', 'turn:calls.demo.dev:443?transport=tcp'], username: 'a', credential: 'b' }, { urls: 'stun:other.example.com' }]
  it('only go through live servers', () => {
    class One extends Real {}
    const Calls = demoCalls(One, [{ host: 'calls.demo.dev' }] as never)
    expect(new Calls({ iceServers: servers }).options).toEqual({ iceServers: [{ username: 'a', credential: 'b', urls: ['turn:calls.demo.dev:443?transport=tcp'] }] })
  })
  it('go nowhere else without one', () => {
    class One extends Real {}
    const Calls = demoCalls(One, [])
    expect(new Calls({ iceServers: servers }).options).toEqual({ iceServers: [] })
    // Many examples say so.
    expect(new Calls(null).options).toEqual({ iceServers: [] })
  })
  it('reach only this page without one, whatever a server or the app writes', async () => {
    class One extends Real {}
    const call = new (demoCalls(One, []))() as Real, mine = 'candidate:1 1 udp 1 me.local 9 typ host', other = 'candidate:1 1 udp 1 203.0.113.9 9 typ host'
    // Neither its own description nor an event of its own makes an address one of this page.
    await call.setLocalDescription({ sdp: `v=0\r\na=${other}\r\na=x:${other}\r\n` })
    call.dispatchEvent(Object.assign(new Event('icecandidate'), { candidate: { candidate: other } }))
    // For a pattern U+2028 ends a line, for the browser it doesn't.
    await call.setRemoteDescription({ sdp: `v=0\r\na=${other}\r\na=${other} x\u2028\r\na=${mine}\r\n` })
    await call.addIceCandidate({ candidate: other })
    await call.addIceCandidate({ candidate: mine })
    let asked = 0
    await call.addIceCandidate({ get candidate() { return asked++ ? other : '' } })
    expect(call.added).toEqual([`v=0\r\na=${mine}\r\n`, mine, ''])
  })
})
