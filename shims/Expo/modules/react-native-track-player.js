import { DeviceEventEmitter } from 'react-native'
import { provide } from '../react-native/NativeModules'
import { addressOf, Media } from './media'

const media = new Media(), emit = (name, body) => DeviceEventEmitter.emit(name, body)
let isReady = false, queue = [], index = -1, state = 'none', wants = false, repeat = 0, problem, options = {}, timer

const fail = (code, message) => { throw Object.assign(new Error(message), { code }) }
const needed = () => { if (!isReady) fail('player_not_initialized', 'The player is not initialized. Call setupPlayer first.') }
const known = at => { needed(); if (!(at >= 0 && at < queue.length)) fail('index_out_of_bounds', 'The track index is out of bounds') }
const about = () => ({ state, ...state === 'error' && { error: { code: 'ios_failed_to_load_resource', message: problem?.message } } })
const progress = () => ({ position: media.position, duration: media.duration || queue[index]?.duration || 0, buffered: media.buffered })

function become(next) {
  if (next === state) return
  state = next
  emit('playback-state', about())
  if (navigator.mediaSession) navigator.mediaSession.playbackState = next === 'playing' ? 'playing' : ['none', 'stopped'].includes(next) ? 'none' : 'paused'
}
function want(next) {
  if (wants === next) return
  wants = next
  emit('playback-play-when-ready-changed', { playWhenReady: next })
}
function tellSystem() {
  const { title, artist, album, artwork } = queue[index] ?? {}
  if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = index < 0 ? null : new window.MediaMetadata({ title, artist, album, artwork: addressOf(artwork) ? [{ src: new URL(addressOf(artwork), location.href).href }] : [] })
}
/** Goes to another track, and plays it if one was playing. */
function go(next, { from = -1, lastPosition = media.position, last = { index, track: queue[index] } } = {}) {
  index = next
  const track = queue[index]
  emit('playback-active-track-changed', { lastIndex: last.index < 0 ? undefined : last.index, lastTrack: last.track, lastPosition, index: track && index, track })
  emit('playback-track-changed', { track: last.index < 0 ? null : last.index, position: lastPosition, nextTrack: track ? index : null })
  tellSystem()
  if (!track) { media.unload(); return become('none') }
  become('loading')
  media.load(track.url, track.duration)
  media.start = from
  if (wants) media.play()
}
const start = () => { if (media.start > 0) { media.seek(media.start); media.start = 0 } }
media.addListener('load', () => { start(); become('ready'); if (wants) media.play(); else become('paused') })
media.addListener('buffer', isWaiting => { if (isWaiting && media.isLoaded && media.isPlaying) become('buffering') })
media.addListener('state', () => { if (media.isLoaded && (media.isPlaying || !['stopped', 'ended', 'none'].includes(state))) become(media.isPlaying ? 'playing' : 'paused') })
media.addListener('error', error => { problem = error; become('error'); emit('playback-error', { error: error.message, code: 'ios_failed_to_load_resource', message: error.message }) })
media.addListener('end', () => {
  if (repeat === 1) { media.seek(0); return media.play() }
  const next = index + 1 < queue.length ? index + 1 : repeat === 2 ? 0 : -1
  if (next >= 0) return go(next)
  become('ended')
  emit('playback-queue-ended', { track: index, position: media.position })
})

const resume = () => { needed(); want(true); if (index >= 0) { if (state === 'ended') media.seek(0); if (!media.address) media.load(queue[index].url, queue[index].duration); media.play() } }
const halt = () => { needed(); want(false); media.pause() }
function add(tracks, before = -1) {
  needed()
  const at = before < 0 || before > queue.length ? queue.length : before, wasEmpty = index < 0
  queue.splice(at, 0, ...tracks)
  if (wasEmpty && queue.length) go(0)
  else if (at <= index) index += tracks.length
  return at
}
const step = (by, from) => {
  needed()
  const next = repeat === 2 ? (index + by + queue.length) % queue.length : index + by
  if (!queue[next]) fail(by > 0 ? 'queue_exhausted' : 'no_previous_track', by > 0 ? 'There is no tracks left to play' : 'There is no previous track')
  go(next, { from })
}

