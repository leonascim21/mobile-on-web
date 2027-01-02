// What plays sounds and films. Audio, video and the older AV package are all made of it.
import { Shared } from '../base'
import { config } from '../../about'
import { wav } from './sound'

export const sdk = Number.parseInt(config.sdkVersion, 10) || 99

// An iPhone plays at once. A browser only lets a page be heard after a touch, so until then things play silently.
const muffled = new Set()
const hear = () => { for (const one of muffled) { muffled.delete(one); one.element.muted = one.isMuted } }
for (const event of ['pointerup', 'keydown']) window.addEventListener(event, hear, true)
/** Whether the app lets anything be heard. */
let isOn = true
export const setOn = value => { isOn = value; if (!value) for (const one of playing) one.pause() }
const playing = new Set()

/** Something that plays. `tell` hears of every change: `load`, `fail`, `state`, `time` and `end`. */
export class Media {
  isMuted = false
  wants = false
  isLoaded = false
  error = null
  constructor(kind, tell) {
    this.element = Object.assign(document.createElement(kind), { playsInline: true, preload: 'auto' })
    const { element } = this, state = () => tell('state')
    // Some browsers only load what is in the page.
    element.style.cssText = 'width:100%;height:100%;display:block'
    const on = (event, work) => element.addEventListener(event, work)
    on('loadedmetadata', () => { this.isLoaded = true; if (this.start) { element.currentTime = this.start; this.start = 0 } tell('load') })
    on('error', () => { if (!this.uri) return; this.still(); this.isLoaded = false; this.error = 'The operation could not be completed'; this.wants = false; playing.delete(this); tell('fail') })
    on('ended', () => { this.still(); this.wants = false; playing.delete(this); tell('end') })
    for (const event of ['play', 'playing', 'pause', 'waiting', 'seeked', 'ratechange']) on(event, state)
    this.every(500)
    this.tell = tell
  }
  every(time) { this.interval = Math.max(time, 16); if (this.timer) { this.still(); this.tick() } }
  tick() { this.timer ??= setInterval(() => this.tell('time'), this.interval) }
  still() { clearInterval(this.timer); this.timer = undefined }
  load(uri, start = 0) {
    Object.assign(this, { uri, start, isLoaded: false, error: null })
    if (uri) this.element.src = uri
    else { this.element.removeAttribute('src'); this.element.load() }
    if (uri && this.wants) this.play()
  }
  get position() { return this.start || this.element.currentTime }
  set position(value) { if (this.isLoaded) this.element.currentTime = Math.max(0, value); else this.start = Math.max(0, value) }
  get length() { const { duration } = this.element; return Number.isFinite(duration) ? duration : 0 }
  get isPlaying() { return this.wants && !this.element.ended && this.isLoaded }
  get isWaiting() { return !!this.uri && !this.error && this.wants && this.element.readyState < 3 }
  get buffered() { const { buffered } = this.element; return buffered.length ? buffered.end(buffered.length - 1) : 0 }
  seek(value) {
    const { element } = this
    this.position = value
    return new Promise(done => { if (!this.isLoaded || !element.seeking) return done(); element.addEventListener('seeked', done, { once: true }); setTimeout(done, 1000) })
  }
  play() {
    if (!isOn) return
    this.wants = true
    playing.add(this)
    this.tick()
    if (!this.uri) return
    this.element.play().catch(({ name }) => {
      if (name !== 'NotAllowedError' || !this.wants) return
      muffled.add(this)
      this.element.muted = true
      this.element.play().catch(() => {})
    })
  }
  pause() { this.wants = false; playing.delete(this); this.still(); this.element.pause() }
  mute(value) { this.isMuted = value; if (!muffled.has(this)) this.element.muted = value }
  stop() { muffled.delete(this); this.pause(); this.load(null) }
}

export const uriFrom = source => (typeof source === 'string' ? source : source?.uri) || null

// Nobody is recorded. What a recording has in it is a soft tune of ours, as long as the recording took.
/** A recording that is being made. */
export class Take {
  time = 0
  get isRunning() { return this.since != null }
  get length() { return this.time + (this.isRunning ? Date.now() - this.since : 0) }
  run() { this.since ??= Date.now() }
  rest() { this.time = this.length; this.since = undefined }
  /** How loud it is, as someone who talks: in decibels below the loudest. */
  get level() { const at = this.length / 1000; return this.isRunning ? -32 + 9 * Math.sin(at * 7.3) + 6 * Math.sin(at * 17.1) + 4 * Math.sin(at * 2.1) : -160 }
  get bytes() { return wav(Math.min(this.length / 1000, 600)) }
}
export const microphone = { name: 'iPhone Microphone', type: 'MicrophoneBuiltIn', uid: 'Built-In Microphone' }

let count = 0
/** An object with a number of its own. */
export class Numbered extends Shared {
  __expo_shared_object_id__ = ++count
  get id() { return String(this.__expo_shared_object_id__) }
}
