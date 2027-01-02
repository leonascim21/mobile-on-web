import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { native } from './base'
import { Media, Numbered, sdk, uriFrom } from './system/media'
import { Film } from './system/player'
import { picturesOf, Still } from './system/stills'

/** By number, which is how a view is given its player. */
const players = new Map()
class VideoPlayer extends Numbered {
  allowsExternalPlayback = true
  audioMixingMode = 'auto'
  targetOffsetFromLive = 0
  keepScreenOnWhilePlaying = true
  showNowPlayingNotification = false
  staysActiveInBackground = false
  bufferOptions = {}
  subtitleTrack = null
  availableAudioTracks = []
  availableSubtitleTracks = []
  maxResolution = null
  isExternalPlaybackActive = false
  seekTolerance = {}
  scrubbingModeOptions = {}
  currentLiveTimestamp = null
  currentOffsetFromLive = null
  isLive = false
  known = { playing: false, status: 'idle' }
  constructor(source) {
    super()
    players.set(this.__expo_shared_object_id__, this)
    this.media = new Media('video', event => this.hear(event))
    this.media.every(0x7fffffff)
    this.open(source)
  }
  // Older packages gave the values themselves, not an object.
  say(event, now, old, names, ...more) { this.emit(event, ...sdk < 52 ? [now, old, ...more] : [{ [names[0]]: now, [names[1]]: old, ...more[0] && { error: more[0] } }]) }
  hear(event) {
    const { known, playing, status, media } = this
    if (status !== known.status) { const old = known.status; known.status = status; this.say('statusChange', status, old, ['status', 'oldStatus'], ...media.error ? [{ message: media.error }] : []) }
    if (event === 'load') { this.emit('sourceLoad', { videoSource: this.source, duration: this.duration, availableVideoTracks: this.availableVideoTracks, availableSubtitleTracks: [], availableAudioTracks: [] }); if (sdk >= 52) this.emit('videoTrackChange', { videoTrack: this.videoTrack, oldVideoTrack: null }) }
    if (playing !== known.playing) { known.playing = playing; this.say('playingChange', playing, !playing, ['isPlaying', 'oldIsPlaying']) }
    if (event === 'time' && this.every) this.emit('timeUpdate', { currentTime: this.currentTime, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: this.bufferedPosition })
    if (event === 'end') this.emit('playToEnd')
  }
  open(source) {
    const old = this.source
    this.source = source ?? null
    this.media.load(uriFrom(source))
    if (old !== undefined) this.say('sourceChange', this.source, old, ['source', 'oldSource'])
    setTimeout(() => this.hear('state'))
  }
  get playing() { return this.media.isPlaying }
  get status() { const { media } = this; return media.error ? 'error' : !media.uri ? 'idle' : media.isLoaded ? 'readyToPlay' : 'loading' }
  get loop() { return this.media.element.loop }
  set loop(value) { this.media.element.loop = value }
  get muted() { return this.media.isMuted }
  set muted(value) { const old = this.muted; this.media.mute(value); if (value !== old) this.loudness(this.volume, old) }
  get volume() { return this.media.element.volume }
  set volume(value) { const old = this.volume; this.media.element.volume = Math.min(1, Math.max(0, value)); if (old !== this.volume) this.loudness(old, this.muted) }
  loudness(volume, isMuted) {
    if (sdk < 52) this.emit('volumeChange', { volume: this.volume, isMuted: this.muted }, { volume, isMuted })
    else if (volume !== this.volume) this.say('volumeChange', this.volume, volume, ['volume', 'oldVolume'])
    else this.say('mutedChange', this.muted, isMuted, ['muted', 'oldMuted'])
  }
  get playbackRate() { return this.media.element.playbackRate }
  set playbackRate(value) { const old = this.playbackRate; this.media.element.playbackRate = Math.min(16, Math.max(0, value)); if (old !== this.playbackRate) this.say('playbackRateChange', this.playbackRate, old, ['playbackRate', 'oldPlaybackRate']) }
  get preservesPitch() { return this.media.element.preservesPitch }
  set preservesPitch(value) { this.media.element.preservesPitch = value }
  get currentTime() { return this.media.position }
  set currentTime(value) { this.media.position = value }
  get duration() { return this.media.length }
  get bufferedPosition() { return this.media.isLoaded ? this.media.buffered : -1 }
  get timeUpdateEventInterval() { return this.every ?? 0 }
  set timeUpdateEventInterval(seconds) { this.every = seconds; this.media.every(seconds ? seconds * 1000 : 0x7fffffff) }
  get videoTrack() { const { videoWidth: width, videoHeight: height } = this.media.element; return width ? { id: '1', url: null, size: { width, height }, mimeType: 'video/avc', isSupported: true, bitrate: null, averageBitrate: null, peakBitrate: null, frameRate: null, videoRange: 'sdr' } : null }
  get availableVideoTracks() { return [this.videoTrack].filter(Boolean) }
  play() { this.media.play(); this.hear('state') }
  pause() { this.media.pause(); this.hear('state') }
  replace(source) { this.open(source) }
  async replaceAsync(source) { this.open(source) }
  seekBy(seconds) { this.currentTime += seconds }
  replay() { this.currentTime = 0; this.play() }
  generateThumbnailsAsync(times, options) { return picturesOf(this.media.uri, [times].flat(), options) }
  release() { players.delete(this.__expo_shared_object_id__); this.media.stop(); this.media.element.remove() }
}

const View = forwardRef(function View({ player, nativeControls = true, contentFit, contentPosition, requiresLinearPlayback, onFullscreenEnter, onFullscreenExit, onPictureInPictureStart, onPictureInPictureStop, onFirstFrameRender, ...rest }, ref) {
  const film = useRef(), media = players.get(player)?.media
  useEffect(() => {
    if (!media || !onFirstFrameRender) return
    if (media.element.readyState > 1) return onFirstFrameRender()
    media.element.addEventListener('loadeddata', onFirstFrameRender, { once: true })
    return () => media.element.removeEventListener('loadeddata', onFirstFrameRender)
  }, [media])
  useImperativeHandle(ref, () => ({
    async enterFullscreen() { film.current.open() }, exitFullscreen: () => film.current.leave(),
    async startPictureInPicture() { onPictureInPictureStart?.() }, async stopPictureInPicture() { onPictureInPictureStop?.() },
  }))
  return <Film ref={film} media={media} controls={nativeControls} fit={contentFit} at={contentPosition} canSkip={!requiresLinearPlayback} onFull={step => { if (step === 0) onFullscreenEnter?.(); if (step === 3) onFullscreenExit?.() }} {...rest} />
})
export const views = { VideoView: View, VideoAirPlayButtonView: () => null, default: View }

export default native('ExpoVideo', { VideoPlayer, VideoThumbnail: Still, isPictureInPictureSupported: () => false, clearVideoCacheAsync: async () => {}, setVideoCacheSizeAsync: async () => {}, getCurrentVideoCacheSize: () => 0 })
