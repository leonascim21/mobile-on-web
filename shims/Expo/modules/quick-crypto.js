// The native half of react-native-quick-crypto, which is Node's cryptography by OpenSSL. Everything is worked out in JavaScript here, as
// much of it has to be there at once, and a browser takes its time.
import { base64, base64url, binary, fromBase64, fromBinary, fromHex, fromNumber, hex, join, own, random, same, textOf, toNumber, utf8, view } from '../native/crypto/bytes'
import { certificate } from '../native/crypto/certificate'
import { cipher, cipherNames, infoOf } from '../native/crypto/cipher'
import { derive, deriveNow, hash, hashNames, hashOf, hmac } from '../native/crypto/hash'
import { curveNames, curveOf, curves, ecKey, ecPublic, edKey, edPublic, fromJwk, generateEc, generateEd, generateRsa, opened, readKey, spki, toJwk, widthOf, writeKey } from '../native/crypto/keys'
import * as noble from '../native/crypto/noble/hashes'
import { bitsOf, decrypt, encrypt, fill, generate, isPrime, power, prime, randomBelow, unfill, withPrivate, withPublic } from '../native/crypto/rsa'
import { isWhole, shared, sign, signWhole, verify, verifyWhole } from '../native/crypto/sign'
import './crypto'
import { provideHybrids } from './nitro'

export const bytesOf = data => (typeof data === 'string' ? utf8(data) : data === undefined ? undefined : view(data))
/** What takes long is done once whatever the app does now is through. */
export const later = work => new Promise(done => setTimeout(done)).then(work)
const missing = what => () => { throw new Error(`${what} doesn’t work in the web demo`) }
/** For something that has two versions, one of them with a promise. */
const both = (name, work) => ({ [`${name}Sync`]: work, [name]: (...told) => later(() => work(...told)) })

