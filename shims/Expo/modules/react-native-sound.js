const { addressOf, Media } = require('./media')
const { bundle, caches, documents, home } = require('../native/system/disk')

const folder = uri => decodeURIComponent(uri.slice('file://'.length, -1))

class Sound {
  static MAIN_BUNDLE = folder(bundle)
  static DOCUMENT = folder(documents)
  static LIBRARY = `${folder(home)}/Library`
  static CACHES = folder(caches)
  static setActive() {}
  static setCategory() {}
  static setMode() {}
  static enable() {}

  constructor(file, base, done) {
    const finish = typeof base === 'function' ? base : done, address = addressOf(file), media = this.media = new Media()
    this.loops = 0
    this.pan = 0
    this.pitch = 1
    media.addListener('load', () => finish?.(null, { duration: media.duration, numberOfChannels: 2 }))
    media.addListener('error', error => { this.error = error; finish?.({ code: 'ENSOSSTATUSERRORDOMAIN-43', message: error.message, domain: 'NSOSStatusErrorDomain' }, {}); this.finish(false) })
    media.addListener('end', () => { if (this.left) { this.left--; media.seek(0); media.play() } else this.finish(true) })
    media.load(typeof base === 'string' && base && !/^(?:https?:|data:|blob:)/.test(address) ? `${base}/${address}` : address)
  }
  finish(isDone) { const { onEnd } = this; this.onEnd = undefined; onEnd?.(isDone) }
  isLoaded() { return !!this.media.isLoaded }
  isPlaying() { return this.media.isPlaying }
  play(onEnd) {
    if (this.media.isLoaded || this.media.address) { this.onEnd = onEnd; this.left = this.loops; this.media.loop = this.loops < 0; this.media.play() } else onEnd?.(false)
    return this
  }
  pause(done) { this.media.pause(); done?.(); return this }
  stop(done) { this.media.pause(); this.media.seek(0); done?.(); return this }
  reset() { return this }
  release() { this.media.unload(); return this }
  getFilename() { return this.media.address }
  getNumberOfChannels() { return this.media.isLoaded ? 2 : -1 }
  getDuration() { return this.media.isLoaded ? this.media.duration : -1 }
  getCurrentTime(done) { done?.(this.media.position, this.media.isPlaying) }
  setCurrentTime(time) { this.media.seek(time); return this }
  getVolume() { return this.media.element.volume }
  setVolume(volume) { this.media.element.volume = Math.max(0, Math.min(1, volume)); return this }
  getPan() { return this.pan }
  setPan(pan) { this.pan = pan; return this }
  getNumberOfLoops() { return this.loops }
  setNumberOfLoops(loops) { this.loops = this.left = loops; this.media.loop = loops < 0; return this }
  getSpeed() { return this.media.rate }
  setSpeed(speed) { this.media.rate = speed; return this }
  getPitch() { return this.pitch }
  setPitch(pitch) { this.pitch = pitch; return this }
  getSystemVolume(done) { done?.(1) }
  setSystemVolume() { return this }
  enableInSilenceMode() {}
  setCategory() {}
  setSpeakerphoneOn() {}
  setSpeakerPhone() {}
}
// For `import Sound from`, `import * as Sound` and `require` alike.
Sound.default = Sound
Sound.Sound = Sound
module.exports = Sound
