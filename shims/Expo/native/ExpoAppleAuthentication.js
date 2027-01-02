import { CodedError, kept, native } from './base'
import { Icon, name as appName } from './system/app'
import { recognise } from './system/face'
import { Bar, bottom, Sheet, show } from './system/ui'

/** Made up, like the person. */
const user = '001842.5c1f0e7d9a3b4c68b2d7e6f0a1948c35.1127', email = 'kate.bell@example.com', hidden = 'p7xk4m2qv9@privaterelay.appleid.com'
const fullName = { namePrefix: null, givenName: 'Kate', middleName: null, familyName: 'Bell', nameSuffix: null, nickname: null }
const coded = value => btoa(unescape(encodeURIComponent(JSON.stringify(value)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const logo = 'M17.05 12.54c-.03-2.9 2.37-4.3 2.48-4.37-1.35-1.98-3.46-2.25-4.2-2.28-1.8-.18-3.5 1.06-4.4 1.06-.91 0-2.3-1.03-3.79-1-1.95.03-3.74 1.13-4.75 2.87-2.02 3.51-.52 8.71 1.46 11.56.97 1.39 2.12 2.96 3.63 2.9 1.46-.06 2.01-.94 3.77-.94s2.26.94 3.8.91c1.57-.03 2.56-1.42 3.52-2.82 1.11-1.62 1.57-3.19 1.6-3.27-.04-.02-3.06-1.18-3.12-4.62zM14.15 4.03c.8-.97 1.34-2.32 1.19-3.67-1.15.05-2.55.77-3.38 1.74-.74.86-1.39 2.23-1.21 3.55 1.29.1 2.6-.65 3.4-1.62z'
export const Apple = ({ size }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={logo} /></svg>

function Ask({ leave, wantsEmail }) {
  const row = { display: 'flex', justifyContent: 'space-between', gap: 16 }
  return (
    <>
      <Bar title="" onCancel={() => leave(null)} />
      <div className="body" style={{ padding: `0 24px calc(${bottom} + 16px)`, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0 16px' }}><Icon size={64} /></div>
        <b style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700, letterSpacing: 0 }}>Sign in with Apple</b>
        <p style={{ margin: '8px 0 20px', fontSize: 15, lineHeight: '20px' }}>Create an account for {appName} using your Apple Account “{email}”.</p>
        <div className="group" style={{ margin: '0 0 20px', background: 'var(--fill)' }}>
          <div className="row" style={row}><span className="second">Name</span>Kate Bell</div>
          {wantsEmail && <div className="row" style={row}><span className="second">Email</span>Share My Email</div>}
        </div>
        <button className="main" onClick={async () => { await recognise(); leave(true) }}>Continue</button>
      </div>
    </>
  )
}
export default native('ExpoAppleAuthentication', {
  isAvailableAsync: async () => true,
  // 1 is someone who signed in, and 2 someone who never did.
  getCredentialStateAsync: async id => (id === user && kept.get('apple') ? 1 : 2),
  async requestAsync({ requestedOperation = 1, requestedScopes = [], state = null, nonce }) {
    if (requestedOperation === 3) kept.set('apple')
    else if (requestedOperation !== 2 || !kept.get('apple')) {
      if (!await show(close => <Sheet close={close} kind="low" otherwise={null}>{leave => <Ask leave={leave} wantsEmail={requestedScopes.includes(1)} />}</Sheet>)) throw new CodedError('ERR_REQUEST_CANCELED', 'The user canceled the authorization attempt')
    }
    // As with Apple, the name and the address only come the first time.
    const isFirst = requestedOperation !== 3 && !kept.get('apple'), now = Math.floor(Date.now() / 1000)
    if (isFirst) kept.set('apple', 1)
    const token = [{ alg: 'RS256', kid: 'demo' }, { iss: 'https://appleid.apple.com', aud: appName, exp: now + 86400, iat: now, sub: user, email: requestedScopes.includes(1) ? email : hidden, email_verified: true, ...nonce && { nonce } }].map(coded).join('.')
    return { user, state, fullName: isFirst && requestedScopes.includes(0) ? fullName : { ...fullName, givenName: null, familyName: null }, email: isFirst && requestedScopes.includes(1) ? email : null, realUserStatus: 2, identityToken: `${token}.ZGVtbw`, authorizationCode: 'c5e1f7a90b2d44c6.0.demo' }
  },
  formatFullName: (one, style = 'default') => (style === 'short' ? one.nickname ?? one.givenName : style === 'abbreviated' ? [one.givenName, one.familyName].map(part => part?.[0] ?? '').join('') : [style === 'long' && one.namePrefix, one.givenName, style === 'long' && one.middleName, one.familyName, style === 'long' && one.nameSuffix].filter(Boolean).join(' ')) ?? '',
})

/** Apple’s own button, in its three colours. */
function Button({ buttonType = 0, buttonStyle = 2, cornerRadius = 5, style, onButtonPress, testID, disabled }) {
  const { height = 44, width, ...own } = Object.assign({}, ...[style].flat(Infinity).filter(Boolean)), size = Math.min(typeof height === 'number' ? height * 0.43 : 19, 26), isBlack = buttonStyle === 2
  return (
    <button disabled={disabled} data-testid={testID} onClick={() => onButtonPress?.({ nativeEvent: {} })} style={{
      ...Object.fromEntries(Object.entries(own).filter(([key]) => /^(?:margin|align|flex|position|top|left|right|bottom|minWidth|maxWidth|opacity|zIndex)/.test(key))), width, height, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: size * 0.28, padding: 0, cursor: 'pointer',
      borderRadius: cornerRadius, background: isBlack ? '#000' : '#fff', color: isBlack ? '#fff' : '#000', border: buttonStyle === 1 ? '1px solid #000' : 0, font: `500 ${size}px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif`, letterSpacing: -size * 0.022, whiteSpace: 'nowrap',
    }}><Apple size={size * 0.95} />{['Sign in', 'Continue', 'Sign up'][buttonType]} with Apple</button>
  )
}
export const views = { default: Button }
