// The native halves of packages that record, play, speak and listen. Nobody is recorded: a recording is a soft tune of ours that is as long as it took.
import { DeviceEventEmitter } from 'react-native'
import speech from '../native/ExponentSpeech'
import listening from '../native/ExpoSpeechRecognition'
import { bundle, caches, disk, documents, pathOf, toBase64, uriOf } from '../native/system/disk'
import { Take } from '../native/system/media'
import { tune } from '../native/system/sound'
import { provide } from '../react-native/NativeModules'
import { Media } from './media'
import { provideHybrids } from './nitro'

const emit = (name, body) => DeviceEventEmitter.emit(name, body), coded = (code, message = code) => Object.assign(new Error(message), { code })
function write(path, bytes) {
  disk.makeFolder(path.slice(0, path.lastIndexOf('/')), { all: true })
  disk.write(path, bytes)
}
const fileAt = (uri, name) => (!uri || uri === 'DEFAULT' ? caches + name : /^file:/.test(uri) ? uri : uri.startsWith('/') ? uriOf(uri) : caches + uri)

/** One recorder and one player, as react-native-audio-recorder-player has them, and react-native-nitro-sound which comes after it. All times are in milliseconds. */
function makeSound({ tells, every = 500, wordy }) {
  const media = new Media(), on = {}
  let take, timer, goal, metering, playing, end = 0, sent = 0
  const say = (name, ...told) => { on[name]?.(...told); tells?.(name, ...told) }
  const record = isRecording => {
    const currentPosition = Math.round(take.length)
    say('record', { isRecording, currentPosition, currentMetering: metering ? take.level : 0, recordSecs: currentPosition })
    const rate = 44100, until = Math.floor(take.length / 1000 * rate)
    if (on.data && until > sent) { on.data({ samples: tune(sent, until - sent, rate).buffer, sampleRate: rate }); sent = until }
  }
  // Only ever one clock, also when it is asked to start twice.
  const count = () => { clearInterval(timer); timer = setInterval(() => record(true), every) }
  const play = more => say('play', { currentPosition: Math.round(media.position * 1000), duration: Math.round(media.duration * 1000), isMuted: false, ...more })
  const quiet = () => { clearInterval(playing); playing = undefined }
  const finish = () => { quiet(); const at = { currentPosition: Math.round(media.duration * 1000), duration: Math.round(media.duration * 1000) }; if (wordy) { play(); on.end?.(at) } else play({ ...at, isFinished: true }) }
  const tick = () => { quiet(); playing = setInterval(() => { if (end && media.position * 1000 >= end) { media.pause(); quiet(); end = 0; on.end?.({ currentPosition: Math.round(media.position * 1000), duration: Math.round(media.duration * 1000) }) } else play(wordy ? {} : { isFinished: false }) }, every) }
  media.addListener('end', finish)
  return {
    async startRecorder(uri, _, isMetered) {
      goal = fileAt(uri, 'sound.m4a'); metering = isMetered; take = new Take(); sent = 0
      take.run()
      count()
      return goal
    },
    async pauseRecorder() { take?.rest(); clearInterval(timer); return 'Recorder paused!' },
    async resumeRecorder() {
      if (!take) throw coded('RNAudioPlayerRecorder', 'Recorder is nil')
      take.run()
      count()
      return 'Recorder resumed!'
    },
    async stopRecorder() {
      if (!take) throw coded('RNAudioPlayerRecorder', 'Failed to stop recorder. It is already nil.')
      take.rest()
      clearInterval(timer)
      write(pathOf(goal), take.bytes)
      take = undefined
      return goal
    },
    async startPlayer(uri) {
      quiet()
      end = 0
      await new Promise((done, fail) => {
        const over = [['load', done], ['error', error => fail(coded('RNAudioPlayerRecorder', error.message))]].map(([name, work]) => media.addListener(name, told => { over.forEach(one => one.remove()); work(told) }))
        media.load(!uri || uri === 'DEFAULT' ? `${caches}sound.m4a` : uri.startsWith('/') && disk.isFile(pathOf(uri)) ? uriOf(uri) : uri)
      })
      media.play()
      tick()
      return uri && uri !== 'DEFAULT' ? uri : `${caches}sound.m4a`
    },
    async stopPlayer() { quiet(); media.pause(); media.seek(0); return 'Player stopped!' }, async pausePlayer() { quiet(); media.pause(); return 'Player paused!' }, async resumePlayer() { media.play(); tick(); return 'Player resumed!' },
    async seekToPlayer(time) { media.seek(time / 1000); return `${time}ms` }, async setVolume(value) { media.element.volume = Math.min(Math.max(value, 0), 1); return `${value}` }, async setPlaybackSpeed(value) { media.rate = value; return `${value}` },
    async setPlaybackEndPosition(time) { end = time; return `${time}` }, async setSubscriptionDuration(seconds) { every = seconds * 1000; if (playing) tick(); return `${seconds}` },
    addRecordBackListener(run) { on.record = run }, removeRecordBackListener() { on.record = undefined }, addRecordDataListener(run) { on.data = run }, removeRecordDataListener() { on.data = undefined },
    addPlayBackListener(run) { on.play = run }, removePlayBackListener() { on.play = undefined }, addPlaybackEndListener(run) { on.end = run }, removePlaybackEndListener() { on.end = undefined },
    async mixAudio() { throw coded('mixAudio', 'Mixing sounds doesn’t work in a demo.') },
    mmss: seconds => [Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)].map(one => String(one).padStart(2, '0')).join(':'),
    mmssss: time => [Math.floor(time / 60000), Math.floor(time / 1000) % 60, Math.floor(time % 1000 / 10)].map(one => String(one).padStart(2, '0')).join(':'),
  }
}
const nitro = () => makeSound({ every: 60, wordy: true })
provideHybrids({ Sound: nitro, AudioRecorderPlayer: nitro })

