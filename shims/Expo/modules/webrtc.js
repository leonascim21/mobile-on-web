// react-native-webrtc and the packages made from it, on the browser's own WebRTC. The camera films a drawn scene, and who is called hears a tune.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { allow } from '../native/base'
import { cameraTrack, devices, isOwn, know, microphoneTrack, turnCamera } from '../native/system/streams'
import { useCommands } from '../react-native/NativeModules'

const { Event, EventTarget, MediaStream, MediaStreamTrack, MediaStreamTrackEvent, RTCCertificate, RTCIceCandidate, RTCRtpReceiver, RTCRtpSender, RTCRtpTransceiver, RTCSessionDescription } = window
export { Event, EventTarget, MediaStream, MediaStreamTrack, MediaStreamTrackEvent, RTCCertificate, RTCIceCandidate, RTCRtpReceiver, RTCRtpSender, RTCRtpTransceiver, RTCSessionDescription }

const add = (Class, members) => { if (Class) Object.defineProperties(Class.prototype, Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(members)).map(([name, one]) => [name, { ...one, configurable: true }]))) }
/** Streams by what `toURL` said, which is all that a view gets. */
const streams = new Map()
add(MediaStream, {
  toURL() { streams.set(this.id, new WeakRef(this)); return this.id },
  release(tracksToo = true) { streams.delete(this.id); for (const one of this.getTracks()) { this.removeTrack(one); if (tracksToo) one.stop() } },
})
/** What plays the sound of others. A phone plays it without any view. */
const speakers = new Map()
add(MediaStreamTrack, {
  get remote() { return !isOwn(this) },
  _switchCamera() { turnCamera(this) },
  _setVolume(volume) { const one = speakers.get(this); if (one) one.volume = Math.min(Math.max(volume, 0), 1) },
  _setVideoEffect() {}, _setVideoEffects() {},
  release() { this.stop() },
})
const wake = () => { for (const one of speakers.values()) if (one.paused) one.play().catch(() => {}) }
function hear(track) {
  if (speakers.has(track)) return
  if (!speakers.size) window.addEventListener('pointerup', wake, true)
  const one = Object.assign(new Audio(), { srcObject: new MediaStream([track]), autoplay: true })
  speakers.set(track, one)
  one.play().catch(() => {})
}
const quiet = track => { const one = speakers.get(track); if (one) { one.srcObject = null; speakers.delete(track) } }

const Real = window.RTCPeerConnection ?? class { constructor() { throw new Error('This browser has no WebRTC.') } }
export class RTCPeerConnection extends Real {
  constructor(...settings) {
    super(...settings)
    this.addEventListener('track', ({ track }) => {
      know(track)
      if (track.kind !== 'audio') return
      hear(track)
      track.addEventListener('ended', () => quiet(track))
    })
  }
  close() {
    for (const { track } of this.getReceivers()) quiet(track)
    super.close()
  }
}

const isGiven = one => one && one !== 'false'
export const mediaDevices = Object.assign(new EventTarget(), {
  ondevicechange: null,
  async getUserMedia(limits = {}) {
    if (!isGiven(limits.audio) && !isGiven(limits.video)) throw new TypeError('audio and/or video is required')
    return new MediaStream([...isGiven(limits.audio) ? [microphoneTrack(limits.audio)] : [], ...isGiven(limits.video) ? [cameraTrack(limits.video)] : []])
  },
  // iOS asks for this with a list of apps that can show the screen to others, and a demo has none.
  async getDisplayMedia() { throw new DOMException('The screen can’t be shared from a demo.', 'NotAllowedError') },
  enumerateDevices: async () => devices.map(one => ({ ...one })),
  getSupportedConstraints: () => ({ deviceId: true, facingMode: true, frameRate: true, height: true, width: true }),
})
const answers = { camera: allow(), microphone: allow() }
const permitted = async ({ name } = {}) => { if (!answers[name]) throw new TypeError('\'name\' member of PermissionDescriptor is not a valid value for enumeration PermissionName.'); return (await answers[name]()).status }
export const permissions = { RESULT: { DENIED: 'denied', GRANTED: 'granted', PROMPT: 'prompt' }, VALID_PERMISSIONS: ['camera', 'microphone'], query: permitted, request: async one => await permitted(one) === 'granted' }

