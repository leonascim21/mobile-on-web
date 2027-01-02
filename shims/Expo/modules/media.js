// Plays sound and films. What a demo can't load, because it only loads its own files, plays without a sound instead of failing.
import { resolve } from '../react-native/inside/pictures'
import { disk, lend, pathOf } from '../native/system/disk'
import { Emitter } from '../native/base'

/** The address of what `require` gives, of `{ uri }` or of an address. */
export const addressOf = source => (typeof source === 'string' ? source : resolve(source)?.uri)
/** Where the browser can load it, or nothing if it is a file of the phone that isn't there. */
export function toLoad(address) {
  if (!address) return
  if (/^(?:https?:|blob:|data:)/.test(address) || !/^(?:file:|\/private\/|\/var\/)/.test(address) && (/^\/?(?:app|assets)\//.test(address) || address.startsWith(new URL('.', location.href).pathname))) return address
  if (!/^(?:file:|\/)/.test(address)) return
  const path = pathOf(address)
  return disk.isFile(path) ? lend(address) : undefined
}

/** One sound or film. It sends `load`, `state`, `buffer`, `time`, `end` and `error`. */
export class Media extends Emitter {
  constructor(element = new Audio()) {
    super()
    this.element = element
    this.wants = false
    element.preload = 'auto'
    const on = (name, act) => element.addEventListener(name, () => { if (!this.pretends && this.address) act() })
    on('loadedmetadata', () => this.loaded({ duration: element.duration, width: element.videoWidth, height: element.videoHeight }))
    on('play', () => this.emit('state'))
    on('playing', () => { this.emit('buffer', false); this.emit('state') })
    on('pause', () => this.emit('state'))
    on('waiting', () => this.emit('buffer', true))
    on('ended', () => this.ended())
    on('error', () => this.fail())
    on('volumechange', () => this.emit('volume'))
    on('ratechange', () => this.emit('rate'))
  }
  /** `length` is how long it is as far as the app knows, for when it can't be loaded. */
  load(source, length) {
    this.unload()
    const given = addressOf(source)
    this.length = length
    this.address = toLoad(given)
    if (!this.address) { setTimeout(() => this.emit('error', new Error(given ? `The file “${given.split('/').pop()}” couldn’t be opened because there is no such file.` : 'There is nothing to play.'))); return }
    this.element.src = this.address
    this.element.load()
  }
  unload() {
    clearInterval(this.timer)
    Object.assign(this, { address: undefined, isLoaded: false, pretends: false, from: 0, since: undefined })
    if (this.element.src) { this.element.pause(); this.element.removeAttribute('src'); this.element.load() }
  }
  loaded(about) {
    if (this.isLoaded) return
    this.isLoaded = true
    this.about = about
    this.emit('load', about)
  }
  fail() {
    if (!/^https?:/.test(this.address) || new URL(this.address).origin === location.origin) return this.emit('error', new Error('The operation couldn’t be completed. This media format is not supported.'))
    this.pretends = true
    this.loaded({ duration: this.length > 0 ? this.length : this.element instanceof HTMLVideoElement ? 60 : 180, width: 1280, height: 720 })
    if (this.wants) this.play()
  }
  get duration() { const { duration } = this.about ?? {}; return Number.isFinite(duration) ? duration : 0 }
  get position() {
    if (!this.pretends) return this.element.currentTime || 0
    return Math.min(this.duration, this.since === undefined ? this.from : this.from + ((performance.now() - this.since) / 1000) * this.rate)
  }
  get buffered() { const { buffered } = this.element; return this.pretends ? this.duration : buffered.length ? buffered.end(buffered.length - 1) : 0 }
  get isPlaying() { return this.pretends ? this.since !== undefined : !this.element.paused }
  get rate() { return this.element.playbackRate }
  set rate(rate) { this.keep(); this.element.defaultPlaybackRate = this.element.playbackRate = Math.max(0.0625, Math.min(16, rate)) }
  /** Goes on counting from here. */
  keep() { if (this.pretends) { this.from = this.position; if (this.since !== undefined) this.since = performance.now() } }
  play() {
    this.wants = true
    if (!this.pretends) { if (this.address) this.element.play()?.catch(() => {}); return }
    if (this.since !== undefined) return
    if (this.from >= this.duration) this.from = 0
    this.since = performance.now()
    this.timer = setInterval(() => { if (this.position >= this.duration) this.ended() }, 100)
    this.emit('state')
  }
  pause() {
    this.wants = false
    if (!this.pretends) return this.element.pause()
    this.from = this.position
    this.since = undefined
    clearInterval(this.timer)
    this.emit('state')
  }
  seek(to) {
    const time = Math.max(0, this.duration ? Math.min(to, this.duration) : to)
    if (!this.pretends) { this.element.currentTime = time; return }
    this.from = time
    if (this.since !== undefined) this.since = performance.now()
  }
  ended() {
    if (this.loop) { this.seek(0); this.play(); if (!this.pretends) return this.emit('end'); this.since = performance.now(); return this.emit('end') }
    if (this.pretends) { this.from = this.duration; this.since = undefined; clearInterval(this.timer) }
    this.wants = false
    this.emit('end')
    this.emit('state')
  }
}
