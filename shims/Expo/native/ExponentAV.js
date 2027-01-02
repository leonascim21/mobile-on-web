import { allow, CodedError, native } from './base'
import { add, caches, newName } from './system/disk'
import { Media, microphone, setOn, Take } from './system/media'
import { tune } from './system/sound'

/** Something that plays, as this package describes it. `tell` gets its status, and `fail` why it can’t play. */
export class Player {
  interval = 500
  correctsPitch = false
  pan = 0
  constructor(kind, tell, fail) {
    this.media = new Media(kind, event => {
      if (event === 'load') this.ready?.()
      if (event === 'fail') { this.broken?.(); fail?.(this.media.error) } else if (this.media.isLoaded) tell({ ...this.status, didJustFinish: event === 'end' && !this.media.element.loop })
    })
  }
  load({ uri }, status) {
    this.uri = uri
    return new Promise((done, fail) => {
      this.ready = () => { this.ready = this.broken = undefined; done(this.status) }
      this.broken = () => { this.ready = this.broken = undefined; fail(new CodedError('E_LOAD_ERROR', `This media format is not supported. - ${uri}`)) }
      this.media.load(uri)
      this.set(status)
    })
  }
  set({ progressUpdateIntervalMillis, positionMillis, rate, shouldCorrectPitch, volume, audioPan, isMuted, isLooping, shouldPlay } = {}) {
    const { media } = this, { element } = media
    if (progressUpdateIntervalMillis != null) media.every(this.interval = progressUpdateIntervalMillis)
    if (shouldCorrectPitch != null) element.preservesPitch = this.correctsPitch = shouldCorrectPitch
    if (rate) element.defaultPlaybackRate = element.playbackRate = Math.min(16, Math.max(0.1, rate))
    if (volume != null) element.volume = volume
    if (audioPan != null) this.pan = audioPan
    if (isMuted != null && isMuted !== media.isMuted) media.mute(isMuted)
    if (isLooping != null) element.loop = isLooping
    const isThere = positionMillis != null && Math.abs(media.position * 1000 - positionMillis) > 1 ? media.seek(positionMillis / 1000) : undefined
    if (shouldPlay != null && shouldPlay !== media.wants) shouldPlay ? media.play() : media.pause()
    return isThere
  }
  async change(status) { await this.set(status); return this.status }
  get status() {
    const { media, interval, correctsPitch, pan, uri } = this, { element } = media
    if (!media.isLoaded) return { isLoaded: false }
    return {
      isLoaded: true, uri, progressUpdateIntervalMillis: interval, durationMillis: Math.round(media.length * 1000), positionMillis: Math.round(media.position * 1000), playableDurationMillis: Math.round(media.buffered * 1000), shouldPlay: media.wants, isPlaying: media.isPlaying && !media.isWaiting, isBuffering: media.isWaiting,
      rate: element.playbackRate, shouldCorrectPitch: correctsPitch, pitchCorrectionQuality: 'Varispeed', volume: element.volume, isMuted: media.isMuted, audioPan: pan, isLooping: element.loop, didJustFinish: false,
    }
  }
}

const sounds = new Map()
/** The player in a view, by what the view’s `ref` has. */
export const films = new Map()
const film = view => films.get(view) ?? Promise.reject(new CodedError('E_VIDEO_TAGINCORRECT', 'Invalid view returned from registry'))
let count = 0, take
const needTake = () => { if (!take) throw new CodedError('E_AUDIO_NORECORDER', 'Recorder does not exist.') }
const taken = () => { needTake(); return { canRecord: true, isRecording: take.isRunning, durationMillis: Math.round(take.length), ...take.isMetered && { metering: take.level } } }
// Where sounds are looked into. It is a function of the page on a phone too.
globalThis.__EXAV_setOnAudioSampleReceivedCallback = (key, tell) => {
  const sound = sounds.get(key)
  clearInterval(sound?.sampler)
  if (sound && tell) sound.sampler = setInterval(() => { const { media } = sound; if (media.isPlaying) tell({ channels: [{ frames: [...tune(Math.round(media.position * 44100), 1024, 44100)] }], timestamp: media.position }) }, 50)
}

const module = native('ExponentAV', {
  Qualities: {}, getPermissionsAsync: allow(), requestPermissionsAsync: allow(), async setAudioMode() {}, setAudioIsEnabled: async value => setOn(value),
  async loadForSound(source, status) {
    const key = ++count, player = new Player('audio', status => module.emit('didUpdatePlaybackStatus', { key, status }), error => module.emit('ExponentAV.onError', { key, error }))
    sounds.set(key, player)
    return [key, await player.load(source, status)]
  },
  async unloadForSound(key) { const player = sounds.get(key); clearInterval(player?.sampler); player?.media.stop(); sounds.delete(key); return { isLoaded: false } },
  getStatusForSound: async key => sounds.get(key)?.status ?? { isLoaded: false }, setStatusForSound: async (key, status) => sounds.get(key).change(status), replaySound: async (key, status) => sounds.get(key).change(status),
  loadForVideo: async (view, source, status) => (await film(view)).load(source, status), async unloadForVideo(view) { (await film(view)).media.load(null); return { isLoaded: false } },
  getStatusForVideo: async view => (await film(view)).status, setStatusForVideo: async (view, status) => (await film(view)).change(status), replayVideo: async (view, status) => (await film(view)).change(status),
  async prepareAudioRecorder({ isMeteringEnabled, ios: { extension } }) {
    take = Object.assign(new Take(), { isMetered: isMeteringEnabled, name: `recording-${newName(extension.slice(1))}` })
    take.uri = add(`${caches}AV/`, new Uint8Array(), take.name)
    return { uri: take.uri, status: { ...taken(), canRecord: true } }
  },
  async startAudioRecording() { needTake(); take.run(); return taken() }, async pauseAudioRecording() { needTake(); take.rest(); return taken() },
  async stopAudioRecording() { needTake(); take.rest(); add(`${caches}AV/`, take.bytes, take.name); return { ...taken(), canRecord: false } },
  async unloadAudioRecorder() { take = undefined }, getAudioRecordingStatus: async () => taken(), getAvailableInputs: async () => [microphone], getCurrentInput: async () => microphone, async setInput() {},
})
export default module
