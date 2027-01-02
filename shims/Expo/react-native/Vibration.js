// An iPhone has one length for all of them: a pattern only says how long to wait in between.
const length = 400
let timer, isOn = false
const shake = () => { try { navigator.vibrate?.(length) } catch {} }

export default {
  vibrate(pattern = length, repeat = false) {
    if (isOn) return
    if (typeof pattern === 'number') return shake()
    if (!Array.isArray(pattern)) throw new Error('Vibration pattern should be a number or array')
    if (!pattern.length) return
    isOn = true
    const next = index => {
      if (index === pattern.length && !repeat) { isOn = false; return }
      timer = setTimeout(() => { shake(); next(index + 1 - (index >= pattern.length ? pattern.length : 0)) }, pattern[index % pattern.length])
    }
    next(0)
  },
  cancel() { isOn = false; clearTimeout(timer) },
}