const forms = ['pkcs1', 'pkcs8', 'spki', 'sec1'], [SECRET, PUBLIC, PRIVATE] = [0, 1, 2], isPem = format => format === 1
const jwkOf = ({ kind, value }) => (kind === SECRET ? { kty: 'oct', k: base64url(value) } : toJwk(kind === PUBLIC ? opened(value) : value))
export class KeyHandle {
  set(kind, value) { this.kind = kind; this.value = value; return true }
  get asymmetric() { if (!this.value || this.kind === SECRET) throw new Error('Invalid asymmetric key'); return this.value }
  init(kind, data, format, type, passphrase) {
    const bytes = bytesOf(data)
    if (kind === SECRET) return this.set(kind, bytes.slice())
    const raw = { 32: 'x25519', 56: 'x448', 57: 'ed448' }[bytes.length]
    if (format === undefined && type === undefined && raw) return this.set(kind, kind === PRIVATE ? edKey(raw, bytes.slice()) : edPublic(raw, bytes.slice()))
    const key = readKey(bytes, bytesOf(passphrase))
    if (kind === PRIVATE && !key.isPrivate) return false
    return this.set(kind, kind === PUBLIC ? opened(key) : key)
  }
  initJwk(jwk) {
    if (jwk.kty === 'oct') { this.set(SECRET, fromBase64(jwk.k)); return SECRET }
    const key = fromJwk(jwk), kind = key.isPrivate ? PRIVATE : PUBLIC
    this.set(kind, key)
    return kind
  }
  initECRaw(curve, data) { return this.set(PUBLIC, ecPublic(curveOf(curve), bytesOf(data).slice())) }
  initRawPublic(type, data, curve) { return type === 'ec' ? this.initECRaw(curve, data) : this.set(PUBLIC, edPublic(type, bytesOf(data).slice())) }
  initRawPrivate(type, data, curve) {
    const bytes = bytesOf(data).slice()
    if (type !== 'ec') return this.set(PRIVATE, edKey(type, bytes))
    if (bytes.length !== widthOf(curveOf(curve))) throw new Error('Invalid EC private key length')
    return this.set(PRIVATE, ecKey(curveOf(curve), bytes))
  }
  initPqcRaw = missing('Post-quantum cryptography')
  initRawSeed = missing('Post-quantum cryptography')
  exportKey(format, type, cipherName, passphrase) {
    if (this.kind === SECRET) return own(this.value)
    const key = this.asymmetric
    if (format === undefined && type === undefined) { if (key.kind !== 'rsa' && key.kind !== 'ec') return own(this.kind === PUBLIC ? key.point : key.secret); if (key.kind === 'ec' && this.kind === PUBLIC) return own(key.point) }
    const made = writeKey(key, forms[type ?? (this.kind === PUBLIC ? 2 : 1)], isPem(format), cipherName, bytesOf(passphrase))
    return own(typeof made === 'string' ? utf8(made) : made)
  }
  exportJwk(jwk) { return { ...jwk, ...jwkOf(this) } }
  exportRawPublic() { const key = this.asymmetric; if (!key.point || key.kind === 'ec') throw new Error('The key type does not support raw public key export'); return own(key.point) }
  exportRawPrivate() { const key = this.asymmetric; if (this.kind !== PRIVATE) throw new Error('Raw private key export requires a private key'); if (!key.secret || key.kind === 'ec') throw new Error('The key type does not support raw private key export'); return own(key.secret) }
  exportRawSeed() { throw new Error('The key type does not support raw seed export') }
  exportECPublicRaw(isShort) { const key = this.asymmetric; if (key.kind !== 'ec') throw new Error('Key is not an EC key'); return own(curves[key.curve].Point.fromHex(key.point).toBytes(isShort)) }
  exportECPrivateRaw() { const key = this.asymmetric; if (key.kind !== 'ec' || this.kind !== PRIVATE) throw new Error('EC raw private key export requires a private key'); return own(key.secret) }
  getAsymmetricKeyType() { return this.asymmetric.kind }
  keyDetail() { const { kind, n, e, curve } = this.asymmetric; return kind === 'rsa' ? { modulusLength: bitsOf({ n }), publicExponent: Number(e) } : kind === 'ec' ? { namedCurve: curve } : {} }
  keyEquals(other) { return this.kind === other.kind && JSON.stringify(jwkOf(this)) === JSON.stringify(jwkOf(other)) }
  getSymmetricKeySize() { return this.value.length }
  checkEcKeyData() { return this.value?.kind === 'ec' }
}

/** A pair of keys, which comes as SPKI and PKCS#8. `make` gives the private one. */
class Pair {
  constructor(now, soon) { this.now = now; this.soon = soon }
  generateKeyPairSync() { this.key = this.now(this) }
  async generateKeyPair() { this.key = await later(() => (this.soon ?? this.now)(this)) }
  setCurve(name) { this.curve = name }
  setModulusLength(bits) { this.bits = bits } setPublicExponent(data) { this.exponent = toNumber(bytesOf(data)) } setHashAlgorithm() {}
  get made() { if (!this.key) throw new Error('Keypair not initialized'); return this.key }
  getPublicKey() { return own(spki(this.made)) } getPrivateKey() { return own(writeKey(this.made, 'pkcs8')) }
  getSupportedCurves() { return curveNames }
  importKey(_, data) { this.key = readKey(bytesOf(data)); return { extractable: true } } exportKey() { return this.getPrivateKey() }
}
const ecPair = () => {
  const pair = new Pair(one => generateEc(curveOf(one.curve)))
  // WebCrypto has both numbers of a signature after each other.
  return Object.assign(pair, { sign: (data, name) => own(sign(pair.made, name, hash(name, bytesOf(data)), { isPlain: true })), verify: (data, signature, name) => verify(pair.made, name, hash(name, bytesOf(data)), bytesOf(signature), { isPlain: true }) })
}
const edPair = () => {
  const pair = new Pair(one => generateEd(one.curve.toLowerCase())), kind = () => pair.curve.toLowerCase()
  const signing = key => (key ? edKey(kind(), bytesOf(key)) : pair.made)
  return Object.assign(pair, {
    diffieHellman: (secret, point) => own(shared({ kind: kind(), secret: bytesOf(secret) }, bytesOf(point))),
    ...both('sign', (data, key) => own(signWhole(signing(key), bytesOf(data)))), ...both('verify', (signature, data, key) => verifyWhole(key ? edPublic(kind(), bytesOf(key)) : pair.made, bytesOf(data), bytesOf(signature))),
  })
}