const TrackPlayer = {
  setupPlayer: async ({ autoHandleInterruptions: _, ...rest } = {}) => {
    if (isReady) fail('player_already_initialized', 'The player has already been initialized via setupPlayer.')
    isReady = true
    options = rest
  },
  isServiceRunning: async () => isReady,
  updateOptions: async next => {
    options = { ...options, ...next }
    clearInterval(timer)
    if (options.progressUpdateEventInterval > 0) timer = setInterval(() => { if (media.isPlaying) emit('playback-progress-updated', { ...progress(), track: index }) }, options.progressUpdateEventInterval * 1000)
    // The browser’s own controls of what plays, and the keys of a keyboard for it.
    const can = name => (options.capabilities ?? []).includes(name), jump = kind => ({ interval: options[`${kind}JumpInterval`] ?? options.jumpInterval ?? 15 })
    const keys = { play: ['play', 'remote-play'], pause: ['pause', 'remote-pause'], stop: ['stop', 'remote-stop'], nexttrack: ['next', 'remote-next'], previoustrack: ['previous', 'remote-previous'], seekto: ['seek', 'remote-seek', ({ seekTime }) => ({ position: seekTime })], seekforward: ['jumpForward', 'remote-jump-forward', () => jump('forward')], seekbackward: ['jumpBackward', 'remote-jump-backward', () => jump('backward')] }
    for (const [key, [name, event, body]] of Object.entries(keys)) try { navigator.mediaSession?.setActionHandler(key, can(name) ? told => emit(event, body?.(told)) : null) } catch { /* A key that this browser doesn’t know. */ }
  },
  add: async (tracks, before) => add(tracks, before),
  load: async track => { needed(); if (index < 0) return add([track]); const last = { index, track: queue[index] }; queue[index] = track; go(index, { last }) },
  move: async (from, to) => { known(from); known(to); const current = queue[index], [one] = queue.splice(from, 1); queue.splice(to, 0, one); index = queue.indexOf(current) },
  remove: async indexes => {
    for (const at of indexes) known(at)
    const last = { index, track: queue[index] }, kept = queue.filter((_, at) => !indexes.includes(at)), before = indexes.filter(at => at < index).length, isGone = indexes.includes(index)
    queue = kept
    if (isGone) go(kept.length ? (index - before) % kept.length : -1, { last })
    else index -= before
  },
  removeUpcomingTracks: async () => { needed(); queue.length = index + 1 },
  skip: async (to, from) => { known(to); go(to, { from }) },
  skipToNext: async from => step(1, from),
  skipToPrevious: async from => step(-1, from),
  reset: async () => { needed(); want(false); const last = { index, track: queue[index] }; queue = []; if (last.index >= 0) go(-1, { last }); media.unload(); become('none') },
  play: async () => resume(), pause: async () => halt(), retry: async () => { needed(); if (index >= 0) go(index) },
  stop: async () => { needed(); want(false); state = 'stopping'; media.pause(); media.seek(0); become('stopped') },
  setPlayWhenReady: async next => { (next ? resume : halt)(); return next }, getPlayWhenReady: async () => wants,
  seekTo: async to => { needed(); if (!media.isLoaded) media.start = to; else media.seek(to) }, seekBy: async by => { needed(); media.seek(media.position + by) },
  setRepeatMode: async mode => { needed(); repeat = mode; return mode }, getRepeatMode: async () => repeat,
  setVolume: async volume => { needed(); media.element.volume = Math.max(0, Math.min(1, volume)) }, getVolume: async () => media.element.volume,
  setRate: async rate => { needed(); media.rate = rate }, getRate: async () => media.rate,
  getTrack: async at => queue[at] ?? null, getQueue: async () => [...queue], setQueue: async tracks => { needed(); const last = { index, track: queue[index] }; queue = [...tracks]; go(tracks.length ? 0 : -1, { last }) },
  getActiveTrack: async () => queue[index] ?? null, getActiveTrackIndex: async () => (index < 0 ? null : index), getCurrentTrack: async () => (index < 0 ? null : index),
  getDuration: async () => progress().duration, getBufferedPosition: async () => media.buffered, getPosition: async () => media.position, getProgress: async () => progress(), getPlaybackState: async () => about(), getState: async () => state,
  updateMetadataForTrack: async (at, more) => { known(at); queue[at] = { ...queue[at], ...more }; if (at === index) tellSystem() },
  updateNowPlayingMetadata: async () => {}, clearNowPlayingMetadata: async () => {},
}
for (const one of ['None', 'Ready', 'Playing', 'Paused', 'Stopped', 'Buffering', 'Loading', 'Error']) TrackPlayer[`STATE_${one.toUpperCase()}`] = one.toLowerCase()
TrackPlayer.STATE_CONNECTING = 'loading'
Object.assign(TrackPlayer, {
  TRACK_PLAYBACK_ENDED_REASON_END: 'playedUntilEnd', TRACK_PLAYBACK_ENDED_REASON_JUMPED: 'jumpedToIndex', TRACK_PLAYBACK_ENDED_REASON_NEXT: 'skippedToNext', TRACK_PLAYBACK_ENDED_REASON_PREVIOUS: 'skippedToPrevious', TRACK_PLAYBACK_ENDED_REASON_STOPPED: 'playerStopped',
  PITCH_ALGORITHM_LINEAR: 'linear', PITCH_ALGORITHM_MUSIC: 'music', PITCH_ALGORITHM_VOICE: 'voice',
  CAPABILITY_PLAY: 'play', CAPABILITY_PLAY_FROM_ID: 'NOOP', CAPABILITY_PLAY_FROM_SEARCH: 'NOOP', CAPABILITY_PAUSE: 'pause', CAPABILITY_STOP: 'stop', CAPABILITY_SEEK_TO: 'seek', CAPABILITY_SKIP: 'NOOP', CAPABILITY_SKIP_TO_NEXT: 'next', CAPABILITY_SKIP_TO_PREVIOUS: 'previous', CAPABILITY_SET_RATING: 'NOOP',
  CAPABILITY_JUMP_FORWARD: 'jumpForward', CAPABILITY_JUMP_BACKWARD: 'jumpBackward', CAPABILITY_LIKE: 'like', CAPABILITY_DISLIKE: 'dislike', CAPABILITY_BOOKMARK: 'bookmark', REPEAT_OFF: 0, REPEAT_TRACK: 1, REPEAT_QUEUE: 2,
})
provide({ TrackPlayerModule: TrackPlayer })
