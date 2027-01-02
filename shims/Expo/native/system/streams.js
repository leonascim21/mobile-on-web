// What the camera and the microphone of the phone send into a call: the drawn scene, and a soft tune. The streams are the browser's own.
import { canvasOf } from '../../kit/canvas'
import { see } from './scene'
import { tune } from './sound'

const group = 'iPhone', back = { deviceId: 'com.apple.avfoundation.avcapturedevice.built-in_video:0', facing: 'environment', groupId: group, kind: 'videoinput', label: 'Back Camera' }
const front = { deviceId: 'com.apple.avfoundation.avcapturedevice.built-in_video:1', facing: 'user', groupId: group, kind: 'videoinput', label: 'Front Camera' }, voice = { deviceId: 'audio-1', facing: '', groupId: group, kind: 'audioinput', label: 'iPhone Microphone' }
export const devices = [back, front, voice]

/** A limit can be a number or a word, or an object that says how much it matters. */
const wish = (limits, name, otherwise) => { const one = [limits?.[name], limits?.mandatory?.[name]].find(value => value != null), value = one?.exact ?? one?.ideal ?? one?.max ?? one?.min ?? one; return (Array.isArray(value) ? value[0] : value) ?? otherwise }
const cameraFor = (limits, now = front) => devices.find(one => one.kind === 'videoinput' && one.deviceId === wish(limits, 'deviceId', limits?.optional?.find(other => other?.sourceId)?.sourceId)) ?? { user: front, environment: back }[wish(limits, 'facingMode')] ?? now

/** The tracks that come from this phone, with what each of them can be told. */
const own = new WeakMap()
export const isOwn = track => own.has(track)
/** All tracks by their id, which is how packages talk about them with their native half. */
const known = new Map()
export const know = track => { known.set(track.id, new WeakRef(track)) }
export const trackOf = id => known.get(id)?.deref()

/** Stays until nobody uses the track or a copy of it. */
function keep(track, about, all, end) {
  const copy = track.clone.bind(track), stop = track.stop.bind(track)
  own.set(track, about)
  know(track)
  all.add(track)
  Object.defineProperty(track, 'label', { configurable: true, get: () => about.device().label })
  return Object.assign(track, {
    getSettings: about.settings, getConstraints: about.limits, applyConstraints: async limits => about.apply(limits),
    clone: () => keep(copy(), about, all, end),
    stop() { stop(); all.delete(track); if (!all.size) end() },
  })
}

export function cameraTrack(limits) {
  let camera = cameraFor(limits), zoom = 1, told = limits === true ? {} : limits
  // A phone that is held upright sends upright pictures, whatever way the size is asked for.
  const sizes = [wish(limits, 'width', 1280), wish(limits, 'height', 720)], rate = Math.min(wish(limits, 'frameRate', 30), 30), canvas = canvasOf(Math.min(...sizes), Math.max(...sizes)), c = canvas.getContext('2d')
  const draw = () => see(c, { front: camera === front, zoom })
  draw()
  const timer = setInterval(draw, 1000 / rate), [track] = canvas.captureStream(rate).getVideoTracks()
  return keep(track, {
    device: () => camera, limits: () => told,
    settings: () => ({ deviceId: camera.deviceId, groupId: group, facingMode: camera.facing, width: canvas.width, height: canvas.height, aspectRatio: canvas.width / canvas.height, frameRate: rate }),
    apply(next) { told = next ?? {}; camera = cameraFor(next, camera); zoom = Math.max(1, wish(next, 'zoom', zoom)); draw() },
    turn() { camera = camera === front ? back : front; draw() },
  }, new Set(), () => clearInterval(timer))
}
/** From the front to the back, or the other way. */
export const turnCamera = track => own.get(track)?.turn?.()

let sounds
const context = () => {
  if (!sounds) {
    sounds = new AudioContext()
    // A page can only make sounds once someone touched it.
    const wake = () => { sounds.resume().catch(() => {}) }
    for (const name of ['pointerup', 'keydown']) window.addEventListener(name, wake, true)
    wake()
  }
  return sounds
}
export function microphoneTrack(limits) {
  const at = context(), length = Math.round(at.sampleRate * 3.2), buffer = at.createBuffer(1, length, at.sampleRate), source = at.createBufferSource(), out = at.createMediaStreamDestination()
  buffer.copyToChannel(tune(0, length, at.sampleRate), 0)
  Object.assign(source, { buffer, loop: true })
  source.connect(out)
  source.start()
  const [track] = out.stream.getAudioTracks(), told = limits === true ? {} : limits
  return keep(track, {
    device: () => voice, limits: () => told, apply() {},
    settings: () => ({ deviceId: voice.deviceId, groupId: group, sampleRate: at.sampleRate, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }),
  }, new Set(), () => { source.stop(); source.disconnect() })
}

/** Tells how loud a track is in each of some parts of its tones, from 0 to 1. Gives back what ends it. */
export function listen(track, { bands = 1, minFrequency = 0, maxFrequency = 8000, updateInterval = 40 }, tell) {
  const at = context(), ear = at.createAnalyser(), source = at.createMediaStreamSource(new MediaStream([track]))
  Object.assign(ear, { fftSize: 2048, smoothingTimeConstant: 0.5 })
  source.connect(ear)
  const levels = new Uint8Array(ear.frequencyBinCount), step = at.sampleRate / ear.fftSize, from = Math.floor(minFrequency / step), to = Math.ceil(maxFrequency / step)
  const timer = setInterval(() => {
    ear.getByteFrequencyData(levels)
    const part = Math.max(1, (to - from) / bands)
    tell(Array.from({ length: bands }, (_, index) => { const some = levels.subarray(Math.floor(from + index * part), Math.max(Math.floor(from + index * part) + 1, Math.floor(from + (index + 1) * part))); return some.length ? some.reduce((sum, one) => sum + one, 0) / some.length / 255 : 0 }))
  }, updateInterval)
  return () => { clearInterval(timer); source.disconnect() }
}