const paddings = { 1: 'pkcs1', 3: 'none', 4: 'oaep' }
export const padding = number => { if (!paddings[number]) throw new Error(`Unsupported padding mode: ${number}`); return paddings[number] }
export const oaep = (name, label) => ({ name, ...label ? { label: bytesOf(label) } : {} })
export const opaque = work => { try { return own(work()) } catch { throw new Error('RSA decryption failed') } }
const toPrivate = (handle, data, number, name, label) => opaque(() => decrypt(handle.asymmetric, bytesOf(data), padding(number), oaep(name, label)))

export const rsaCipher = {
  encrypt: (handle, data, number, name, label) => own(encrypt(handle.asymmetric, bytesOf(data), padding(number), oaep(name, label))), decrypt: toPrivate, privateDecrypt: toPrivate,
  privateEncrypt: (handle, data, number) => { const key = handle.asymmetric; return own(withPrivate(key, fill(Math.ceil(bitsOf(key) / 8), bytesOf(data), number === 3 ? 'none' : 'sign'))) },
  publicDecrypt: (handle, data, number) => opaque(() => unfill(withPublic(handle.asymmetric, bytesOf(data)), number === 3 ? 'none' : 'sign')),
}

export const signing = (key, name, data, number, salt, encoding, context) => {
  if (isWhole(key)) return own(signWhole(key, data, bytesOf(context)))
  if (context) throw new Error('Context parameter is unsupported')
  // Without a name OpenSSL takes what it thinks is best.
  const hashName = name || 'sha256'
  return own(sign(key, hashName, hash(hashName, data), { isPss: number === 6, salt, isPlain: encoding === 1 }))
}
export const verifying = (key, name, data, signature, number, salt, encoding, context) => (isWhole(key) ? verifyWhole(key, data, bytesOf(signature), bytesOf(context)) : verify(key, name || 'sha256', hash(name || 'sha256', data), bytesOf(signature), { isPss: number === 6, salt, isPlain: encoding === 1 }))
export const collected = more => () => {
  let all = [], name
  return { init(algorithm) { if (algorithm) hashOf(algorithm); name = algorithm; all = [] }, update(data) { all.push(bytesOf(data).slice()) }, ...more(() => [name, join(...all)]) }
}

const isLong = name => /^shake/i.test(name)
export const hashing = (made, name, size) => ({
  createHash(algorithm, length) { name = algorithm; size = length; made = isLong(name) ? hashOf(name).create({ dkLen: size ?? hashOf(name).outputLen }) : hashOf(name).create() },
  update(data) { made.update(bytesOf(data)) },
  // Asked again, it still has the answer.
  digest: () => { if (!isLong(name) && size !== undefined && size !== made.outputLen) throw new Error('Unsupported state or digest length'); return own(made.clone().digest()) },
  copy: length => (isLong(name) && length !== undefined && length !== made.outputLen ? hashing(Object.assign(made.clone(), { outputLen: length }), name, length) : hashing(made.clone(), name, length ?? size)),
  getSupportedHashAlgorithms: () => hashNames.flatMap(one => [`RSA-${one.toUpperCase()}`, one]).sort(), getOpenSSLVersion: () => 'OpenSSL 3.6.0',
})
const hkdf = (name, key, salt, info, size, mode) => {
  const one = hashOf(name), known = mode === 'expand' ? bytesOf(key) : noble.extract(one, bytesOf(key), bytesOf(salt))
  return own(mode === 'extract' ? known : noble.expand(one, known, bytesOf(info), size))
}
const scrypt = (password, salt, N, r, p, most, size) => own(noble.scrypt(bytesOf(password), bytesOf(salt), { N, r, p, dkLen: size, maxmem: Math.max(most, 128 * r * (N + p)) + 1024 }))
const argon2 = (name, message, nonce, parallelism, size, memory, passes, version, secret, more) => own(noble[name.toLowerCase()](bytesOf(message), bytesOf(nonce), { p: parallelism, dkLen: size, m: memory, t: passes, version, key: bytesOf(secret), personalization: bytesOf(more) }))