/** What a microphone hears as it comes in, 16 bits for each sample, for react-native-audio-record and react-native-live-audio-stream. */
function makeStream(keeps) {
  let options = {}, take, timer, sent
  return {
    init(given) { options = given ?? {} },
    async start() {
      const { sampleRate = 44100, channels = 1, bufferSize = 2048 } = options, count = Math.max(64, Math.floor(bufferSize / 2 / channels))
      clearInterval(timer)
      take = new Take()
      take.run()
      sent = 0
      timer = setInterval(() => {
        for (const until = take.length / 1000 * sampleRate; sent + count <= until; sent += count) {
          const samples = tune(sent, count, sampleRate), data = new Int16Array(count * channels)
          data.forEach((_, at) => { data[at] = samples[Math.floor(at / channels)] * 32767 })
          emit('data', toBase64(new Uint8Array(data.buffer)))
        }
      }, 50)
    },
    async stop() {
      clearInterval(timer)
      if (!take) return ''
      take.rest()
      const path = pathOf(documents + (options.wavFile ?? 'audio.wav')), { bytes } = take
      take = undefined
      if (!keeps) return ''
      write(path, bytes)
      return path
    },
  }
}

let level
const RNSoundLevelModule = {
  async start(every = 250) {
    const take = new Take()
    let id = 0
    clearInterval(level)
    take.run()
    level = setInterval(() => emit('frame', { id: ++id, value: take.level, rawValue: 10 ** (take.level / 20) }), every)
    return 'started'
  },
  async stop() { clearInterval(level); level = undefined; return 'stopped' },
}

const player = new Media(), info = name => ({ success: true, name, url: player.address })
let loading, loops = 0, left = 0
player.addListener('load', () => { const { kind, name, type, url, plays } = loading; emit('FinishedLoading', { success: true }); emit(kind === 'file' ? 'FinishedLoadingFile' : 'FinishedLoadingURL', kind === 'file' ? { success: true, name, type } : { success: true, url }); if (plays) setTimeout(() => player.play(), loading.wait ?? 0) })
player.addListener('error', error => emit('OnSetupError', { error: error.message }))
player.addListener('end', () => { if (left > 0) { left--; player.seek(0); player.play() } else emit('FinishedPlaying', { success: true, ...info(loading?.name) }) })
const loadSound = (more, source) => { loading = more; left = loops; player.loop = loops < 0; player.load(source) }
// Of a sound that the app's JavaScript has in it, the name is its address.
const file = (name, type, plays, wait) => loadSound({ kind: 'file', name, type, plays, wait }, !type ? name : [bundle, documents].map(folder => `${folder}${name}.${type}`).find(one => disk.isFile(pathOf(one))) ?? `${bundle}${name}.${type}`)
const RNSoundPlayer = {
  playSoundFile: (name, type) => file(name, type, true), playSoundFileWithDelay: (name, type, wait) => file(name, type, true, wait * 1000), loadSoundFile: (name, type) => file(name, type),
  playUrl: url => loadSound({ kind: 'url', url, plays: true }, url), loadUrl: url => loadSound({ kind: 'url', url }, url), playAsset: (_, url) => loadSound({ kind: 'url', url, plays: true }, url), loadAsset: (_, url) => loadSound({ kind: 'url', url }, url),
  setNumberOfLoops(count) { loops = left = count; player.loop = count < 0 }, play() { player.play() }, resume() { player.play() }, pause() { player.pause() }, stop() { player.pause(); player.seek(0) }, seek(time) { player.seek(time) }, setVolume(value) { player.element.volume = Math.min(Math.max(value, 0), 1) }, setSpeaker() {}, setMixAudio() {},
  getInfo: async () => ({ currentTime: player.position, duration: player.duration }),
}

