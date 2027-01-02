import { allow, native } from './base'
import { add, caches, documents, newName } from './system/disk'
import { Media, microphone, Numbered, sdk, setOn, Take, uriFrom } from './system/media'
import { tune } from './system/sound'

class AudioPlayer extends Numbered {
  shouldCorrectPitch = true
  isAudioSamplingSupported = true
  constructor(source, interval = 500) {
    super()
    this.media = new Media('audio', event => this.hear(event))
    this.media.every(interval)
    this.media.load(uriFrom(source))
  }
  hear(event) { this.emit('playbackStatusUpdate', { ...this.currentStatus, didJustFinish: event === 'end' }) }
  get playing() { return this.media.isPlaying }
  get paused() { return !this.media.isPlaying }
  get muted() { return this.media.isMuted }
  set muted(value) { this.media.mute(value) }
  get loop() { return this.media.element.loop }
  set loop(value) { this.media.element.loop = value }
  get volume() { return this.media.element.volume }
  set volume(value) { this.media.element.volume = Math.min(1, Math.max(0, value)) }
  get playbackRate() { return this.media.element.playbackRate }
  get isLoaded() { return this.media.isLoaded }
  get isBuffering() { return this.media.isWaiting }
  get currentTime() { return this.media.position }
  get duration() { return this.media.length }
  get currentStatus() {
    const { media } = this, { isPlaying } = media
    return {
      id: this.id, currentTime: media.position, playbackState: media.error ? 'failed' : media.isLoaded ? 'readyToPlay' : 'unknown', timeControlStatus: isPlaying ? 'playing' : media.isWaiting ? 'waitingToPlayAtSpecifiedRate' : 'paused', reasonForWaitingToPlay: media.isWaiting ? 'toMinimizeStalls' : 'unknown',
      mute: media.isMuted, duration: media.length, playing: isPlaying, loop: this.loop, didJustFinish: false, isBuffering: media.isWaiting, isLoaded: media.isLoaded, playbackRate: isPlaying ? this.playbackRate : 0, shouldCorrectPitch: this.shouldCorrectPitch, isLive: false, currentOffsetFromLive: null, error: media.error,
    }
  }
  play() { this.media.play(); this.sample() }
  pause() { this.media.pause() }
  replace(source) { this.media.load(uriFrom(source)) }
  seekTo(seconds) { return this.media.seek(seconds) }
  setPlaybackRate(rate) { this.media.element.playbackRate = Math.min(Math.max(rate, 0.1), 2); this.media.element.preservesPitch = this.shouldCorrectPitch }
  setAudioSamplingEnabled(isOn) { this.samples = isOn; this.sample() }
  // A browser doesn't let a page look into sounds from elsewhere, so what moves with the music is a tune of ours.
  sample() {
    clearInterval(this.sampler)
    if (!this.samples || !this.media.wants) return
    this.sampler = setInterval(() => { if (this.playing) this.emit('audioSampleUpdate', { channels: [{ frames: [...tune(Math.round(this.currentTime * 44100), 1024, 44100)] }], timestamp: this.currentTime }); else if (!this.media.wants) clearInterval(this.sampler) }, 50)
  }
  setActiveForLockScreen() {} updateLockScreenMetadata() {} clearLockScreenControls() {}
  remove() { clearInterval(this.sampler); this.media.stop() }
  release() { this.remove() }
}

class AudioPlaylist extends Numbered {
  currentIndex = 0
  constructor(sources = [], interval = 500, loop = 'none') {
    super()
    Object.assign(this, { all: [...sources], loop })
    this.media = new Media('audio', event => (event === 'end' ? this.ended() : this.hear()))
    this.media.every(interval)
    this.open(0)
  }
  hear(more) { this.emit('playlistStatusUpdate', { ...this.currentStatus, didJustFinish: false, ...more }) }
  ended() {
    const isLast = this.currentIndex === this.all.length - 1
    if (this.loop !== 'single' && isLast && this.loop !== 'all') return this.hear({ didJustFinish: true })
    this.media.wants = true
    this.skipTo(this.loop === 'single' ? this.currentIndex : (this.currentIndex + 1) % this.all.length)
  }
  open(index) { this.currentIndex = index; this.media.load(uriFrom(this.all[index])) }
  get trackCount() { return this.all.length }
  get sources() { return this.all.map(one => ({ uri: uriFrom(one), name: one?.name })) }
  get playing() { return this.media.isPlaying }
  get muted() { return this.media.isMuted }
  set muted(value) { this.media.mute(value) }
  get volume() { return this.media.element.volume }
  set volume(value) { this.media.element.volume = value }
  get playbackRate() { return this.media.element.playbackRate }
  set playbackRate(value) { this.media.element.defaultPlaybackRate = this.media.element.playbackRate = value }
  get isLoaded() { return this.media.isLoaded }
  get isBuffering() { return this.media.isWaiting }
  get currentTime() { return this.media.position }
  get duration() { return this.media.length }
  get currentStatus() {
    const { id, currentIndex, trackCount, currentTime, duration, playing, isBuffering, isLoaded, playbackRate, muted, volume, loop } = this
    return { id, currentIndex, trackCount, currentTime, duration, playing, isBuffering, isLoaded, playbackRate, muted, volume, loop, didJustFinish: false }
  }
  play() { this.media.play() }
  pause() { this.media.pause() }
  next() { const next = this.currentIndex + 1; if (next < this.all.length) this.skipTo(next); else if (this.loop === 'all') this.skipTo(0) }
  previous() { if (this.currentIndex) this.skipTo(this.currentIndex - 1); else if (this.loop === 'all') this.skipTo(this.all.length - 1) }
  skipTo(index) {
    if (!this.all[index]) return
    const previousIndex = this.currentIndex
    this.open(index)
    this.emit('trackChanged', { previousIndex, currentIndex: index })
  }
  seekTo(seconds) { return this.media.seek(seconds) }
  add(source) { this.insert(source, this.all.length) }
  insert(source, index) { this.all.splice(index, 0, source); if (this.all.length === 1) this.open(0); else if (index <= this.currentIndex) this.currentIndex++; this.hear() }
  remove(index) {
    this.all.splice(index, 1)
    if (index < this.currentIndex) this.currentIndex--
    else if (index === this.currentIndex) this.open(Math.min(index, Math.max(0, this.all.length - 1)))
    this.hear()
  }
  clear() { this.all = []; this.media.pause(); this.open(0); this.hear() }
  setActiveForLockScreen() {} updateLockScreenMetadata() {} clearLockScreenControls() {}
  destroy() { this.media.stop() }
  release() { this.destroy() }
}