export function ciphering({ isCipher, cipherType, cipherKey, iv, authTagLen }) {
  const start = () => cipher(cipherType, isCipher, bytesOf(cipherKey).slice(), bytesOf(iv), authTagLen), info = infoOf(cipherType)
  let one = start(), isDone, hasData
  const check = () => { if (isDone) throw new Error('Unsupported state or unable to authenticate data') }
  return {
    setArgs() {}, getSupportedCiphers: () => cipherNames, getCipherInfo,
    update(data) { check(); hasData = true; return own(one.update(bytesOf(data))) }, final() { check(); isDone = true; return own(one.final()) },
    setAAD(data) { if (!one.extra || hasData) throw new Error('setAAD must be called before update'); one.extra(bytesOf(data)); return true },
    setAutoPadding(isOn) { one.padding?.(isOn); return true },
    setAuthTag(tag) { if (isCipher) throw new Error('setAuthTag can only be called during decryption.'); if (!one.extra) throw new Error('setAuthTag is not supported for the current cipher mode.'); const bytes = bytesOf(tag); if (info.mode === 'gcm' && ![4, 8, 12, 13, 14, 15, 16].includes(bytes.length)) throw new Error(`Invalid authentication tag length: ${bytes.length}`); one.tag = bytes; return true },
    getAuthTag() { if (!isCipher) throw new Error('getAuthTag can only be called during encryption.'); if (!one.tag) throw new Error('getAuthTag is not supported for the current cipher mode.'); return own(one.tag) },
  }
}
function getCipherInfo(name, keyLength, ivLength) {
  const info = infoOf(name)
  if (!info || (keyLength !== undefined && keyLength !== info.keyLength)) return undefined
  if (ivLength === undefined) return info
  const fits = info.mode === 'ccm' ? ivLength >= 7 && ivLength <= 13 : info.mode === 'gcm' ? ivLength > 0 : ivLength === (info.ivLength ?? 0)
  return fits ? { ...info, ivLength } : undefined
}