// What is said has a number each. The rate of iOS goes from 0 to 1, where a half is as people speak.
const own = { rate: 0.5, pitch: 1 }
let count = 0
for (const [from, to] of [['Started', 'start'], ['Done', 'finish'], ['Stopped', 'cancel'], ['WillSayNextString', 'progress']]) speech.addListener(`Exponent.speaking${from}`, ({ id, charIndex, charLength }) => { if (/^tts-/.test(id)) emit(`tts-${to}`, { utteranceId: Number(id.slice(4)), ...to === 'progress' && { location: charIndex, length: charLength } }) })
const TextToSpeech = {
  async speak(text, options) {
    if (!text) throw coded('no_text', 'No text to speak')
    const { iosVoiceId = own.voice, rate = own.rate } = options ?? {}, id = ++count
    speech.speak(`tts-${id}`, text, { voice: iosVoiceId, language: own.language, rate: rate * 2, pitch: own.pitch })
    return id
  },
  async stop() { await speech.stop(); return true }, async pause() { await speech.pause(); emit('tts-pause', { utteranceId: count }); return true }, async resume() { await speech.resume(); emit('tts-resume', { utteranceId: count }); return true },
  async setDefaultLanguage(language) { if (!(await speech.getVoices()).some(one => one.language === language)) throw coded('not_found', 'Language not found'); own.language = language; return 'success' },
  async setDefaultVoice(voice) { if (!(await speech.getVoices()).some(one => one.identifier === voice)) throw coded('not_found', 'Voice not found'); own.voice = voice; return 'success' },
  async setDefaultRate(rate) { own.rate = rate; return 'success' }, async setDefaultPitch(pitch) { own.pitch = pitch; return 'success' }, setDucking: async () => 'success', setIgnoreSilentSwitch: async () => true,
  voices: async () => (await speech.getVoices()).map(({ identifier: id, name, language }) => ({ id, name, language, quality: 300 })),
}

let hears = false
const over = () => { hears = false }
const heard = [['start', () => emit('onSpeechStart', {})], ['result', ({ isFinal, results }) => { const value = results.map(one => one.transcript); emit('onSpeechPartialResults', { value }); emit('onSpeechResults', { value }); if (isFinal) emit('onSpeechRecognized', { isFinal: true }) }], ['volumechange', ({ value }) => emit('onSpeechVolumeChanged', { value })], ['end', () => { over(); emit('onSpeechEnd', { error: false }) }]]
let connected = []
const connect = () => { connected.forEach(one => one.remove()); connected = heard.map(([name, work]) => listening.addListener(name, told => { if (hears) work(told) })) }
const Voice = {
  startSpeech(locale, ...rest) { const done = rest.at(-1); connect(); hears = true; listening.start({ lang: locale || 'en-US', interimResults: true, volumeChangeEventOptions: { enabled: true, intervalMillis: 200 } }); done(false) },
  stopSpeech(done) { if (hears) listening.stop(); done(false) }, cancelSpeech(done) { if (hears) { over(); listening.abort() } done(false) }, destroySpeech(done) { if (hears) { over(); listening.abort() } connected.forEach(one => one.remove()); done(false) },
  isSpeechAvailable(done) { done(1, false) }, isRecognizing(done) { done(hears ? 1 : 0) },
}

provide({
  RNAudioRecorderPlayer: makeSound({ tells: (name, body) => { if (name !== 'end') emit(name === 'record' ? 'rn-recordback' : 'rn-playback', body) } }),
  RNAudioRecord: makeStream(true), RNLiveAudioStream: makeStream(false), RNSoundLevelModule, RNSoundPlayer, TextToSpeech, Voice,
})