class AudioRecorder extends Numbered {
  uri = null
  constructor(options = {}) { super(); this.options = options; this.take = new Take() }
  get isRecording() { return this.take.isRunning }
  get currentTime() { return this.take.length / 1000 }
  async prepareToRecordAsync(options) {
    Object.assign(this.options, options)
    this.take = new Take()
    const { directory, fileName, extension = '.m4a' } = this.options
    this.uri = add(directory === 'document' ? documents : `${caches}${sdk < 55 ? 'ExpoAudio' : 'Audio'}/`, new Uint8Array(), fileName ?? `recording-${newName(extension.replace('.', ''))}`)
    this.isReady = true
  }
  record({ forDuration, atTime = 0 } = {}) {
    if (!this.isReady) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => { this.take.run(); if (forDuration) this.timer = setTimeout(() => this.stop(), forDuration * 1000) }, atTime * 1000)
    if (!atTime) this.take.run()
  }
  recordForDuration(forDuration) { this.record({ forDuration }) }
  startRecordingAtTime(atTime) { this.record({ atTime }) }
  pause() { clearTimeout(this.timer); this.take.rest() }
  async stop() {
    if (!this.isReady) return
    this.pause()
    this.isReady = false
    add(this.uri.slice(0, this.uri.lastIndexOf('/') + 1), this.take.bytes, decodeURIComponent(this.uri.split('/').pop()))
    this.emit('recordingStatusUpdate', { id: this.id, isFinished: true, hasError: false, error: null, url: this.uri })
  }
  getStatus() { return { canRecord: !!this.isReady, isRecording: this.isRecording, durationMillis: Math.round(this.take.length), fileSize: Math.round(this.take.length * 16), mediaServicesDidReset: false, ...this.options.isMeteringEnabled && { metering: this.take.level }, url: this.uri } }
  getAvailableInputs() { return [microphone] }
  async getCurrentInput() { return microphone }
  setInput() {}
  release() { clearTimeout(this.timer) }
}

class AudioStream extends Numbered {
  isStreaming = false
  constructor({ sampleRate = 44100, channels = 1, encoding = 'float32' } = {}) { super(); Object.assign(this, { sampleRate, channels, encoding }) }
  async start() {
    if (this.isStreaming) return
    this.tell(true)
    let at = 0
    this.timer = setInterval(() => {
      const length = Math.round(this.sampleRate / 10), one = tune(at, length, this.sampleRate), all = Float32Array.from({ length: length * this.channels }, (_, index) => one[Math.floor(index / this.channels)])
      this.emit('audioStreamBuffer', { data: this.encoding === 'int16' ? Int16Array.from(all, value => value * 32767).buffer : all.buffer, sampleRate: this.sampleRate, channels: this.channels, timestamp: at / this.sampleRate })
      at += length
    }, 100)
  }
  tell(isStreaming) { this.isStreaming = isStreaming; this.emit('audioStreamStatus', { isStreaming }) }
  stop() { clearInterval(this.timer); if (this.isStreaming) this.tell(false) }
  async startFileRecordingAsync({ uri, directory } = {}) {
    this.take = new Take()
    this.take.run()
    this.file = uri ?? `${directory === 'document' ? documents : caches}${newName('wav')}`
    return { uri: this.file }
  }
  async stopFileRecordingAsync() {
    this.take.rest()
    const { bytes, length } = this.take, { sampleRate, channels, encoding, file } = this
    add(file.slice(0, file.lastIndexOf('/') + 1), bytes, decodeURIComponent(file.split('/').pop()))
    return { uri: file, duration: length / 1000, size: bytes.length, sampleRate, channels, encoding }
  }
  release() { this.stop() }
}

const ready = new Set()
export default native('ExpoAudio', {
  AudioPlayer, AudioPlaylist, AudioRecorder, AudioStream, setIsAudioActiveAsync: async isOn => setOn(isOn), async setAudioModeAsync() {},
  getRecordingPermissionsAsync: allow(), requestRecordingPermissionsAsync: allow(), requestNotificationPermissionsAsync: allow(),
  async preload(source) { const uri = uriFrom(source); if (uri) ready.add(uri) }, async clearPreloadedSource(source) { ready.delete(uriFrom(source)) }, async clearAllPreloadedSources() { ready.clear() }, getPreloadedSources: async () => [...ready],
})
