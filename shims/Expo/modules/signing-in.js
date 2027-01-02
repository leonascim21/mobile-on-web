// Signing in: with the phone itself, with Apple, and with services that a demo can't reach.
import { Platform } from 'react-native'
import { kept } from '../native/base'
import { hex, random, web } from '../native/crypto/bytes'
import apple, { views } from '../native/ExpoAppleAuthentication'
import { fromBase64, toBase64, toBytes } from '../native/system/disk'
import { openBrowser } from '../native/system/browser'
import { recognise } from '../native/system/face'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { fromDER, toDER } from './signatures'
import { app } from './app'

const failed = (code, message) => Object.assign(new Error(message), { code })

// Face ID, which always knows the visitor.
provide({
  TouchID: silent({ isSupported: (options, tell) => tell(null, 'FaceID'), async authenticate(reason, options, tell) { await recognise(); tell(null) } }),
  ReactNativeFingerprintScanner: silent({ isSensorAvailable: tell => tell(null, 'Face ID'), async authenticate(reason, fallback, tell) { await recognise(); tell(null, 'Authenticated with Fingerprint Scanner.') } }),
})

// @sbaiahmed1/react-native-biometrics. Its keys are real ones: a server that has the public half can check what they sign.
const kinds = { ec256: { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }, rsa2048: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' } }
const keys = () => kept.get('biometricKeys', {}), keep = next => kept.set('biometricKeys', next), bytesOf = (data, encoding) => (encoding === 'base64' ? fromBase64(data) : toBytes(data))
let alias = kept.get('biometricAlias', 'default')
const keyOf = name => keys()[name ?? alias], missing = { success: false, error: 'Cryptographic key not found', errorCode: 'KEY_NOT_FOUND' }
async function create(name, type, failIfExists, asks = true) {
  const kind = kinds[(type ?? 'ec256').toLowerCase()]
  if (!kind) throw failed('INVALID_KEY_TYPE', `Invalid key type: ${type}`)
  if (!web.subtle) throw failed('KEY_CREATION_FAILED', 'Keys need a page with https.')
  if (failIfExists && keyOf(name)) throw failed('KEY_ALREADY_EXISTS', 'A key with this alias already exists')
  const pair = await web.subtle.generateKey(kind, true, ['sign', 'verify']), publicKey = toBase64(new Uint8Array(await web.subtle.exportKey('spki', pair.publicKey)))
  keep({ ...keys(), [name ?? alias]: { type: (type ?? 'ec256').toLowerCase(), asks, publicKey, secret: toBase64(new Uint8Array(await web.subtle.exportKey('pkcs8', pair.privateKey))), created: new Date().toISOString() } })
  return { publicKey }
}
async function sign(key, bytes) {
  const kind = kinds[key.type], made = new Uint8Array(await web.subtle.sign(kind, await web.subtle.importKey('pkcs8', fromBase64(key.secret), kind, false, ['sign']), bytes))
  return toBase64(key.type === 'ec256' ? toDER(made) : made)
}
async function verifyKeySignature(name, data, encoding) {
  const key = keyOf(name)
  if (!key) return { ...missing, authType: 0 }
  if (key.asks) await recognise()
  return { success: true, signature: await sign(key, bytesOf(data, encoding)), authType: key.asks ? 3 : 0 }
}
const about = { ec256: ['EC', 256], rsa2048: ['RSA', 2048] }, sensor = { available: true, biometryType: 'FaceID', isDeviceSecure: true }
const attributes = key => ({ algorithm: about[key.type][0], keySize: about[key.type][1], creationDate: key.created, securityLevel: 'Software' })
provide({
  ReactNativeBiometrics: silent({
    isSensorAvailable: async () => sensor, async simplePrompt() { await recognise(); return { success: true } }, async authenticateWithOptions() { await recognise(); return { success: true, authType: 3 } },
    createKeys: (name, type, strength, allows, failIfExists) => create(name, type, failIfExists), createKeysWithOptions: ({ keyAlias, keyType, failIfExists, requireAuthentication }) => create(keyAlias, keyType, failIfExists, requireAuthentication),
    async getPublicKey(name) { const key = keyOf(name); if (!key) throw failed('KEY_NOT_FOUND', missing.error); return { publicKey: key.publicKey, keyType: about[key.type][0] } },
    async deleteKeys(name) { const { [name ?? alias]: _, ...rest } = keys(); keep(rest); return { success: true } },
    async configureKeyAlias(name) { alias = name; kept.set('biometricAlias', name) }, getDefaultKeyAlias: async () => alias, getAllKeys: async name => ({ keys: Object.entries(keys()).filter(([one]) => !name || one === name).map(([one, { publicKey }]) => ({ alias: one, publicKey })) }),
    isKeyValid: async name => !!keyOf(name), keyExists: async name => !!keyOf(name),
    async validateKeyIntegrity(name) { const key = keyOf(name), isThere = !!key; return { valid: isThere, keyExists: isThere, ...key && { keyAttributes: attributes(key) }, integrityChecks: { keyFormatValid: isThere, keyAccessible: isThere, signatureTestPassed: isThere, hardwareBacked: false } } },
    verifyKeySignature: (name, data) => verifyKeySignature(name, data), verifyKeySignatureWithEncoding: (name, data, title, subtitle, cancel, encoding) => verifyKeySignature(name, data, encoding), verifyKeySignatureWithOptions: (name, data, title, subtitle, cancel, strength, hasNoFallback, encoding) => verifyKeySignature(name, data, encoding),
    async signData({ keyAlias, data, inputEncoding }) { const key = keyOf(keyAlias); return !key ? missing : key.asks ? { success: false, error: 'Key requires user authentication. Use signWithOptions() instead.', errorCode: 'KEY_REQUIRES_AUTHENTICATION' } : { success: true, signature: await sign(key, bytesOf(data, inputEncoding)) } },
    async validateSignature(name, data, signature) {
      const key = keyOf(name)
      if (!key) return { valid: false, error: missing.error }
      const kind = kinds[key.type], given = fromBase64(signature)
      return { valid: await web.subtle.verify(kind, await web.subtle.importKey('spki', fromBase64(key.publicKey), kind, false, ['verify']), key.type === 'ec256' ? fromDER(given) : given, toBytes(data)) }
    },
    sha256: async (data, encoding) => ({ hash: toBase64(new Uint8Array(await web.subtle.digest('SHA-256', bytesOf(data, encoding)))) }),
    async getKeyAttributes(name) { const key = keyOf(name); return key ? { exists: true, attributes: { ...attributes(key), purposes: ['sign', 'verify'], digests: ['SHA-256'], padding: key.type === 'rsa2048' ? ['PKCS1'] : [], hardwareBacked: false, userAuthenticationRequired: key.asks } } : { exists: false } },
    getSupportedKeyTypes: async () => Object.keys(kinds).map(keyType => ({ keyType, securityLevel: 'Software', hardwareBacked: false })),
    getDiagnosticInfo: async () => ({ platform: 'iOS', osVersion: Platform.Version, deviceModel: 'iPhone', biometricCapabilities: ['Face ID'], securityLevel: 'SecureHardware', keyguardSecure: true, enrolledBiometrics: ['Face ID'] }),
    runBiometricTest: async () => ({ success: true, results: { sensorAvailable: true, canAuthenticate: true, hardwareDetected: true, hasEnrolledBiometrics: true, secureHardware: true }, errors: [], warnings: [] }),
    getDeviceIntegrityStatus: async () => ({ isJailbroken: false, isCompromised: false, riskLevel: 'NONE' }),
  }),
})

// Sign in with Apple. This package counts its scopes and states otherwise than Expo's.
const buttons = Object.fromEntries(['White', 'WhiteOutline', 'Black'].flatMap((color, buttonStyle) => ['SignIn', 'Continue', 'SignUp'].map((kind, buttonType) => [`RNAppleAuthButtonViewManager${color}${kind}`, ({ onPress, ...rest }) => <views.default {...rest} {...{ buttonStyle, buttonType }} onButtonPress={onPress} />])))
provideViews(buttons)
provide({
  RNAppleAuthModule: silent({
    isSupported: true, isSignUpButtonSupported: true, getCredentialStateForUser: user => apple.getCredentialStateAsync(user),
    async performRequest({ requestedOperation = 1, requestedScopes = [], nonce, nonceEnabled = true, state }) {
      const given = nonceEnabled ? nonce ?? hex(random(16)) : undefined, hash = given && web.subtle ? hex(new Uint8Array(await web.subtle.digest('SHA-256', toBytes(given)))) : given
      let one
      // An operation of 0 leaves it to Apple, which has one sign in.
      try { one = await apple.requestAsync({ requestedOperation: requestedOperation || 1, requestedScopes: requestedScopes.map(scope => 1 - scope), state, nonce: hash }) } catch { throw failed('1001', 'The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)') }
      return { ...one, nonce: given ?? null, state: state ?? null, authorizedScopes: [] }
    },
  }),
})

// Other services. Nobody can sign in with them here, so it ends as if the visitor closed the window.
const isAddress = one => typeof one === 'string' && /^https?:/.test(one), leave = url => openBrowser(url, { isSignIn: true })
const stopped = async (...told) => { await leave(told.find(isAddress) ?? Object.values(told.find(one => isAddress(one?.authorizationEndpoint)) ?? {}).find(isAddress) ?? 'https://example.com'); throw failed('authentication_failed', 'The operation couldn’t be completed. (org.openid.appauth.general error -3.)') }
const unreachable = code => async () => { throw failed(code, 'The service can’t be reached from this demo.') }
provide({ RNAppAuth: silent({ authorize: stopped, logout: async (...told) => { await stopped(...told).catch(() => {}); throw failed('end_session_failed', 'The operation couldn’t be completed. (org.openid.appauth.general error -3.)') }, refresh: unreachable('token_refresh_failed'), register: unreachable('registration_failed'), prefetchConfiguration: async () => true }) })

let domain
const saved = () => kept.get('auth0', null), isGood = (one, least = 0) => !!one && one.expiresAt - Date.now() / 1000 > least, known = async (id, host) => { const is = domain === host; domain = host; return is }
const cancelled = async () => { await leave(`https://${domain ?? 'auth0.com'}`); throw failed('USER_CANCELLED', 'The user cancelled the Web Auth operation.') }
provide({
  A0Auth0: silent({
    bundleIdentifier: app.id, getBundleIdentifier: async () => app.id, hasValidAuth0InstanceWithConfiguration: known, hasValidAuth0Instance: async () => !!domain, async initializeAuth0WithConfiguration(id, host) { domain = host }, async initializeAuth0(id, host) { domain = host },
    webAuth: cancelled, async webAuthLogout() {}, resumeWebAuth: async () => true, resumeWebAuthSession: async () => null,
    async saveCredentials(one) { kept.set('auth0', { ...one, expiresAt: one.expiresAt ?? Date.now() / 1000 + one.expiresIn }); return true },
    async getCredentials(scope, least) { const one = saved(); if (!one) throw failed('NO_CREDENTIALS', 'No credentials were found in the store.'); if (!isGood(one, least)) throw failed(one.refreshToken ? 'RENEW_FAILED' : 'NO_REFRESH_TOKEN', 'The credentials can’t be renewed.'); return one },
    hasValidCredentials: async least => isGood(saved(), least), async clearCredentials() { kept.set('auth0'); return true }, async clearAll() { kept.set('auth0'); return true },
    ...Object.fromEntries(['getApiCredentials', 'getSSOCredentials', 'customTokenExchange', 'getMfaAuthenticators', 'mfaEnroll', 'mfaChallenge', 'mfaVerify', 'passkeySignupChallenge', 'passkeyLoginChallenge', 'getTokenByPasskey', 'passwordlessChallengeWithEmail', 'passwordlessChallengeWithPhoneNumber', 'passwordlessLoginWithOTP', 'passkeyEnrollmentChallenge', 'enrollPasskey', 'getAuthenticationMethods', 'getAuthenticationMethodById', 'updateAuthenticationMethodById'].map(name => [name, unreachable('NETWORK_ERROR')])),
    // Up to version 2 it only showed a page.
    oauthParameters: tell => tell({ verifier: 'demo', code_challenge: 'demo', code_challenge_method: 'S256', state: 'demo' }), async showUrl(url, ...told) { await leave(url); told.at(-1)({ error: 'a0.session.user_cancelled', error_description: 'User cancelled the Auth' }) },
  }),
})

// There is no passkey to choose from, nor anyone who keeps a new one.
const none = async () => { throw failed('UserCancelled', 'The user cancelled the request.') }
provide({ Passkey: silent({ create: none, get: none, register: none, authenticate: none }) })
