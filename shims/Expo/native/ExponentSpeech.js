import { native } from './base'

const all = () => window.speechSynthesis?.getVoices().filter(one => one.localService) ?? []
/** What is being said, and what comes after it. Without a voice in this browser it only takes the time that saying it would. */
const line = []
let now, paused = false
const tell = (event, id, more) => module.emit(`Exponent.speaking${event}`, { id, ...more })
function next() {
  now = line.shift()
  if (!now) return
  const { id, text, options } = now, mine = now, done = () => { if (now === mine) { tell('Done', id); next() } }
  const voices = all(), language = options.language?.toLowerCase(), voice = voices.find(one => one.voiceURI === options.voice) ?? (language ? voices.find(one => one.lang.toLowerCase() === language) ?? voices.find(one => one.lang.toLowerCase().startsWith(language.split('-')[0])) : voices.find(one => one.default) ?? voices[0])
  if (voice) {
    const said = Object.assign(new SpeechSynthesisUtterance(text), { voice, lang: voice.lang, rate: options.rate ?? 1, pitch: options.pitch ?? 1, volume: options.volume ?? 1 })
    said.onstart = () => tell('Started', id)
    said.onboundary = ({ charIndex, charLength = 0 }) => tell('WillSayNextString', id, { charIndex, charLength })
    said.onend = done
    said.onerror = ({ error }) => { if (now !== mine) return; if (['canceled', 'interrupted'].includes(error)) done(); else silent() }
    mine.said = said
    window.speechSynthesis.speak(said)
  } else silent()
  function silent() {
    const words = [...text.matchAll(/\S+/g)], step = 330 / (options.rate ?? 1)
    let at = 0
    setTimeout(() => { if (now === mine) tell('Started', id) }, 30)
    mine.timer = setInterval(() => {
      if (paused) return
      const word = words[at++]
      if (word) return tell('WillSayNextString', id, { charIndex: word.index, charLength: word[0].length })
      clearInterval(mine.timer)
      done()
    }, step)
  }
}
const module = native('ExponentSpeech', {
  maxSpeechInputLength: Number.MAX_VALUE,
  speak(id, text, options = {}) { line.push({ id, text, options }); if (!now) next() },
  async getVoices() {
    if (!all().length) await new Promise(done => setTimeout(done, 100))
    const voices = all().map(({ voiceURI, name, lang }) => ({ identifier: voiceURI, name, quality: 'Default', language: lang }))
    return voices.length ? voices : [['Samantha', 'en-US'], ['Daniel', 'en-GB'], ['Thomas', 'fr-FR'], ['Anna', 'de-DE'], ['Mónica', 'es-ES'], ['Alice', 'it-IT']].map(([name, language]) => ({ identifier: `com.apple.voice.compact.${language}.${name}`, name, quality: 'Default', language }))
  },
  isSpeaking: async () => !!now,
  async stop() {
    const gone = [now, ...line.splice(0)].filter(Boolean)
    now = undefined
    paused = false
    window.speechSynthesis?.cancel()
    // A browser stays paused, and would not say what comes next.
    window.speechSynthesis?.resume()
    for (const { id, timer } of gone) { clearInterval(timer); tell('Stopped', id) }
  },
  async pause() { paused = true; window.speechSynthesis?.pause() }, async resume() { paused = false; window.speechSynthesis?.resume() },
})
export default module
