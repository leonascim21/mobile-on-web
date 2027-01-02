// RSA, on the big numbers of JavaScript. A key has `n` and `e`, and a private one `d`, `p`, `q`, `dp`, `dq` and `qi` too.
import { fromHex, fromNumber, join, random, same, toNumber } from './bytes'
import { hash, hashOf, nameOf } from './hash'

const sizeOf = value => value.toString(2).length
export const bitsOf = key => sizeOf(key.n)
const bytesOf = key => Math.ceil(bitsOf(key) / 8)
export function power(base, exponent, modulus) {
  let made = 1n
  base %= modulus
  for (const bit of exponent.toString(2)) { made = made * made % modulus; if (bit === '1') made = made * base % modulus }
  return made
}
export function inverse(value, modulus) {
  let [a, b, x, y] = [((value % modulus) + modulus) % modulus, modulus, 1n, 0n]
  while (b) { const times = a / b; [a, b, x, y] = [b, a - times * b, y, x - times * y] }
  if (a !== 1n) throw new Error('No inverse')
  return ((x % modulus) + modulus) % modulus
}
export const randomBelow = limit => { const size = sizeOf(limit); for (;;) { const value = toNumber(random(Math.ceil(size / 8))) >> BigInt((8 - size % 8) % 8); if (value < limit) return value } }

const small = (() => { const found = []; for (let n = 3; found.length < 600; n += 2) if (found.every(one => n % one)) found.push(n); return found })()
export function isPrime(value, rounds = 16) {
  if (value < 4n) return value > 1n
  if (!(value & 1n)) return false
  for (const one of small) if (value % BigInt(one) === 0n) return value === BigInt(one)
  let odd = value - 1n, twos = 0
  while (!(odd & 1n)) { odd >>= 1n; twos++ }
  next: for (let round = 0; round < rounds; round++) {
    let made = power(randomBelow(value - 3n) + 2n, odd, value)
    if (made === 1n || made === value - 1n) continue
    for (let i = 1; i < twos; i++) { made = made * made % value; if (made === value - 1n) continue next }
    return false
  }
  return true
}
/** Goes up from a random number. What small primes divide is passed by quickly. */
export function prime(bits, isGood = () => true) {
  for (;;) {
    // The two highest bits are set, so that two of them have all the bits together that a key is to have.
    const start = (toNumber(random(Math.ceil(bits / 8))) & ((1n << BigInt(bits)) - 1n)) | (bits > 2 ? 3n << BigInt(bits - 2) : 1n << BigInt(bits - 1)) | 1n
    const rest = small.map(one => Number(start % BigInt(one)))
    for (let step = 0; step < bits * 8; step += 2) {
      const value = start + BigInt(step)
      if (bits > 32 && small.some((one, index) => (rest[index] + step) % one === 0)) continue
      if (sizeOf(value) !== bits) break
      if (isGood(value) && isPrime(value, bits > 1000 ? 4 : 16)) return value
    }
  }
}
export function keyFrom(p, q, e) {
  if (p < q) [p, q] = [q, p]
  const d = inverse(e, (p - 1n) * (q - 1n))
  return { kind: 'rsa', isPrivate: true, n: p * q, e, d, p, q, dp: d % (p - 1n), dq: d % (q - 1n), qi: inverse(q, p) }
}
export function generate(bits, e = 65537n) {
  const isGood = value => (value - 1n) % e !== 0n, p = prime(Math.ceil(bits / 2), isGood)
  let q
  do q = prime(Math.floor(bits / 2), isGood); while (q === p)
  return keyFrom(p, q, e)
}

const open = (key, value) => power(value, key.e, key.n)
function close(key, value) {
  if (!key.p || !key.qi) return power(value, key.d, key.n)
  const a = power(value, key.dp, key.p), b = power(value, key.dq, key.q)
  return b + key.q * ((((a - b) * key.qi) % key.p + key.p) % key.p)
}
const run = (work, key, bytes) => { const value = toNumber(bytes); if (value >= key.n) throw new Error('data too large for modulus'); return fromNumber(work(key, value), bytesOf(key)) }
export const withPublic = (key, bytes) => run(open, key, bytes)
export const withPrivate = (key, bytes) => { if (!key.d) throw new Error('not a private key'); return run(close, key, bytes) }

const mask = (name, seed, size) => { const parts = []; for (let i = 0, made = 0; made < size; i++) { const part = hash(name, seed, fromNumber(BigInt(i), 4)); parts.push(part); made += part.length } return join(...parts).subarray(0, size) }
const mix = (a, b) => a.map((byte, index) => byte ^ b[index])

