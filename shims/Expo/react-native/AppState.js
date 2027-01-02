// An app is in the background while its page is.
const listeners = { change: new Set(), memoryWarning: new Set(), blur: new Set(), focus: new Set() }
const look = () => (document.visibilityState === 'hidden' ? 'background' : 'active')
let state = look()
const tell = next => { state = next; for (const listener of [...listeners.change]) listener(next) }
document.addEventListener('visibilitychange', () => {
  const next = look()
  if (next === state) return
  // On an iPhone there is a moment in between when it goes, and none when it comes back.
  if (next === 'background') tell('inactive')
  tell(next)
})

export default {
  isAvailable: true,
  get currentState() { return state },
  addEventListener(type, listener) {
    const call = state => listener(state)
    listeners[type]?.add(call)
    return { remove: () => { listeners[type]?.delete(call) } }
  },
  removeEventListener() {},
}
