// The native halves of packages for cryptography that do one thing at a time. What they work out is real. Keys that they keep in the
// keychain are in the browser's storage here.
import { kept } from '../native/base'
import { base64, base64url, fromBase64, fromHex, hex, own, random, textOf, utf8 } from '../native/crypto/bytes'
import { cipher, through } from '../native/crypto/cipher'
import { derive, deriveNow, hash, hmac } from '../native/crypto/hash'
import { generateEc, generateRsa, opened, readKey, request, writeKey } from '../native/crypto/keys'
import { decrypt, encrypt } from '../native/crypto/rsa'
import { sign, verify } from '../native/crypto/sign'
import { provide } from '../react-native/NativeModules'

const failed = (code, message) => Object.assign(new Error(message), { code })
const orFail = (code, message, work) => async (...told) => { let made; try { made = await work(...told) } catch { /* Native code only says that it failed. */ } if (made === undefined) throw failed(code, message); return made }
/** As iOS writes it when asked for lines. */
const inLines = bytes => base64(bytes).replace(/.{64}(?=.)/g, '$&\r\n')

// react-native-aes-crypto. Its keys are in hex, and text comes in and out as it is.
const aes = (isForth, key, iv, name = 'aes-256-cbc') => cipher(name, isForth, fromHex(key), iv ? fromHex(iv) : new Uint8Array(16)), isCtr = name => /ctr/i.test(name)
const algorithmOf = name => ['sha1', 'sha256', 'sha512'].find(one => one === String(name).toLowerCase()) ?? 'sha512'
const canDerive = (count, size) => size >= 8 && count >= 1

// RSA keys by text, in react-native-rsa-native and react-native-simple-crypto.
const keyIn = text => { try { return readKey(/-----/.test(text) ? text : fromBase64(text)) } catch { return undefined } }
const inPem = (title, bytes, lines = base64) => `-----BEGIN ${title} KEY-----\n${lines(bytes)}\n-----END ${title} KEY-----`
const algorithm = name => ({ name: { SHA256: 'sha256', SHA512: 'sha512', SHA1: 'sha1' }[String(name).split('with')[0]] ?? 'sha1', kind: /ECDSA$/.test(name) ? 'ec' : 'rsa' })
const signed = (key, name, data) => { const how = algorithm(name); return key?.isPrivate && key.kind === how.kind ? sign(key, how.name, hash(how.name, data)) : undefined }
const isSigned = (key, name, data, signature) => { const how = algorithm(name); return !!key && key.kind === how.kind && verify(key, how.name, hash(how.name, data), signature) }
const encrypted = (key, data) => { try { return encrypt(key, data, 'pkcs1') } catch { return undefined } }, decrypted = (key, data) => { try { return decrypt(key, data, 'pkcs1') } catch { return undefined } }
const said = (bytes, write) => (bytes ? write(bytes) : null)

/** The same functions for a key as a text, and for one in the keychain by its name. */
const rsa = (find, isOwn) => {
  const sign = (read, write) => async (message, name, how = 'SHA512withRSA') => { const key = find(name, true); if (!key && !isOwn) return null; const made = signed(key, how, read(message)); if (!made) throw failed('not sign it', 'error'); return write(made) }
  const check = isText => async (one, other, name, how = 'SHA512withRSA') => {
    const key = find(name)
    if (!key && !isOwn) return false
    // For data in base64 it takes the signature second.
    if (!isSigned(key, how, isText ? utf8(other) : fromBase64(one), fromBase64(isText ? one : other))) throw failed('verify failed', 'error')
    return true
  }
  const both = (plain, read, write) => ({ [plain]: sign(read, write), [`${plain}WithAlgorithm`]: sign(read, write) })
  return {
    ...Object.fromEntries(['SHA256withRSA', 'SHA512withRSA', 'SHA1withRSA', 'SHA256withECDSA', 'SHA512withECDSA', 'SHA1withECDSA'].map(name => [name, name])),
    encrypt: async (message, name) => said(encrypted(find(name), utf8(message)), inLines), encrypt64: async (message, name) => said(encrypted(find(name), fromBase64(message)), base64),
    decrypt: async (message, name) => said(decrypted(find(name, true), fromBase64(message)), textOf), decrypt64: async (message, name) => said(decrypted(find(name, true), fromBase64(message)), base64),
    ...both('sign', utf8, base64), ...both('sign64', fromBase64, inLines), verify: check(true), verifyWithAlgorithm: check(true), verify64: check(false), verify64WithAlgorithm: check(false),
  }
}
const places = tag => `keychain-of-keys/${tag}`, inChain = tag => { const text = kept.get(places(tag)); return text && readKey(text) }
const keep = (tag, key) => { kept.set(places(tag), writeKey(key, 'pkcs8', true)); return key }
/** What iOS itself gives for a public key: only its numbers, without what kind it is. */
const bare = key => (key.kind === 'ec' ? key.point : writeKey(opened(key), 'pkcs1'))
const publicIn = (tag, write) => { const key = inChain(tag); if (!key) throw failed('not exist public key', 'error'); return { public: write(key) } }
const asSpki = key => inPem('PUBLIC', writeKey(key, 'spki')), requestFor = (key, name, how) => { const { name: hashName, kind } = algorithm(how); if (key?.kind !== kind) throw failed('not exist CSR', 'error'); return request(key, name, hashName, sign) }

