// Signing in with Google always works, as a made-up person, and nothing is asked of Google.
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { kept } from '../native/base'
import { name as appName } from '../native/system/app'
import { bottom, Glyph, Sheet, show } from '../native/system/ui'
import { provide, provideViews, silent } from '../react-native/NativeModules'

const person = { id: '108439201745563920174', name: 'Kate Bell', email: 'kate.bell@example.com', photo: null, familyName: 'Bell', givenName: 'Kate' }
const marks = [['#4285f4', 'M22.5 12.2c0-.7-.1-1.5-.2-2.2H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2-1.9 3.2-4.7 3.2-8.2z'], ['#34a853', 'M12 23c3 0 5.5-1 7.3-2.6l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z'], ['#fbbc05', 'M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 10z'], ['#ea4335', 'M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z']]
const Mark = ({ size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{marks.map(([color, shape]) => <path key={color} fill={color} d={shape} />)}</svg>

let settings = {}
const coded = (code, message) => Object.assign(new Error(message), { code })
const tokenPart = value => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const tokens = () => {
  const now = Math.floor(Date.now() / 1000)
  return { idToken: `${tokenPart({ alg: 'RS256', typ: 'JWT' })}.${tokenPart({ iss: 'https://accounts.google.com', aud: settings.webClientId ?? 'demo', sub: person.id, email: person.email, email_verified: true, name: person.name, given_name: 'Kate', family_name: 'Bell', iat: now, exp: now + 3600 })}.ZGVtbw`, accessToken: 'ya29.demo' }
}
const scopes = () => kept.get('google', null)
const userOf = () => ({ user: person, scopes: scopes(), idToken: tokens().idToken, serverAuthCode: settings.offlineAccess ? '4/demo' : null })

function Choose({ leave }) {
  return (
    <div className="body" style={{ background: '#fff', color: '#1f1f1f', padding: `28px 24px calc(${bottom} + 24px)` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18 }}><Mark size={30} /><button onClick={() => leave(false)} aria-label="Cancel"><Glyph name="close" /></button></div>
      <b style={{ fontSize: 28, lineHeight: '34px', fontWeight: 400, letterSpacing: 0 }}>Choose an account</b>
      <p style={{ margin: '8px 0 28px', fontSize: 16 }}>to continue to <span style={{ color: '#0b57d0' }}>{appName}</span></p>
      <button onClick={() => leave(true)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 14, padding: '14px 0', borderTop: '1px solid #c4c7c5', borderBottom: '1px solid #c4c7c5', textAlign: 'left' }}>
        <span style={{ width: 32, height: 32, borderRadius: 16, background: '#7b1fa2', color: '#fff', display: 'grid', placeItems: 'center' }}>K</span>
        <span style={{ fontSize: 15, lineHeight: '20px' }}>{person.name}<br /><span style={{ fontSize: 13, color: '#444746' }}>{person.email}</span></span>
      </button>
      <p style={{ margin: '24px 0 0', fontSize: 13, lineHeight: '18px', color: '#444746' }}>This is a demo with a made-up account, and nothing is sent to Google.</p>
    </div>
  )
}

provide({
  RNGoogleSignin: silent({
    SIGN_IN_CANCELLED: '-5', IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE', SIGN_IN_REQUIRED: '-4', SCOPES_ALREADY_GRANTED: '-8', BUTTON_SIZE_ICON: 2, BUTTON_SIZE_WIDE: 1, BUTTON_SIZE_STANDARD: 0, ONE_TAP_START_FAILED: 'ONE_TAP_START_FAILED', NO_SAVED_CREDENTIAL_FOUND: 'NO_SAVED_CREDENTIAL_FOUND',
    configure: async options => { settings = options; return null }, playServicesAvailable: async () => true,
    async signIn() {
      if (!await show(close => <Sheet close={close} otherwise={false}>{leave => <Choose leave={leave} />}</Sheet>)) throw coded('-5', 'RNGoogleSignIn: The user canceled the sign-in flow., Error Domain=com.google.GIDSignIn Code=-5')
      kept.set('google', [...new Set(['https://www.googleapis.com/auth/userinfo.profile', 'https://www.googleapis.com/auth/userinfo.email', 'openid', ...settings.scopes ?? []])])
      return userOf()
    },
    async addScopes({ scopes: more = [] }) { if (!scopes()) return null; kept.set('google', [...new Set([...scopes(), ...more])]); return userOf() },
    signInSilently: async () => { if (!scopes()) throw coded('-4', 'RNGoogleSignIn: The user has never signed in before, or they have since signed out.'); return userOf() },
    signOut: async () => { kept.set('google', undefined); return null }, revokeAccess: async () => { kept.set('google', undefined); return null }, hasPreviousSignIn: () => !!scopes(), getCurrentUser: () => (scopes() ? userOf() : null), isSignedIn: async () => !!scopes(),
    getTokens: async () => { if (!scopes()) throw coded('getTokens', 'getTokens requires a user to be signed in'); return tokens() },
  }),
})
provideViews({
  RNGoogleSigninButton: ({ size = 0, color = 'light', disabled, onPress, style, testID }) => (
    <Pressable accessibilityRole="button" accessibilityLabel="Sign in with Google" testID={testID} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: color === 'dark' ? '#4285f4' : '#fff', opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      <View style={styles.mark}><Mark /></View>
      {size !== 2 && <Text style={[styles.text, { color: color === 'dark' ? '#fff' : '#757575' }]}>{size === 1 ? 'Sign in with Google' : 'Sign in'}</Text>}
    </Pressable>
  ),
})
const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', borderRadius: 2, padding: 1, boxShadow: '0 1px 2px rgba(0,0,0,.3)', minHeight: 40 },
  mark: { width: 38, height: 38, margin: 1, backgroundColor: '#fff', borderRadius: 2, alignItems: 'center', justifyContent: 'center' }, text: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '600', paddingRight: 8 },
})
