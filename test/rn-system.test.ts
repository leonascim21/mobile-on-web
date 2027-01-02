import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error Plain JavaScript
import { power, sums } from '../shims/Expo/modules/amplify.js'
// @ts-expect-error Plain JavaScript
import { fromDER, toDER } from '../shims/Expo/modules/signatures.js'
import { standIns } from '../src/expo/modules.ts'

vi.mock('../shims/Expo/react-native/NativeModules', () => ({ provide() {}, silent: (known: object) => known }))

describe('the sums of a password', () => {
  it('raises to a power, also what is below zero', () => {
    expect(power(5n, 3n, 13n)).toBe(8n)
    expect(power(-5n, 3n, 13n)).toBe(5n)
    expect(power(7n, 0n, 13n)).toBe(1n)
  })
  it('comes to the same secret as the server', async () => {
    const source = readFileSync(new URL('../shims/Expo/modules/amplify.js', import.meta.url), 'utf8'), N = BigInt(/0x[0-9A-F]{100,}/.exec(source)![0])
    const [k, x, a, b, u] = [3n, 0x1234n, 0x77aan, 0x99bbn, 0xcdn], verifier = power(2n, x, N), A = power(2n, a, N), B = (k * verifier + power(2n, b, N)) % N
    const hex = (value: bigint) => value.toString(16)
    expect(await sums.computeS({ g: '2', x: hex(x), k: hex(k), a: hex(a), b: hex(B), u: hex(u) })).toBe(hex(power(A * power(verifier, u, N), b, N)))
  })
  it('says what is missing', () => expect(sums.computeModPow({ base: '2' })).rejects.toThrow('Payload is missing `exponent`'))
})

describe('signatures', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  it('go from a browser’s to an iPhone’s and back', () => {
    // Enough of them for numbers that begin with a zero, or look as if they were below it.
    for (let i = 0; i < 300; i++) {
      const data = createHash('sha256').update(String(i)).digest(), plain = new Uint8Array(sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' })), made = toDER(plain)
      expect(verify('sha256', data, { key: publicKey, dsaEncoding: 'der' }, made)).toBe(true)
      expect(fromDER(made)).toEqual(plain)
    }
  })
  it('keeps small numbers', () => {
    const plain = new Uint8Array(64)
    plain[31] = 1
    plain[62] = 200
    expect([...toDER(plain)]).toEqual([48, 8, 2, 1, 1, 2, 3, 0, 200, 0])
    expect(fromDER(toDER(plain))).toEqual(plain)
  })
})

it('keeps the list one row a line', () => {
  const lines = readFileSync(new URL('../shims/Expo/modules/list.json', import.meta.url), 'utf8').trim().split('\n').slice(1, -1).map(line => JSON.parse(line.replace(/,$/, '')))
  expect(lines).toEqual(standIns)
})
