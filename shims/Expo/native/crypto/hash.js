// Hashes by the names that OpenSSL, and so Node, knows them by.
import { web } from './bytes'
import * as noble from './noble/hashes'

const all = {
  md5: noble.md5, sha1: noble.sha1, sha224: noble.sha224, sha256: noble.sha256, sha384: noble.sha384, sha512: noble.sha512, 'sha512-224': noble.sha512_224, 'sha512-256': noble.sha512_256, 'sha3-224': noble.sha3_224, 'sha3-256': noble.sha3_256, 'sha3-384': noble.sha3_384, 'sha3-512': noble.sha3_512,
  shake128: noble.shake128, shake256: noble.shake256, ripemd160: noble.ripemd160, blake2b512: noble.blake2b, blake2s256: noble.blake2s,
}
const others = { rmd160: 'ripemd160', ripemd: 'ripemd160', 'blake2b-512': 'blake2b512', 'blake2s-256': 'blake2s256', 'shake-128': 'shake128', 'shake-256': 'shake256' }
export const hashNames = Object.keys(all)
export const nameOf = name => { const plain = String(name).toLowerCase().replace(/^rsa-/, '').replace(/^sha2?[-_](?=\d)/, 'sha').replace(/^(sha512)[/_]/, '$1-'); return others[plain] ?? plain }
export function hashOf(name) {
  const found = all[nameOf(name)]
  if (!found) throw new Error(`Unknown hash algorithm: ${name}`)
  return found
}
export const hash = (name, ...parts) => { const one = hashOf(name).create(); for (const part of parts) one.update(part); return one.digest() }
export const hmac = (name, key, ...parts) => { const one = noble.hmac.create(hashOf(name), key); for (const part of parts) one.update(part); return one.digest() }
/** Long enough to be noticed, so it goes in steps when there is time. WebCrypto is quicker, where it is there and knows the hash. */
export async function derive(name, password, salt, count, size) {
  const known = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' }[nameOf(name)]
  if (known && web.subtle && size) {
    const key = await web.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits'])
    return new Uint8Array(await web.subtle.deriveBits({ name: 'PBKDF2', hash: known, salt, iterations: count }, key, size * 8))
  }
  return noble.pbkdf2Async(hashOf(name), password, salt, { c: count, dkLen: size })
}
export const deriveNow = (name, password, salt, count, size) => noble.pbkdf2(hashOf(name), password, salt, { c: count, dkLen: size })