export const RTCView = forwardRef(function RTCView({ streamURL, mirror, objectFit = 'contain', zOrder, iosPIP: _, onDimensionsChange, style, children: __, ...props }, ref) {
  const box = useRef(null), film = useRef(null)
  useCommands(ref, box, { startIOSPIP() { film.current.requestPictureInPicture?.().catch(() => {}) }, stopIOSPIP() { if (document.pictureInPictureElement === film.current) document.exitPictureInPicture().catch(() => {}) } })
  useEffect(() => {
    const node = film.current, stream = streams.get(streamURL)?.deref() ?? null
    node.srcObject = stream
    if (stream) node.play().catch(() => {})
    return () => { node.srcObject = null }
  }, [streamURL])
  const tell = ({ target: { videoWidth: width, videoHeight: height } }) => { if (width) onDimensionsChange?.({ nativeEvent: { width, height } }) }
  return (
    <View {...props} ref={box} style={[{ overflow: 'hidden', backgroundColor: objectFit === 'contain' ? '#000' : undefined, zIndex: zOrder || undefined }, style]}>
      <video ref={film} muted playsInline autoPlay onResize={tell} onLoadedMetadata={tell} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit, transform: mirror ? 'scaleX(-1)' : undefined }} />
    </View>
  )
})
export const RTCPIPView = RTCView
export const startIOSPIP = ref => ref.current?.startIOSPIP?.(), stopIOSPIP = ref => ref.current?.stopIOSPIP?.()
/** The camera before a call, without a stream. */
export const RTCCameraPreviewView = ({ facing = 'front', deviceId, isActive = true, captureWidth: width, captureHeight: height, mirror = facing === 'front', objectFit = 'cover', ...props }) => {
  const [address, setAddress] = useState()
  useEffect(() => {
    if (!isActive) return
    const stream = new MediaStream([cameraTrack({ facingMode: facing === 'back' ? 'environment' : 'user', ...deviceId && { deviceId }, width, height })])
    setAddress(stream.toURL())
    return () => stream.release()
  }, [facing, deviceId, isActive])
  return <RTCView {...props} mirror={mirror} objectFit={objectFit} streamURL={isActive ? address : undefined} />
}
export const ScreenCapturePickerView = forwardRef((_, __) => null)
export const RTCErrorEvent = window.RTCErrorEvent ?? class RTCErrorEvent extends Event { constructor(type, name, message) { super(type); Object.assign(this, { func: name, message }) } }
export const RTCAudioSession = { audioSessionDidActivate() {}, audioSessionDidDeactivate() {} }
export class RTCRtpEncodingParameters { constructor(given) { Object.assign(this, given) } }
export class RTCRtpSendParameters { constructor(given) { Object.assign(this, given) } }

// What the forks of LiveKit and Stream tell the phone's own sound and its keys.
export const AudioEngineMuteMode = { Unknown: -1, VoiceProcessing: 0, RestartEngine: 1, InputMixer: 2 }
export const AudioEngineAvailability = { default: { isInputAvailable: true, isOutputAvailable: true }, none: { isInputAvailable: false, isOutputAvailable: false } }
const values = { isMicrophoneMuted: false, isPlaying: true, isRecording: true, isEngineRunning: true, getMuteMode: 0, getDuckingLevel: 0, getEngineAvailability: AudioEngineAvailability.default }
export const AudioDeviceModule = new Proxy(class AudioDeviceModule {}, { get: (own, name) => (name in own ? own[name] : name in values ? () => values[name] : /^is[A-Z]/.test(name) ? () => false : async () => {}) })
const events = () => new Proxy({}, { get: (_, name) => (/^add[A-Z]/.test(name) ? () => ({ remove() {} }) : () => {}) })
export const audioDeviceModuleEvents = events(), encryptionManagerEvents = events()
const locked = name => ({ [name]: class { constructor() { throw new Error('Calls in a demo can’t have keys of their own (end-to-end encryption).') } } })[name]
export const RTCDataPacketCryptor = locked('RTCDataPacketCryptor'), RTCEncryptedPacket = locked('RTCEncryptedPacket'), RTCFrameCryptor = locked('RTCFrameCryptor'), RTCKeyProvider = locked('RTCKeyProvider'), RTCEncryptionManager = locked('RTCEncryptionManager')
const STATES = ['New', 'Ok', 'EncryptionFailed', 'DecryptionFailed', 'MissingKey', 'KeyRatcheted', 'InternalError']
const noKeys = new Proxy({}, { get: () => () => { new RTCKeyProvider() } })
export const RTCDataPacketCryptorFactory = noKeys, RTCFrameCryptorFactory = noKeys, CallFactory = { create: async () => ({ dispose: async () => true }) }
export const RTCFrameCryptorAlgorithm = { kAesGcm: 0 }, RTCEncryptionAlgorithm = { AES_GCM: 0 }, RTCEncryptionTrackType = {}, RTCKeyDerivationAlgorithm = { PBKDF2: 0, HKDF: 1 }, RTCFrameCryptorState = Object.fromEntries(STATES.map((name, index) => [`FrameCryptorState${name}`, index]))
export class RTCKeyProviderOptions { constructor(given) { Object.assign(this, given) } }
export const getEventAttributeValue = (target, type) => target[`on${type}`] ?? null, setEventAttributeValue = (target, type, run) => { target[`on${type}`] = run }

export function registerGlobals() {
  const all = { getUserMedia: mediaDevices.getUserMedia, getDisplayMedia: mediaDevices.getDisplayMedia, enumerateDevices: mediaDevices.enumerateDevices }
  // Only pages with https have one.
  if (navigator.mediaDevices) Object.assign(navigator.mediaDevices, all)
  else Object.defineProperty(navigator, 'mediaDevices', { configurable: true, writable: true, value: Object.assign(new EventTarget(), all) })
  Object.assign(window, { RTCPeerConnection, RTCErrorEvent })
}
