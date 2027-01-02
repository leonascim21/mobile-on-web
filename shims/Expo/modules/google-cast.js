// The native half of react-native-google-cast: a button, and a search that finds no Chromecast.
import { StyleSheet, View } from 'react-native'
import { choosePlace } from '../native/system/places'
import { cssColor } from '../kit/style'
import { provide, provideViews, silent } from '../react-native/NativeModules'

const events = names => Object.fromEntries(names.map(name => [name, `GoogleCast:${name.toLowerCase().replace(/_(.)/g, (_, one) => one.toUpperCase())}`])), none = async () => null, no = async () => false
const look = async () => { await choosePlace('Cast to', 'No devices found. In a demo there is no Chromecast to play on.'); return true }
provide({
  RNGCCastContext: silent({ ...events(['CAST_STATE_CHANGED']), getCastState: async () => 'noDevicesAvailable', getPlayServicesState: none, showCastDialog: look, showExpandedControls: no, showIntroductoryOverlay: no, showPlayServicesErrorDialog: no }),
  RNGCDiscoveryManager: silent({ ...events(['DEVICES_UPDATED']), getDevices: async () => [], isPassiveScan: no, isRunning: async () => true }),
  RNGCSessionManager: silent({ ...events(['SESSION_STARTING', 'SESSION_STARTED', 'SESSION_START_FAILED', 'SESSION_SUSPENDED', 'SESSION_RESUMING', 'SESSION_RESUMED', 'SESSION_ENDING', 'SESSION_ENDED']), getCurrentCastSession: none, startSession: no }),
  RNGCCastSession: silent(events(['ACTIVE_INPUT_STATE_CHANGED', 'STANDBY_STATE_CHANGED', 'CHANNEL_UPDATED', 'CHANNEL_MESSAGE_RECEIVED'])),
  RNGCRemoteMediaClient: silent({ ...events(['MEDIA_STATUS_UPDATED', 'MEDIA_PROGRESS_UPDATED']), getMediaStatus: none }),
})
provideViews({
  RNGoogleCastButton: ({ style, tintColor = StyleSheet.flatten(style)?.tintColor ?? '#007aff', ...props }) => (
    <View {...props} style={[{ width: 24, height: 24 }, style]}>
      <button aria-label="Cast" onClick={look} style={{ position: 'absolute', inset: 0, border: 0, padding: 0, background: 'none', color: cssColor(tintColor), cursor: 'pointer' }}>
        <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2.5 8.5V5.5h19v13h-7M2 18.5a2.5 2.5 0 0 1 2.5 2.5M2 14.8a6.2 6.2 0 0 1 6.2 6.2M2 11a10 10 0 0 1 10 10" /></svg>
      </button>
    </View>
  ),
})
