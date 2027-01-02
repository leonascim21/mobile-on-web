// Keys in the forms that programs keep them in: DER and PEM, as PKCS#1, PKCS#8, SPKI or SEC1, and JWK. Here a key is an object with
// its `kind`: rsa (see rsa.js), ec (`curve`, `point`, and `secret` for a private one), or ed25519, ed448, x25519 and x448 (`point` and `secret`).
import { base64, base64url, fromBase64, fromHex, fromNumber, hex, join, random, textOf, toNumber, utf8, view, web } from './bytes'
import { cipher, infoOf, through } from './cipher'
import { deriveNow, hash } from './hash'
import { generate } from './rsa'
import { ed25519, ed448, p256, p384, p521, secp256k1, x25519, x448 } from './noble/curves'

export const curves = { prime256v1: p256, secp384r1: p384, secp521r1: p521, secp256k1 }
export const curveNames = Object.keys(curves)
const jwkCurves = { prime256v1: 'P-256', secp384r1: 'P-384', secp521r1: 'P-521', secp256k1: 'secp256k1' }, other = { secp256r1: 'prime256v1', 'p-256': 'prime256v1', 'p-384': 'secp384r1', 'p-521': 'secp521r1', p256: 'prime256v1', p384: 'secp384r1', p521: 'secp521r1' }
export function curveOf(name) {
  const plain = other[String(name).toLowerCase()] ?? String(name).toLowerCase()
  if (!curves[plain]) throw new Error(`Invalid EC curve name: ${name}`)
  return plain
}
export const edwards = { ed25519, ed448, x25519, x448 }
/** How many bytes a coordinate has on a curve. */
export const widthOf = curve => ({ prime256v1: 32, secp384r1: 48, secp521r1: 66, secp256k1: 32 })[curve]
export const publicOf = (kind, secret, curve) => (kind === 'ec' ? curves[curve].getPublicKey(secret, false) : edwards[kind].getPublicKey(secret))
export const ecKey = (curve, secret) => ({ kind: 'ec', curve, isPrivate: true, secret, point: publicOf('ec', secret, curve) })
export const ecPublic = (curve, bytes) => ({ kind: 'ec', curve, isPrivate: false, point: curves[curve].Point.fromHex(bytes).toBytes(false) })
export const edKey = (kind, secret) => { if (secret.length !== edSize[kind]) throw new Error('Invalid key length'); return { kind, isPrivate: true, secret, point: publicOf(kind, secret) } }
const edSize = { ed25519: 32, ed448: 57, x25519: 32, x448: 56 }
export const edPublic = (kind, point) => { if (point.length !== edSize[kind]) throw new Error('Invalid key length'); return { kind, isPrivate: false, point } }
export const generateEc = curve => ecKey(curve, curves[curve].utils.randomPrivateKey())
export const generateEd = kind => edKey(kind, random(edSize[kind]))
/** What everybody may know of a key. */
export const opened = ({ kind, curve, point, n, e }) => (kind === 'rsa' ? { kind, isPrivate: false, n, e } : { kind, isPrivate: false, point, ...curve ? { curve } : {} })

// DER: a tag, a length, and then the value or more of the same.
export const der = (tag, ...parts) => { const value = join(...parts), { length } = value; return join([tag], length < 128 ? [length] : (size => join([128 + size.length], size))(fromNumber(BigInt(length))), value) }
export const sequence = (...parts) => der(48, ...parts)
export const integer = value => { const bytes = fromNumber(value); return der(2, bytes[0] & 128 ? [0] : [], bytes) }
const bits = bytes => der(3, [0], bytes), nothing = der(5)
/** A name from the tree of names: 1.2.840… */
export const named = text => { const [a, b, ...rest] = text.split('.').map(Number); return der(6, [a * 40 + b], ...rest.map(one => { const made = [one % 128]; while ((one = Math.floor(one / 128))) made.unshift(one % 128 + 128); return made })) }
export function parse(bytes, at = 0) {
  const tag = bytes[at]
  let size = bytes[at + 1], from = at + 2
  if (size > 127) { const count = size - 128; size = Number(toNumber(bytes.subarray(from, from + count))); from += count }
  const end = from + size
  if (!(end <= bytes.length)) throw new Error('Not a key in DER')
  const one = { tag, value: bytes.subarray(from, end), all: bytes.subarray(at, end), end }
  Object.defineProperty(one, 'parts', { get() { const parts = []; for (let next = from; next < end;) { const part = parse(bytes, next); parts.push(part); next = part.end } return parts } })
  return one
}
export const nameFrom = ({ value }) => { const made = []; let number = 0; for (const byte of value) { number = number * 128 + (byte & 127); if (byte < 128) { made.push(number); number = 0 } } const first = Math.min(2, Math.floor(made[0] / 40)); return [first, made[0] - first * 40, ...made.slice(1)].join('.') }
const numberFrom = ({ value }) => toNumber(value)

