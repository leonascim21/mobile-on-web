// The native half of react-native-quick-crypto until version 1, which put all of it in one object.
import { base64url, join, own, random } from '../native/crypto/bytes'
import { infoOf } from '../native/crypto/cipher'
import { derive, deriveNow, hash, hashOf, hmac } from '../native/crypto/hash'
import { curveOf, generateEc, generateRsa } from '../native/crypto/keys'
import { generate } from '../native/crypto/rsa'
import { provide } from '../react-native/NativeModules'
import { KeyHandle, bytesOf, ciphering, collected, hashing, later, rsaCipher, signing, verifying } from './quick-crypto'

const PEM = 1, [PUBLIC, PRIVATE] = [1, 2]
class Handle extends KeyHandle {
  /** Text comes as text here, and the public half of a key has to be asked for. */
  export(format, type, cipherName, passphrase) { const made = this.exportKey(format ?? 0, type, cipherName, passphrase); return format === PEM && this.kind !== 0 ? new TextDecoder().decode(made) : made }
  exportJwk(jwk, isPss) { return this.kind === 0 ? { ...jwk, kty: 'oct', k: base64url(this.value) } : super.exportJwk(jwk, isPss) }
  keyDetail() { return this.kind === 0 ? { length: this.value.length * 8 } : super.keyDetail() }
}
const handleOf = (kind, key) => { const handle = new Handle(); handle.set(kind, key); return handle }
const read = (kind, data, format, type, passphrase) => { const handle = new Handle(); handle.init(kind, data, format, type, passphrase); return handle }
const withKey = (kind, work) => (data, format, type, passphrase, ...told) => work(read(kind, data, format, type, passphrase), ...told)
const signer = all => ({ sign: withKey(PRIVATE, (handle, ...how) => signing(handle.asymmetric, ...all(), ...how)), verify: withKey(PUBLIC, (handle, ...how) => verifying(handle.asymmetric, ...all(), ...how)) })

/** From a password, as the package’s `createCipher` does it. */
function fromPassword(name, password) {
  const { keyLength, ivLength = 0 } = infoOf(name) ?? {}
  let all = new Uint8Array(), last = new Uint8Array()
  while (all.length < keyLength + ivLength) { last = hash('md5', last, password); all = join(all, last) }
  return { cipherKey: all.slice(0, keyLength), iv: all.slice(keyLength, keyLength + ivLength) }
}
const makeCipher = isCipher => ({ cipher_type: type, cipher_key: key, iv, auth_tag_len: authTagLen }) => {
  const one = ciphering({ isCipher, cipherType: type, authTagLen, ...iv === undefined || iv === null ? infoOf(type)?.ivLength ? fromPassword(type, bytesOf(key)) : { cipherKey: key, iv: new Uint8Array() } : { cipherKey: key, iv } })
  return { ...one, setAAD({ data }) { one.setAAD(data); return this } }
}

const RSA = 0, PSS = 1, EC = 4
const wanted = (kind, told) => { if (kind === RSA) return [told.slice(0, 2), told.slice(2)]; if (kind === PSS) return [told.slice(0, 2), told.slice(5)]; if (kind === EC) return [told.slice(0, 1), told.slice(2)]; throw new Error('This kind of key doesn’t work in the web demo') }
const pairOf = (key, [publicFormat, publicType, privateFormat, privateType, cipherName, passphrase]) => {
  const open = handleOf(PUBLIC, key), secret = handleOf(PRIVATE, key)
  return [undefined, publicFormat === undefined ? open : open.export(publicFormat, publicType), privateFormat === undefined ? secret : secret.export(privateFormat, privateType, cipherName, passphrase)]
}

const modes = ['ctr', 'cbc', 'gcm']
const webcrypto = {
  createKeyObjectHandle: () => new Handle(), generateSecretKeySync: bits => handleOf(0, random(Math.ceil(bits / 8))), generateSecretKey: async bits => webcrypto.generateSecretKeySync(bits),
  aesCipher: (isBack, handle, data, variant, iv, size, tag, more) => later(() => {
    const mode = modes[Math.floor(variant / 3)], one = ciphering({ isCipher: !isBack, cipherType: `aes-${128 + (variant % 3) * 64}-${mode}`, cipherKey: handle.value, iv, authTagLen: mode === 'gcm' ? size ?? tag.byteLength : undefined })
    if (mode === 'gcm') { if (more?.byteLength) one.setAAD(more); if (isBack) one.setAuthTag(tag) }
    const made = [one.update(data), one.final()]
    return own(join(...[...made, ...mode === 'gcm' && !isBack ? [one.getAuthTag()] : []].map(bytesOf)))
  }),
  rsaCipher: (isBack, handle, data, _, name, label) => later(() => (isBack ? rsaCipher.decrypt : rsaCipher.encrypt)(handle, data, 4, name, label)),
  rsaExportKey: (format, handle) => handle.exportKey(0, format === 1 ? 1 : 2), ecExportKey: (format, handle) => (format === 0 ? handle.exportECPublicRaw(false) : handle.exportKey(0, format === 1 ? 1 : 2)),
  signVerify(isCheck, handle, _, __, ___, data, name, salt, padding, encoding, signature) { return isCheck ? verifying(handle.asymmetric, name, bytesOf(data), signature, padding, salt, encoding) : signing(handle.asymmetric, name, bytesOf(data), padding, salt, encoding) },
}

const proxy = {
  createHash(name, size) { hashOf(name); const wrap = one => ({ update(data) { one.update(data); return this }, digest: one.digest, copy: length => wrap(one.copy(length)) }), one = hashing(); one.createHash(name, size); return wrap(one) },
  createHmac(name, key) { hashOf(name); const all = []; return { update(data) { all.push(bytesOf(data).slice()); return this }, digest: () => own(hmac(name, bytesOf(key) ?? new Uint8Array(), ...all)) } },
  pbkdf2: { pbkdf2: async (password, salt, count, size, name) => own(await derive(name, bytesOf(password), bytesOf(salt), count, size)), pbkdf2Sync: (password, salt, count, size, name) => own(deriveNow(name, bytesOf(password), bytesOf(salt), count, size)) },
  random: { randomFillSync(data, from, size) { new Uint8Array(data).set(random(size), from); return data }, randomFill: async (...told) => proxy.random.randomFillSync(...told) },
  createCipher: makeCipher(true), createDecipher: makeCipher(false), createSign: collected(signer), createVerify: collected(signer),
  publicEncrypt: withKey(PUBLIC, rsaCipher.encrypt), publicDecrypt: withKey(PUBLIC, rsaCipher.publicDecrypt), privateDecrypt: withKey(PRIVATE, rsaCipher.decrypt),
  generateKeyPairSync(kind, ...told) { const [[what, exponent], forms] = wanted(kind, told); return pairOf(kind === EC ? generateEc(curveOf(what)) : generate(what, BigInt(exponent)), forms) },
  async generateKeyPair(kind, ...told) { const [[what, exponent], forms] = wanted(kind, told); return pairOf(kind === EC ? generateEc(curveOf(what)) : await generateRsa(what, BigInt(exponent)), forms) },
  webcrypto,
}
provide({ QuickCrypto: { install() { globalThis.__QuickCryptoProxy = proxy; return true } } })