/** Fills data up to the size of the key. `kind` is pkcs1, sign, oaep or none. */
export function fill(size, data, kind, { name = 'sha1', maskName = name, label = new Uint8Array() } = {}) {
  if (kind === 'none') { if (data.length !== size) throw new Error(data.length > size ? 'data too large for key size' : 'data too small for key size'); return data }
  if (kind === 'oaep') {
    const length = hashOf(name).outputLen, room = size - 2 * length - 2
    if (data.length > room) throw new Error('data too large for key size')
    const seed = random(length), part = join(hash(name, label), new Uint8Array(room - data.length), [1], data), hidden = mix(part, mask(maskName, seed, part.length))
    return join([0], mix(seed, mask(maskName, hidden, length)), hidden)
  }
  const room = size - 3 - data.length
  if (room < 8) throw new Error(kind === 'sign' ? 'digest too big for rsa key' : 'data too large for key size')
  return join([0, kind === 'sign' ? 1 : 2], kind === 'sign' ? new Uint8Array(room).fill(255) : random(room).map(byte => byte || 1), [0], data)
}
export function unfill(bytes, kind, { name = 'sha1', maskName = name, label = new Uint8Array() } = {}) {
  const wrong = () => new Error('RSA decryption failed')
  if (kind === 'none') return bytes
  if (kind === 'oaep') {
    const length = hashOf(name).outputLen, hidden = bytes.subarray(1 + length), seed = mix(bytes.subarray(1, 1 + length), mask(maskName, hidden, length)), part = mix(hidden, mask(maskName, seed, hidden.length))
    let at = length
    while (part[at] === 0) at++
    if (bytes[0] || part[at] !== 1 || !same(part.subarray(0, length), hash(name, label))) throw wrong()
    return part.slice(at + 1)
  }
  const at = bytes.indexOf(0, 2)
  if (bytes[0] || bytes[1] !== (kind === 'sign' ? 1 : 2) || at < 10 || (kind === 'sign' && bytes.subarray(2, at).some(byte => byte !== 255))) throw wrong()
  return bytes.slice(at + 1)
}
export const encrypt = (key, data, kind, how) => withPublic(key, fill(bytesOf(key), data, kind, how))
export const decrypt = (key, data, kind, how) => { if (data.length !== bytesOf(key)) throw new Error('RSA decryption failed'); return unfill(withPrivate(key, data), kind, how) }

// What goes in front of a hash in a signature, to say which one it is.
const fronts = { md5: '3020300c06082a864886f70d020505000410', sha1: '3021300906052b0e03021a05000414', ripemd160: '3021300906052b2403020105000414', ...Object.fromEntries([['sha224', '04', 28], ['sha256', '01', 32], ['sha384', '02', 48], ['sha512', '03', 64], ['sha512-224', '05', 28], ['sha512-256', '06', 32], ['sha3-224', '07', 28], ['sha3-256', '08', 32], ['sha3-384', '09', 48], ['sha3-512', '0a', 64]].map(([name, id, size]) => [name, `30${(size + 17).toString(16)}300d0609608648016503040${id.length > 1 ? id.padStart(3, '2') : id}050004${size.toString(16)}`])) }
export const signHash = (key, name, digest) => withPrivate(key, fill(bytesOf(key), join(fromHex(fronts[nameOf(name)]), digest), 'sign'))
export function verifyHash(key, name, digest, signature) {
  if (signature.length !== bytesOf(key) || toNumber(signature) >= key.n) return false
  try { return same(withPublic(key, signature), fill(bytesOf(key), join(fromHex(fronts[nameOf(name)]), digest), 'sign')) } catch { return false }
}
/** Node's numbers for a length of the salt: -1 is that of the hash, and -2 as long as it can be, or whatever it is when looking. */
export function signPss(key, name, digest, salt = -2) {
  const bits = bitsOf(key) - 1, size = Math.ceil(bits / 8), most = size - digest.length - 2, length = salt === -1 ? digest.length : salt < 0 ? most : salt
  if (length > most || length < 0) throw new Error('data too large for key size')
  const grains = random(length), made = hash(name, new Uint8Array(8), digest, grains), part = join(new Uint8Array(size - length - digest.length - 2), [1], grains), hidden = mix(part, mask(name, made, part.length))
  hidden[0] &= 255 >> (8 * size - bits)
  return withPrivate(key, fromNumber(toNumber(join(hidden, made, [188])), bytesOf(key)))
}
export function verifyPss(key, name, digest, signature, salt = -2) {
  const bits = bitsOf(key) - 1, size = Math.ceil(bits / 8), h = digest.length
  if (signature.length !== bytesOf(key) || toNumber(signature) >= key.n) return false
  const all = withPublic(key, signature), bytes = all.subarray(all.length - size)
  if (bytes[size - 1] !== 188 || size < h + 2 || bytes[0] & ~(255 >> (8 * size - bits)) & 255) return false
  const hidden = bytes.subarray(0, size - h - 1), made = bytes.subarray(size - h - 1, size - 1), part = mix(hidden, mask(name, made, hidden.length))
  part[0] &= 255 >> (8 * size - bits)
  const at = part.findIndex(byte => byte !== 0)
  if (part[at] !== 1) return false
  const grains = part.subarray(at + 1)
  if (salt >= 0 ? grains.length !== salt : salt === -1 && grains.length !== h) return false
  return same(made, hash(name, new Uint8Array(8), digest, grains))
}