const ids = { rsa: '1.2.840.113549.1.1.1', ec: '1.2.840.10045.2.1', ed25519: '1.3.101.112', ed448: '1.3.101.113', x25519: '1.3.101.110', x448: '1.3.101.111' }
const curveIds = { prime256v1: '1.2.840.10045.3.1.7', secp384r1: '1.3.132.0.34', secp521r1: '1.3.132.0.35', secp256k1: '1.3.132.0.10' }
const byId = (all, id) => Object.keys(all).find(name => all[name] === id)
const algorithm = key => sequence(named(ids[key.kind]), ...key.kind === 'rsa' ? [nothing] : key.kind === 'ec' ? [named(curveIds[key.curve])] : [])

const rsaPublic = key => sequence(integer(key.n), integer(key.e)), rsaPrivate = ({ n, e, d, p, q, dp, dq, qi }) => sequence(...[0n, n, e, d, p, q, dp, dq, qi].map(integer))
const sec1 = (key, hasCurve) => sequence(integer(1n), der(4, key.secret), ...hasCurve ? [der(160, named(curveIds[key.curve]))] : [], der(161, bits(key.point)))
export const spki = key => sequence(algorithm(key), bits(key.kind === 'rsa' ? rsaPublic(key) : key.point))
const pkcs8 = key => sequence(integer(0n), algorithm(key), der(4, key.kind === 'rsa' ? rsaPrivate(key) : key.kind === 'ec' ? sec1(key) : der(4, key.secret)))

const wrong = why => new Error(why ?? 'Failed to read asymmetric key')
function readAlgorithm({ parts: [id, more] }) {
  const found = nameFrom(id), kind = found === '1.2.840.113549.1.1.10' ? 'rsa' : byId(ids, found)
  if (!kind) throw wrong(`Unsupported key type ${found}`)
  const curve = kind === 'ec' ? byId(curveIds, more.tag === 6 ? nameFrom(more) : '') : undefined
  if (kind === 'ec' && !curve) throw wrong('Unsupported elliptic curve')
  return { kind, curve }
}
const readRsaPublic = ({ parts: [n, e] }) => ({ kind: 'rsa', isPrivate: false, n: numberFrom(n), e: numberFrom(e) })
const readRsa = ({ parts }) => { const [, n, e, d, p, q, dp, dq, qi] = parts.map(numberFrom); return { kind: 'rsa', isPrivate: true, n, e, d, p, q, dp, dq, qi } }
const readSec1 = ({ parts }, curve = byId(curveIds, nameFrom(parts.find(one => one.tag === 160).parts[0]))) => ecKey(curve, fromNumber(numberFrom(parts[1]), widthOf(curve)))
function readSpki({ parts: [about, { value }] }) {
  const { kind, curve } = readAlgorithm(about), bytes = value.subarray(1)
  return kind === 'rsa' ? readRsaPublic(parse(bytes)) : kind === 'ec' ? ecPublic(curve, bytes) : edPublic(kind, bytes.slice())
}
function readPkcs8({ parts: [, about, { value }] }) {
  const { kind, curve } = readAlgorithm(about), inner = parse(value)
  return kind === 'rsa' ? readRsa(inner) : kind === 'ec' ? readSec1(inner, curve) : edKey(kind, inner.value.slice())
}

