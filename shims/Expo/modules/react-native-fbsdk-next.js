// Nobody signs in with Facebook or shares anything there: every sheet of it is closed by the visitor.
import { Pressable, Text } from 'react-native'
import { provide, provideViews, silent } from '../react-native/NativeModules'

const cancelled = { isCancelled: true }
provide({
  ...Object.fromEntries(['FBAppEventsLogger', 'FBAppLink', 'FBGameRequestDialog', 'FBSDKAEMReporter', 'FBAuthenticationToken'].map(name => [name, silent()])),
  FBSettings: silent({ getAdvertiserTrackingEnabled: async () => false }), FBAccessToken: silent(), FBProfile: silent(),
  FBLoginManager: silent({ logInWithPermissions: async () => cancelled, getDefaultAudience: async () => 'friends' }),
  FBMessageDialog: silent({ canShow: async () => false }), FBShareDialog: silent({ canShow: async () => true, show: async () => cancelled }),
  FBGraphRequest: silent({ start: (batch, _, done) => done(null, { result: 'demo' }, batch.map(() => [{ errorMessage: 'Nothing in this demo reaches Facebook.' }, null])) }),
})

const button = (title, answer) => ({ style, onChange }) => (
  <Pressable onPress={() => onChange?.({ nativeEvent: answer })} style={[{ minHeight: 28, minWidth: 80, borderRadius: 4, backgroundColor: '#1877f2', alignItems: 'center', justifyContent: 'center' }, style]}>
    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{title}</Text>
  </Pressable>
)
provideViews({ RCTFBLoginButton: button('Continue with Facebook', { type: 'loginFinished', error: null, result: cancelled }), RCTFBShareButton: button('Share'), RCTFBSendButton: button('Send') })
