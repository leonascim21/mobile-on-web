// Nobody’s voice is recorded. What it hears is always the same few words.
import { allow, native } from './base'

const words = { en: 'hello this is what I just said', de: 'hallo das habe ich gerade gesagt', fr: 'bonjour voici ce que je viens de dire', es: 'hola esto es lo que acabo de decir', it: 'ciao questo è quello che ho appena detto', pt: 'olá isto é o que acabei de dizer', nl: 'hallo dit is wat ik net zei' }
const locales = ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'pt-BR', 'nl-NL', 'ja-JP', 'ko-KR', 'zh-CN']
let state = 'inactive', timers = [], heard = [], category = { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'measurement' }
const tell = (event, value = null) => module.emit(event, value), later = (time, work) => timers.push(setTimeout(work, time))
function result(isFinal) {
  const transcript = heard.join(' ')
  tell('result', { isFinal, results: [{ transcript, confidence: isFinal ? 0.94 : 0, segments: heard.map((segment, index) => ({ startTimeMillis: 600 + index * 320, endTimeMillis: 900 + index * 320, segment, confidence: 0.94 })) }] })
}
function end(isHeard) {
  timers.forEach(clearTimeout)
  timers = []
  if (state === 'inactive') return
  state = 'inactive'
  if (isHeard && heard.length) result(true)
  tell('speechend'); tell('soundend'); tell('audioend', { uri: null, timestamp: Date.now() })
  if (!isHeard) tell('error', { error: 'aborted', message: 'Speech recognition aborted.', code: -1 })
  tell('end')
}
const allowed = allow({ restricted: false })
const module = native('ExpoSpeechRecognition', {
  start({ lang = 'en-US', interimResults, continuous, volumeChangeEventOptions, contextualStrings } = {}) {
    if (state !== 'inactive') end(false)
    state = 'recognizing'
    heard = []
    const all = [...(words[lang.split('-')[0]] ?? words.en).split(' '), ...contextualStrings?.slice(0, 1) ?? []]
    later(60, () => { tell('start'); tell('audiostart', { uri: null, timestamp: Date.now() }) })
    later(600, () => { tell('soundstart'); tell('speechstart') })
    all.forEach((word, index) => later(900 + index * 320, () => { heard.push(word); if (interimResults) result(false) }))
    if (volumeChangeEventOptions?.enabled) { const every = volumeChangeEventOptions.intervalMillis ?? 100; for (let at = 100; at < (continuous ? 60000 : 1500 + all.length * 320); at += every) later(at, () => tell('volumechange', { value: 2 + Math.sin(at / 130) * 3 + Math.sin(at / 47) * 2 })) }
    if (continuous) later(1300 + all.length * 320, () => result(true))
    else later(1500 + all.length * 320, () => end(true))
  },
  stop: () => end(true), abort: () => end(false), getStateAsync: async () => state,
  getPermissionsAsync: allowed, requestPermissionsAsync: allowed, getMicrophonePermissionsAsync: allowed, requestMicrophonePermissionsAsync: allowed, getSpeechRecognizerPermissionsAsync: allowed, requestSpeechRecognizerPermissionsAsync: allowed,
  getSupportedLocales: async () => ({ locales, installedLocales: locales.slice(0, 1) }), getSpeechRecognitionServices: () => [], getDefaultRecognitionService: () => ({ packageName: '' }), getAssistantService: () => ({ packageName: '' }), supportsOnDeviceRecognition: () => true, supportsRecording: () => true, isRecognitionAvailable: () => true,
  androidTriggerOfflineModelDownload: async () => ({ status: 'opened_dialog', message: '' }), setCategoryIOS(next) { category = { ...category, ...next } }, getAudioSessionCategoryAndOptionsIOS: () => category, setAudioSessionActiveIOS() {},
})
export default module