const simpleHash = hash => ({ Raw: undefined, SHA1: 'sha1', SHA224: 'sha224', SHA256: 'sha256', SHA384: 'sha384' })[hash] ?? 'sha512'
const simple = { public: key => inPem('RSA PUBLIC', writeKey(opened(key), 'pkcs1'), inLines), private: key => inPem('RSA PRIVATE', writeKey(key, 'pkcs1'), inLines) }
const simpleSign = read => async (message, text, how) => { const key = keyIn(text); if (!key?.isPrivate) throw failed('RSA', 'sign failed: private key is nil'); const name = simpleHash(how); return inLines(sign(key, name, hash(name, read(message)))) }
const simpleVerify = read => async (signature, message, text, how) => { const key = keyIn(text), name = simpleHash(how); return !!key && verify(key, name, hash(name, read(message)), fromBase64(signature)) }
const nil = (name, work) => async (...told) => { const made = work(...told); if (!made) throw failed('RSA', `RSA ${name} failed: invalid key or data`); return made }
const names = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-512': 'sha512' }, known = name => { if (!names[name]) throw new Error(`${name} is not a valid hash algorithm`); return names[name] }

const toBuffer = (text, isClean) => {
  const plain = isClean ? text.replace(/[\r\n]/g, '') : text
  if (/[^A-Za-z\d+/=_.-]/.test(plain)) throw new Error('Input is not valid base64-encoded data.')
  return own(fromBase64(plain))
}
const fromBuffer = (buffer, isForWeb) => (isForWeb ? base64url : base64)(new Uint8Array(buffer))

