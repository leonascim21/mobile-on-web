// Calls: the banner of one that comes in, and what the packages for them are told. Nobody is at the other end.
import { useEffect, useState } from 'react'
import { DeviceEventEmitter } from 'react-native'
import tokens from '../native/ExpoPushTokenManager'
import { name as appName } from '../native/system/app'
import { show, top, useSlide } from '../native/system/ui'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, body) => setTimeout(() => DeviceEventEmitter.emit(name, body))

// The sounds are made here: what rings, and what one hears while it rings at the other end.
let context, playing
const sounds = {
  ringtone: { length: 3, parts: [[0, 0.16, 659], [0.18, 0.16, 784], [0.36, 0.16, 988], [0.54, 0.32, 784], [1, 0.16, 659], [1.18, 0.16, 784], [1.36, 0.4, 1175]] },
  ringback: { length: 6, parts: [[0, 2, 440], [0, 2, 480]] }, busytone: { length: 1, times: 4, parts: [[0, 0.5, 480], [0, 0.5, 620]] },
}
function quiet() { if (!playing) return; clearInterval(playing.timer); playing.gain.disconnect(); playing = undefined }
function play(kind) {
  quiet()
  context ??= new AudioContext()
  context.resume().catch(() => {})
  const gain = new GainNode(context, { gain: 0.12 }), { length, parts, times = Infinity } = sounds[kind]
  gain.connect(context.destination)
  let left = times
  const once = () => {
    if (left-- <= 0) return quiet()
    for (const [from, long, frequency] of parts) {
      const tone = new OscillatorNode(context, { frequency }), edge = new GainNode(context, { gain: 0 }), start = context.currentTime + from
      edge.gain.setValueAtTime(0, start)
      edge.gain.linearRampToValueAtTime(1, start + 0.01)
      edge.gain.setValueAtTime(1, start + long - 0.03)
      edge.gain.linearRampToValueAtTime(0, start + long)
      tone.connect(edge).connect(gain)
      tone.start(start)
      tone.stop(start + long)
    }
  }
  playing = { gain, timer: setInterval(once, length * 1000) }
  once()
}