// A private key behind a password, as PKCS#8 has it.
const prfs = { sha1: '1.2.840.113549.2.7', sha224: '1.2.840.113549.2.8', sha256: '1.2.840.113549.2.9', sha384: '1.2.840.113549.2.10', sha512: '1.2.840.113549.2.11' }
const cipherIds = { 'aes-128-cbc': '2.16.840.1.101.3.4.1.2', 'aes-192-cbc': '2.16.840.1.101.3.4.1.22', 'aes-256-cbc': '2.16.840.1.101.3.4.1.42' }
function locked(bytes, name, password) {
  const info = infoOf(name)
  if (!cipherIds[info?.name]) throw new Error(`Unknown cipher: ${name}`)
  const salt = random(16), iv = random(16), key = deriveNow('sha256', password, salt, 2048, info.keyLength)
  return sequence(sequence(named('1.2.840.113549.1.5.13'), sequence(sequence(named('1.2.840.113549.1.5.12'), sequence(der(4, salt), integer(2048n), sequence(named(prfs.sha256), nothing))), sequence(named(cipherIds[info.name]), der(4, iv)))), der(4, through(cipher(info.name, true, key, iv), bytes)))
}
function unlocked({ parts: [{ parts: [, how] }, { value }] }, password) {
  if (!password) throw Object.assign(wrong('Passphrase required for encrypted key'), { code: 'ERR_MISSING_PASSPHRASE' })
  const [{ parts: [, derived] }, { parts: [id, iv] }] = how.parts, [salt, count, ...more] = derived.parts, prf = more.find(one => one.tag === 48), name = byId(cipherIds, nameFrom(id))
  if (!name) throw wrong('Unsupported cipher of the key')
  return through(cipher(name, false, deriveNow(prf ? byId(prfs, nameFrom(prf.parts[0])) : 'sha1', password, salt.value, Number(numberFrom(count)), infoOf(name).keyLength), iv.value.slice()), value)
}

const lines = (text, width) => text.replace(new RegExp(`.{1,${width}}`, 'g'), '$&\n')
export const pem = (title, bytes) => `-----BEGIN ${title}-----\n${lines(base64(bytes), 64)}-----END ${title}-----\n`
/** The first key, or certificate, in a text. */
function unpem(text, password) {
  const [, title, body] = /-----BEGIN ([^-]+)-----([^]*?)-----END \1-----/.exec(text) ?? []
  if (!title) throw wrong()
  const [, name, iv] = /DEK-Info: *([\w-]+),([\dA-F]+)/i.exec(body) ?? []
  let bytes = fromBase64(body.replace(/^[\w-]+:.*$/gm, ''))
  if (name) {
    // How OpenSSL made a key from a password before.
    if (!password) throw Object.assign(wrong('Passphrase required for encrypted key'), { code: 'ERR_MISSING_PASSPHRASE' })
    const info = infoOf(name), start = fromHex(iv)
    if (!info) throw wrong('Unsupported cipher of the key')
    let key = new Uint8Array(), last = new Uint8Array()
    while (key.length < info.keyLength) { last = hash('md5', last, password, start.subarray(0, 8)); key = join(key, last) }
    bytes = through(cipher(info.name, false, key.slice(0, info.keyLength), start), bytes)
  }
  return { title, bytes }
}
/** The key in a certificate. */
export const certified = ({ parts: [{ parts }] }) => parts.filter(one => one.tag !== 160)[5]

/** Reads a key from text or bytes, in whatever form it is. */
export function readKey(data, password) {
  let bytes = typeof data === 'string' ? utf8(data) : view(data), title
  if (/^\s*(?:[^]{0,2000}?)-----BEGIN /.test(textOf(bytes.subarray(0, 4000)))) ({ title, bytes } = unpem(textOf(bytes), password))
  const all = parse(bytes), { parts } = all
  if (title === 'ENCRYPTED PRIVATE KEY') return readPkcs8(parse(unlocked(all, password)))
  const [first, second] = parts
  if (/CERTIFICATE/.test(title)) return readSpki(certified(all))
  if (first?.tag === 2) return parts.length === 2 ? readRsaPublic(all) : second.tag === 48 ? readPkcs8(all) : second.tag === 4 ? readSec1(all) : readRsa(all)
  if (first?.parts[0]?.tag === 6) return nameFrom(first.parts[0]) === '1.2.840.113549.1.5.13' ? readPkcs8(parse(unlocked(all, password))) : readSpki(all)
  if (first?.tag === 48 && parts.length === 3) return readSpki(certified(all))
  throw wrong()
}
/** Writes one as bytes, or as text in PEM. `form` is pkcs1, pkcs8, spki or sec1. */
export function writeKey(key, form, isPem, cipherName, password) {
  const secret = form !== 'spki' && key.isPrivate
  if (form === 'pkcs1' && key.kind !== 'rsa') throw new Error('Only an RSA key can be written as PKCS#1')
  if (form === 'sec1' && key.kind !== 'ec') throw new Error('Only an EC key can be written as SEC1')
  let bytes = !secret ? (form === 'pkcs1' ? rsaPublic(key) : spki(key)) : form === 'pkcs1' ? rsaPrivate(key) : form === 'sec1' ? sec1(key, true) : pkcs8(key)
  let title = !secret ? (form === 'pkcs1' ? 'RSA PUBLIC KEY' : 'PUBLIC KEY') : form === 'pkcs1' ? 'RSA PRIVATE KEY' : form === 'sec1' ? 'EC PRIVATE KEY' : 'PRIVATE KEY'
  if (secret && cipherName) {
    if (form !== 'pkcs8') {
      const info = infoOf(cipherName), iv = random(16)
      if (!isPem || !info) throw new Error(`Unknown cipher: ${cipherName}`)
      let word = new Uint8Array(), last = new Uint8Array()
      while (word.length < info.keyLength) { last = hash('md5', last, password, iv.subarray(0, 8)); word = join(word, last) }
      const made = base64(through(cipher(info.name, true, word.slice(0, info.keyLength), iv), bytes))
      return `-----BEGIN ${title}-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: ${info.name.toUpperCase()},${hex(iv).toUpperCase()}\n\n${lines(made, 64)}-----END ${title}-----\n`
    }
    bytes = locked(bytes, cipherName, password)
    title = 'ENCRYPTED PRIVATE KEY'
  }
  return isPem ? pem(title, bytes) : bytes
}