provide({
  Aes: {
    encrypt: orFail('encrypt_fail', 'Encrypt error', (text, key, iv, name) => (isCtr(name) ? hex : base64)(through(aes(true, key, iv, name), utf8(text)))),
    decrypt: orFail('decrypt_fail', 'Decrypt failed', (text, key, iv, name) => textOf(through(aes(false, key, iv, name), (isCtr(name) ? fromHex : fromBase64)(text)))),
    pbkdf2: orFail('keygen_fail', 'Key generation failed', async (password, salt, count, size, name) => (canDerive(count, size) ? hex(await derive(algorithmOf(name), utf8(password), utf8(salt), count, Math.floor(size / 8))) : undefined)),
    pbkdf2Sync: (password, salt, count, size, name) => (canDerive(count, size) ? hex(deriveNow(algorithmOf(name), utf8(password), utf8(salt), count, Math.floor(size / 8))) : ''),
    hmac256: async (text, key) => hex(hmac('sha256', fromHex(key), utf8(text))), hmac512: async (text, key) => hex(hmac('sha512', fromHex(key), utf8(text))),
    sha1: async text => hex(hash('sha1', utf8(text))), sha256: async text => hex(hash('sha256', utf8(text))), sha512: async text => hex(hash('sha512', utf8(text))),
    randomUuid: async () => crypto.randomUUID?.().toUpperCase() ?? hex(random(16)).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5').toUpperCase(), randomKey: async size => hex(random(size)),
  },

  RNRSA: { ...rsa(keyIn), generate: () => rsaPair(2048), generateKeys: size => rsaPair(size) },
  RNRSAKeychain: {
    ...rsa(inChain, true),
    generate: async tag => ({ public: asSpki(keep(tag, await generateRsa(2048))) }), generateKeys: async (tag, size) => ({ public: asSpki(keep(tag, await generateRsa(size))) }), generateEC: async tag => ({ public: inPem('PUBLIC', keep(tag, generateEc('prime256v1')).point) }),
    generateCSR: async (tag, name, how) => ({ csr: requestFor(inChain(tag), name, how) }),
    async generateCSRWithEC(name, tag) { const key = keep(tag, generateEc('prime256v1')); return { csr: requestFor(key, name, 'SHA256withECDSA'), public: inPem('PUBLIC', key.point) } },
    getPublicKey: async tag => publicIn(tag, key => inPem('PUBLIC', bare(key))), getPublicKeyDER: async tag => publicIn(tag, asSpki), getPublicKeyRSA: async tag => publicIn(tag, key => inPem('RSA PUBLIC', bare(key))),
    async deletePrivateKey(tag) { kept.set(places(tag)); return true },
  },

  RNSCRandomBytes: { randomBytes: async size => base64(random(size)) },
  RNSCSha: { shaUtf8: async (text, name) => hex(hash(known(name), utf8(text))), shaBase64: async (data, name) => base64(hash(known(name), fromBase64(data))) },
  RNSCHmac: { hmac256: async (text, key) => hex(hmac('sha256', fromHex(key), fromHex(text))) },
  RNSCAes: {
    encrypt: orFail('encrypt_fail', 'Encrypt error', (data, key, iv) => base64(through(aes(true, key, iv, `aes-${key.length * 4}-cbc`), fromBase64(data)))),
    decrypt: orFail('decrypt_fail', 'Decrypt failed', (data, key, iv) => base64(through(aes(false, key, iv, `aes-${key.length * 4}-cbc`), fromBase64(data)))),
  },
  RNSCPbkdf2: { hash: orFail('keygen_fail', 'Key generation failed', async (password, salt, count, size, name) => (/^SHA(?:1|224|256|384|512)$/.test(name) ? base64(await derive(name, fromBase64(password), fromBase64(salt), count, size)) : undefined)) },
  RNSCRsa: {
    generate: () => simplePair(2048), generateKeys: size => simplePair(size),
    encrypt: nil('encrypt', (message, text) => said(encrypted(keyIn(text), utf8(message)), inLines)), encrypt64: nil('encrypt64', (message, text) => said(encrypted(keyIn(text), fromBase64(message)), base64)),
    decrypt: nil('decrypt', (message, text) => said(decrypted(keyIn(text), fromBase64(message)), textOf)), decrypt64: nil('decrypt64', (message, text) => said(decrypted(keyIn(text), fromBase64(message)), base64)),
    sign: simpleSign(utf8), sign64: simpleSign(fromBase64), verify: simpleVerify(utf8), verify64: simpleVerify(fromBase64),
  },

  RNRandomBytes: { seed: base64(random(4096)), randomBytes(size, done) { const made = base64(random(size)); setTimeout(() => done(null, made)) } },

  QuickBase64: {
    base64FromArrayBuffer: fromBuffer, base64ToArrayBuffer: toBuffer,
    // Until version 3 it put them where all code can use them, and filled up an address with dots.
    install() { Object.assign(globalThis, { base64FromArrayBuffer: (buffer, isForWeb) => { const text = fromBuffer(buffer, isForWeb); return isForWeb ? text.padEnd(Math.ceil(text.length / 4) * 4, '.') : text }, base64ToArrayBuffer: toBuffer }); return true },
  },
})
async function rsaPair(size) { const key = await generateRsa(size); return { public: asSpki(key), private: inPem('RSA PRIVATE', writeKey(key, 'pkcs1')) } }
async function simplePair(size) { const key = await generateRsa(size); return { public: simple.public(key), private: simple.private(key) } }