function ecdh() {
  let curve, key
  const need = () => { if (!key) throw new Error('ECDH: no key set'); return key }
  const toPoint = (name, data) => { try { return curves[name].Point.fromHex(bytesOf(data)) } catch { throw new Error('ECDH: peer public key is malformed') } }
  return {
    init(name) { curve = curveOf(name) }, generateKeys() { key = generateEc(curve); return own(key.point) },
    computeSecret(other) { if (!need().secret) throw new Error('ECDH: private key not set'); return own(shared(key, toPoint(curve, other).toBytes(false))) },
    getPrivateKey() { if (!need().secret) throw new Error('ECDH: no private key available'); return own(key.secret) }, setPrivateKey(data) { key = ecKey(curve, fromNumber(toNumber(bytesOf(data)), widthOf(curve))) },
    getPublicKey: () => own(need().point), setPublicKey(data) { key = { ...ecPublic(curve, bytesOf(data)), ...key?.secret ? { secret: key.secret } : {} } },
    convertKey(data, name, format) { const point = toPoint(curveOf(name), data), made = point.toBytes(format === 2); if (format === 6) made[0] = 6 + (made.at(-1) & 1); return own(made) },
  }
}
function diffieHellman() {
  let p, g, secret, open
  const size = () => fromNumber(p).length, write = value => own(fromNumber(value))
  return {
    init(prime, generator) { p = toNumber(bytesOf(prime)); g = toNumber(bytesOf(generator)) },
    initWithSize(bits, generator) { if (bits < 2048) throw new Error('DiffieHellman: prime length must be at least 2048 bits'); g = BigInt(generator); p = prime(bits, value => isPrime((value - 1n) / 2n, 1)) },
    generateKeys() { secret ??= randomBelow(p - 3n) + 2n; open = power(g, secret, p); return write(open) },
    computeSecret(other) { const value = toNumber(bytesOf(other)); if (value <= 1n || value >= p - 1n) throw new Error('DiffieHellman: invalid peer public key'); if (!secret) throw new Error('DiffieHellman: private key not set'); return own(fromNumber(power(value, secret, p), size())) },
    getPrime: () => write(p), getGenerator: () => write(g), getPublicKey() { if (!open) throw new Error('DiffieHellman: no public key'); return write(open) }, getPrivateKey() { if (!secret) throw new Error('DiffieHellman: no private key'); return write(secret) },
    setPublicKey(data) { open = toNumber(bytesOf(data)) }, setPrivateKey(data) { secret = toNumber(bytesOf(data)); open ??= power(g, secret, p) }, getVerifyError: () => (isPrime(p, 4) ? isPrime((p - 1n) / 2n, 4) ? 0 : 2 : 1),
  }
}
function findPrime(bits, isSafe, add, rem) {
  const by = add && toNumber(bytesOf(add)), rest = rem ? toNumber(bytesOf(rem)) : isSafe ? 3n : 1n
  return own(fromNumber(prime(bits, value => (!by || value % by === rest) && (!isSafe || isPrime((value - 1n) / 2n, 2)))))
}

function blake3() {
  const make = (how, start = () => noble.blake3.create(how)) => { let one = start(); return {
    initHash() { how = {}; one = start() }, initKeyed(key) { how = { key: bytesOf(key).slice() }; one = start() }, initDeriveKey(context) { how = { context: utf8(context) }; one = start() },
    update(data) { one.update(bytesOf(data)) }, digest: size => own(size === undefined ? one.clone().digest() : one.clone().xof(size)), reset() { one = start() }, copy() { const other = make(how); other.set(one.clone()); return other }, set(made) { one = made }, getVersion: () => '1.8.2',
  } }
  return make({})
}
function kmac() {
  let one
  return { createKmac(name, key, size, more) { one = (/128/.test(name) ? noble.kmac128 : noble.kmac256).create(bytesOf(key), { dkLen: size, ...more ? { personalization: bytesOf(more) } : {} }) }, update(data) { one.update(bytesOf(data)) }, digest: () => own(one.digest()) }
}

function x509() {
  let one
  const text = name => () => one[name]
  return {
    init(data) { one = certificate(bytesOf(data)) }, get certificate() { return one },
    ...Object.fromEntries(Object.entries({ subject: 'subject', subjectAltName: 'subjectAltName', issuer: 'issuer', infoAccess: 'infoAccess', validFrom: 'validFrom', validTo: 'validTo', validFromDate: 'start', validToDate: 'end', signatureAlgorithm: 'signature', signatureAlgorithmOid: 'signatureId', serialNumber: 'serial', pem: 'pem', keyUsage: 'uses', ca: 'isAuthority' }).map(([name, from]) => [name, text(from)])),
    fingerprint: () => one.print('sha1'), fingerprint256: () => one.print('sha256'), fingerprint512: () => one.print('sha512'), raw: () => own(one.raw), publicKey() { const key = new KeyHandle(); key.set(PUBLIC, one.key); return key },
    checkIssued: other => one.isFrom(other.certificate), checkPrivateKey: key => one.isFor(key.asymmetric), verify: key => one.isSignedBy(key.asymmetric), checkHost: name => one.hostFor(name), checkEmail: address => one.mailFor(address), checkIP: address => one.addressFor(address),
  }
}