const word = value => base64url(fromNumber(value)), jwkEd = { ed25519: 'Ed25519', ed448: 'Ed448', x25519: 'X25519', x448: 'X448' }
export function toJwk(key) {
  if (key.kind === 'rsa') return { kty: 'RSA', n: word(key.n), e: word(key.e), ...key.isPrivate ? Object.fromEntries(['d', 'p', 'q', 'dp', 'dq', 'qi'].map(name => [name, word(key[name])])) : {} }
  const secret = key.isPrivate ? { d: base64url(key.secret) } : {}
  if (key.kind !== 'ec') return { kty: 'OKP', crv: jwkEd[key.kind], x: base64url(key.point), ...secret }
  const width = widthOf(key.curve)
  return { kty: 'EC', crv: jwkCurves[key.curve], x: base64url(key.point.subarray(1, 1 + width)), y: base64url(key.point.subarray(1 + width)), ...secret }
}
export function fromJwk({ kty, crv, d, ...jwk }) {
  const number = name => (jwk[name] === undefined ? undefined : toNumber(fromBase64(jwk[name])))
  if (kty === 'RSA') {
    if (!jwk.n || !jwk.e) throw new Error("JWK RSA key missing required 'n' or 'e' fields")
    return { kind: 'rsa', isPrivate: !!d, n: number('n'), e: number('e'), ...d ? { d: toNumber(fromBase64(d)), ...Object.fromEntries(['p', 'q', 'dp', 'dq', 'qi'].map(name => [name, number(name)])) } : {} }
  }
  if (kty === 'OKP') { const kind = crv?.toLowerCase(); if (!edwards[kind]) throw new Error(`Unsupported OKP curve: ${crv}`); return d ? edKey(kind, fromBase64(d)) : edPublic(kind, fromBase64(jwk.x)) }
  if (kty !== 'EC') throw new Error('Unsupported JWK key type')
  if (!crv || !jwk.x || !jwk.y) throw new Error('JWK EC key missing required fields (crv, x, y)')
  const curve = curveOf(crv), width = widthOf(curve)
  return d ? ecKey(curve, fromNumber(toNumber(fromBase64(d)), width)) : ecPublic(curve, join([4], fromNumber(number('x'), width), fromNumber(number('y'), width)))
}
/** The browser finds the primes of an RSA key quicker, and without holding up the app. */
export async function generateRsa(bits, e = 65537n) {
  if (!web.subtle) return generate(bits, e)
  const made = await web.subtle.generateKey({ name: 'RSA-PSS', modulusLength: bits, publicExponent: fromNumber(e), hash: 'SHA-256' }, true, ['sign', 'verify']).catch(() => undefined)
  return made ? readKey(await web.subtle.exportKey('pkcs8', made.privateKey)) : generate(bits, e)
}
/** What a server needs to make a certificate for a key: PKCS#10, with a name and signed with the key. */
export function request(key, name, hashName, sign) {
  const what = sequence(integer(0n), sequence(der(49, sequence(named('2.5.4.3'), der(12, utf8(name))))), spki(key), der(160))
  const id = key.kind === 'ec' ? { sha1: '1.2.840.10045.4.1', sha256: '1.2.840.10045.4.3.2', sha512: '1.2.840.10045.4.3.4' } : { sha1: '1.2.840.113549.1.1.5', sha256: '1.2.840.113549.1.1.11', sha512: '1.2.840.113549.1.1.13' }
  return pem('CERTIFICATE REQUEST', sequence(what, sequence(named(id[hashName]), ...key.kind === 'ec' ? [] : [nothing]), bits(sign(key, hashName, hash(hashName, what)))))
}
