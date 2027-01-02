// The native halves of LiveKit, Stream and Daily: what they ask of the phone around a call. The calls themselves are in webrtc.js.
import { DeviceEventEmitter, View } from 'react-native'
import { newId } from '../native/base'
import { listen, trackOf } from '../native/system/streams'
import { choosePlace } from '../native/system/places'
import { provide, provideViews, silent } from '../react-native/NativeModules'

const ears = new Map(), stop = id => { ears.get(id)?.(); ears.delete(id) }
const hear = (trackId, options, tell) => { const id = newId(), track = trackOf(trackId); if (track?.kind === 'audio') ears.set(id, listen(track, options, all => tell(id, all))); return id }
const chooseSpeaker = () => choosePlace('Speaker')
const speaker = { devices: [{ id: 'Speaker', name: 'Speaker', type: 'Speaker' }], selectedDeviceId: 'Speaker', currentEndpointType: 'Speaker' }

provide({
  LivekitReactNativeModule: silent({
    createVolumeProcessor: (_, track) => hear(track, { updateInterval: 100 }, (id, [volume]) => DeviceEventEmitter.emit('LK_VOLUME_PROCESSED', { id, volume })),
    createMultibandVolumeProcessor: (options, _, track) => hear(track, options, (id, magnitudes) => DeviceEventEmitter.emit('LK_MULTIBAND_PROCESSED', { id, magnitudes })),
    deleteVolumeProcessor: stop, deleteMultibandVolumeProcessor: stop, createAudioSinkListener: () => newId(), deleteAudioSinkListener() {},
    showAudioRoutePicker: async () => { await chooseSpeaker() }, getAudioOutputs: async () => ['default', 'force_speaker'],
  }),
  StreamInCallManager: silent({ getAudioDeviceStatus: async () => speaker, showAudioRoutePicker: chooseSpeaker }),
  StreamVideoReactNative: silent({
    isInPiPMode: async () => false, isCallAliveConfigured: async () => false, isLowPowerModeEnabled: async () => false, currentThermalState: async () => 'nominal', checkPermission: async () => 'granted',
    hasAudioOutputHardware: async () => true, hasMicrophoneHardware: async () => true, hasCameraHardware: async () => true, captureRef: async () => null,
  }),
  // iOS has apps show the screen to others only through a list that it opens itself, which a demo has nothing for.
  ScreenCapturePickerViewManager: silent(),
  DailyNativeUtils: silent({ isScreenBeingCaptured: async () => false, requestStopSystemScreenCapture() {} }),
  WebRTCModule: silent({ getAudioDevice: async () => 'SPEAKERPHONE' }),
})
// The small window over other apps only shows while the app isn't, which never happens here.
provideViews({ RTCViewPip: ({ style, pointerEvents }) => <View style={style} pointerEvents={pointerEvents} /> })