const encodings = { hex: [fromHex, hex], base64: [fromBase64, base64], base64url: [fromBase64, base64url], utf8: [utf8, textOf], 'utf-8': [utf8, textOf], latin1: [fromBinary, binary], binary: [fromBinary, binary], ascii: [fromBinary, bytes => binary(bytes.map(byte => byte & 127))] }
const none = (name, what) => ({ [name]: () => Object.fromEntries(['generateKeyPair', 'generateKeyPairSync', 'setVariant', 'setPublicKey', 'setPrivateKey', 'verifySpkac', 'exportPublicKey', 'exportChallenge', 'setPrimeLength', 'setPrime', 'setGenerator', 'setModulusLength', 'setDivisorLength'].map(one => [one, missing(what)])) })
provideHybrids({
  Hash: () => hashing(), Hmac() { let name, key, all; return { createHmac(algorithm, data) { hashOf(algorithm); name = algorithm; key = bytesOf(data).slice(); all = [] }, update(data) { all.push(bytesOf(data).slice()) }, digest: () => own(hmac(name, key, ...all)) } },
  Pbkdf2: () => ({ pbkdf2: async (password, salt, count, size, name) => own(await derive(name, bytesOf(password), bytesOf(salt), count, size)), pbkdf2Sync: (password, salt, count, size, name) => own(deriveNow(name, bytesOf(password), bytesOf(salt), count, size)) }),
  Hkdf: () => both('deriveKey', hkdf), Scrypt: () => both('deriveKey', scrypt), Argon2: () => both('hash', argon2), Blake3: blake3, Kmac: kmac,
  TurboShake: () => ({
    turboShake: (name, domain, size, data) => later(() => own((/128/.test(name) ? noble.turboshake128 : noble.turboshake256)(bytesOf(data), { dkLen: size, D: domain }))),
    kangarooTwelve: (name, size, data, more) => later(() => { if (!/128/.test(name)) missing('KT256')(); return own(noble.k12(bytesOf(data), { dkLen: size, ...more ? { personalization: bytesOf(more) } : {} })) }),
  }),
  Random: () => both('randomFill', (data, from, size) => { const bytes = view(data); bytes.set(random(size), from); return data }), Prime: () => ({ ...both('generatePrime', findPrime), ...both('checkPrime', (data, checks) => isPrime(toNumber(bytesOf(data)), checks || 16)) }),
  Utils: () => ({ timingSafeEqual: (a, b) => same(bytesOf(a), bytesOf(b)), stringToBuffer: (text, name) => own(encodings[name][0](text)), bufferToString: (data, name, from = 0, to = data.byteLength) => encodings[name][1](bytesOf(data).subarray(from, to)) }),
  Cipher: () => ({ getSupportedCiphers: () => cipherNames, getCipherInfo }), CipherFactory: () => ({ createCipher: ciphering }),
  KeyObjectHandle: () => new KeyHandle(), EcKeyPair: ecPair, EdKeyPair: edPair, RsaKeyPair: () => new Pair(one => generate(one.bits, one.exponent), one => generateRsa(one.bits, one.exponent)),
  RsaCipher: () => rsaCipher,
  SignHandle: collected(all => ({ sign: (handle, ...how) => signing(handle.asymmetric, ...all(), ...how), signOneShot: (name, data, handle, ...how) => later(() => signing(handle.asymmetric, name, bytesOf(data), ...how)) })),
  VerifyHandle: collected(all => ({ verify: (handle, ...how) => verifying(handle.asymmetric, ...all(), ...how), verifyOneShot: (name, data, handle, ...how) => later(() => verifying(handle.asymmetric, name, bytesOf(data), ...how)) })),
  ECDH: ecdh, DiffieHellman: diffieHellman, X509CertificateHandle: x509,
  ...none('DhKeyPair', 'A pair of DH keys'), ...none('DsaKeyPair', 'DSA'), ...none('MlDsaKeyPair', 'Post-quantum cryptography'), ...none('MlKemKeyPair', 'Post-quantum cryptography'), ...none('SlhDsaKeyPair', 'Post-quantum cryptography'), ...none('Certificate', 'SPKAC'),
})
