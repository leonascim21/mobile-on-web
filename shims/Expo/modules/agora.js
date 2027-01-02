// The native half of Agora's video calls. Its servers only talk with Agora's own code, so what a demo has is the phone's side: the camera before a call, and an answer that the channel can't be joined.
import { useEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, View } from 'react-native'
import { cameraTrack, turnCamera } from '../native/system/streams'
import { provide, provideViews, silent } from '../react-native/NativeModules'

const states = { disconnected: 1, connecting: 2, failed: 5 }, refused = 17, emit = (event, data) => DeviceEventEmitter.emit('AgoraRtcNg:onEvent', { event: `RtcEngineEventHandler_${event}`, data: JSON.stringify(data), buffers: [] })
let phone = {}, watchers = new Set()
const set = more => { phone = { ...phone, ...more }; for (const one of watchers) one(phone) }
const reset = () => set({ hasVideo: false, isShown: false, isOn: true, isFront: true, isSpeaker: true, state: states.disconnected, connection: undefined })
reset()

const calls = {
  initialize: reset, release: reset, getVersion: () => ({ build: 1, version: '4.6.0' }),
  enableVideo: () => set({ hasVideo: true }), disableVideo: () => set({ hasVideo: false }),
  startPreview: () => { if (!phone.hasVideo) return -3; set({ isShown: true }) }, stopPreview: () => set({ isShown: false }),
  enableLocalVideo: ({ enabled }) => set({ isOn: enabled }), switchCamera: () => set({ isFront: !phone.isFront }),
  setEnableSpeakerphone: ({ speakerOn }) => { set({ isSpeaker: speakerOn }); setTimeout(emit, 0, 'onAudioRoutingChanged', { routing: speakerOn ? 3 : 1 }) }, isSpeakerphoneEnabled: () => phone.isSpeaker, getConnectionState: () => phone.state,
  joinChannel({ channelId, connection = { channelId }, uid = connection.localUid ?? 0 }) {
    const who = { channelId: connection.channelId ?? channelId, localUid: uid }
    set({ state: states.connecting, connection: who })
    setTimeout(() => emit('onConnectionStateChanged', { connection: who, state: states.connecting, reason: 0 }), 50)
    setTimeout(() => {
      if (phone.connection !== who) return
      set({ state: states.failed })
      emit('onConnectionStateChanged', { connection: who, state: states.failed, reason: 4 })
      emit('onError', { err: refused, msg: 'A demo can’t join a channel of Agora.' })
    }, 1500)
  },
  leaveChannel() {
    const { connection } = phone
    if (!connection) return
    set({ state: states.disconnected, connection: undefined })
    setTimeout(emit, 0, 'onLeaveChannel', { connection, stats: { duration: 0, userCount: 0 } })
  },
}
Object.assign(calls, { joinChannelEx: calls.joinChannel, leaveChannelEx: calls.leaveChannel, joinChannelWithUserAccount: calls.joinChannel })

const AgoraRtcSurfaceView = ({ callApi, style, zOrderMediaOverlay, zOrderOnTop, ...props }) => {
  const [now, next] = useState(phone), film = useRef(null), camera = useRef(null), { funcName = '', params = '{}' } = callApi ?? {}
  const { canvas = {} } = JSON.parse(params), isLocal = /setupLocalVideo/.test(funcName), isShown = isLocal && now.hasVideo && now.isOn && (now.isShown || !!now.connection), isFront = useRef(true)
  useEffect(() => { watchers.add(next); next(phone); return () => { watchers.delete(next) } }, [])
  useEffect(() => {
    if (!isShown) return
    camera.current = cameraTrack({ facingMode: phone.isFront ? 'user' : 'environment' })
    isFront.current = phone.isFront
    film.current.srcObject = new MediaStream([camera.current])
    film.current.play().catch(() => {})
    return () => camera.current.stop()
  }, [isShown])
  useEffect(() => { if (isShown && isFront.current !== now.isFront) { isFront.current = now.isFront; turnCamera(camera.current) } }, [now.isFront, isShown])
  return <View {...props} style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>{isShown && <video ref={film} muted playsInline autoPlay style={{ position: 'absolute', width: '100%', height: '100%', objectFit: canvas.renderMode === 2 ? 'contain' : 'cover', transform: now.isFront && canvas.mirrorMode !== 2 ? 'scaleX(-1)' : undefined }} />}</View>
}

provide({
  AgoraRtcNg: silent({
    newIrisApiEngine: () => true, destroyIrisApiEngine: () => true, pipIsSupported: () => false, pipIsAutoEnterSupported: () => false, isPipActivated: () => false, pipSetup: () => false, pipStart: () => false, pipStop() {}, pipDispose() {},
    callApi({ funcName, params }) {
      const name = /^RtcEngine(?:Ex)?_([A-Za-z]+)/.exec(funcName)?.[1], answer = calls[name]?.(JSON.parse(params || '{}'))
      return JSON.stringify({ result: answer ?? 0 })
    },
  }),
})
provideViews({ AgoraRtcSurfaceView, AgoraRtcTextureView: AgoraRtcSurfaceView })