const phone = 'M6.6 3.5l2.6.3a1 1 0 0 1 .9.8l.6 3.1a1.2 1.2 0 0 1-.3 1.1L8.6 10.4a13 13 0 0 0 5 5l1.6-1.8a1.2 1.2 0 0 1 1.1-.3l3.1.6a1 1 0 0 1 .8.9l.3 2.6a1.4 1.4 0 0 1-1.4 1.6C10.8 19 5 13.2 5 4.9a1.4 1.4 0 0 1 1.6-1.4z'
function Incoming({ close, call, answer, refuse, ready }) {
  const [shown, leave] = useSlide(close), [isOver, over] = useState(false)
  useEffect(() => { ready(() => { over(true); leave() }) }, [])
  const button = (label, color, turn, act) => (
    <button aria-label={label} disabled={isOver} onClick={() => { over(true); leave(); act() }} style={{ width: 48, height: 48, borderRadius: 24, background: color, display: 'grid', placeItems: 'center', flex: 'none' }}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="#fff" style={{ transform: `rotate(${turn}deg)` }}><path d={phone} /></svg>
    </button>
  )
  return (
    <div role="alertdialog" aria-label={`Call from ${call.name}`} style={{ position: 'absolute', left: 8, right: 8, top: `calc(${top} - 2px)`, maxWidth: 420, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 40, background: '#000', color: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,.3)', pointerEvents: 'auto', transition: 'transform .42s cubic-bezier(.3, 1.15, .5, 1)', transform: shown ? 'none' : 'translateY(calc(-100% - 90px))' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, lineHeight: '18px', color: 'rgba(235,235,245,.6)' }}>{appName} {call.hasVideo ? 'Video' : 'Audio'}</div>
        <b style={{ display: 'block', fontSize: 19, lineHeight: '24px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{call.name}</b>
      </div>
      {button('Decline', '#ff3b30', 135, refuse)}{button('Accept', '#34c759', 0, answer)}
    </div>
  )
}

/** All that go on, by their id. */
const calls = new Map(), low = id => String(id).toLowerCase()
let speaker = false
const stopRinging = call => { call?.hide?.(); if (call?.rings) { call.rings = false; quiet() } }
function answer(id) {
  const call = calls.get(low(id))
  if (!call) return
  stopRinging(call)
  call.hasConnected = true
  emit('RNCallKeepPerformAnswerCallAction', { callUUID: low(id) })
  emit('RNCallKeepDidActivateAudioSession')
}
function end(id, isTold = true) {
  const call = calls.get(low(id))
  if (!call) return
  stopRinging(call)
  calls.delete(low(id))
  if (isTold) emit('RNCallKeepPerformEndCallAction', { callUUID: low(id) })
  if (call.hasConnected || call.outgoing) emit('RNCallKeepDidDeactivateAudioSession')
}
function displayIncomingCall(id, handle, handleType = 'number', hasVideo = false, name = '', holds = true, tones = true, groups = true, ungroups = true) {
  const call = { id, handle, name: name || handle, hasVideo, rings: true }, yes = value => (value ? '1' : '0')
  stopRinging(calls.get(low(id)))
  calls.set(low(id), call)
  play('ringtone')
  show(close => <Incoming {...{ close, call }} ready={hide => { if (calls.get(low(id)) === call && call.rings) call.hide = hide; else hide() }} answer={() => answer(id)} refuse={() => end(id)} />, { through: true })
  emit('RNCallKeepDidDisplayIncomingCall', { error: '', errorCode: '', callUUID: id, handle, localizedCallerName: name, hasVideo: yes(hasVideo), supportsHolding: yes(holds), supportsDTMF: yes(tones), supportsGrouping: yes(groups), supportsUngrouping: yes(ungroups), fromPushKit: '0', payload: '' })
}
provide({
  RNCallKeep: silent({
    displayIncomingCall, answerIncomingCall: answer, endCall: id => end(id), endAllCalls() { for (const id of [...calls.keys()]) end(id) }, reportEndCallWithUUID: id => end(id, false),
    startCall(id, handle, name, handleType, hasVideo) { calls.set(low(id), { id, handle, name, hasVideo, outgoing: true }); emit('RNCallKeepDidReceiveStartCallAction', { callUUID: low(id), handle, name }); emit('RNCallKeepDidActivateAudioSession') },
    reportConnectedOutgoingCallWithUUID(id) { const call = calls.get(low(id)); if (call) call.hasConnected = true },
    setMutedCall(id, muted) { emit('RNCallKeepDidPerformSetMutedCallAction', { muted, callUUID: low(id) }) }, setOnHold(id, hold) { const call = calls.get(low(id)); if (call) call.onHold = hold; emit('RNCallKeepDidToggleHoldAction', { hold, callUUID: low(id) }) },
    sendDTMF(id, digits) { emit('RNCallKeepDidPerformDTMFAction', { digits, callUUID: low(id) }) },
    isCallActive: async id => !!calls.get(low(id))?.hasConnected, getCalls: async () => [...calls].map(([callUUID, call]) => ({ callUUID, outgoing: !!call.outgoing, onHold: !!call.onHold, hasConnected: !!call.hasConnected, hasEnded: false })),
    getAudioRoutes: async () => [{ name: 'Speaker', type: 'Speaker', ...speaker && { selected: true } }, { name: 'iPhone Microphone', type: 'Phone', ...!speaker && { selected: true } }], setAudioRoute: async (id, name) => { speaker = name === 'Speaker'; return name },
    checkIfBusy: async () => calls.size > 0, checkSpeaker: async () => speaker, getInitialEvents: async () => [],
  }),
  InCallManager: silent({
    start(media, auto, ringback) { speaker = media === 'video'; if (ringback) play('ringback') }, stop(busytone) { if (busytone) play('busytone'); else quiet() },
    startRingtone: () => play('ringtone'), stopRingtone: quiet, startRingback: () => play('ringback'), stopRingback: quiet, setSpeakerphoneOn(on) { speaker = on }, setForceSpeakerphoneOn(on) { speaker = on === true || on === 1 }, getIsWiredHeadsetPluggedIn: async () => false,
    async getAudioUriJS() { throw Object.assign(new Error('getAudioUriJS() failed'), { code: 'error_code' }) },
  }),
  RNVoipPushNotificationManager: silent({ async registerVoipToken() { emit('RNVoipPushRemoteNotificationsRegisteredEvent', await tokens.getDevicePushTokenAsync()) } }),
})
