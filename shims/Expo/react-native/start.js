// First of all: what has to be there before the app's code runs. The transformer has packages use this.
const { history, location: address } = require('../address'), { origin } = require('../made-for'), { keepPage } = require('./inside/links')

globalThis.mobileOnWeb = { history, get location() { return address }, set location(url) { address.assign(url) } }

addEventListener('click', keepPage)
addEventListener('dragstart', event => event.preventDefault())

// The app's own server has the rest of an address that is only a path, such as that of an API route.
if (origin) {
  const ask = window.fetch
  window.fetch = (what, ...more) => ask(typeof what === 'string' && what.startsWith('/') ? new URL(what, origin).href : what, ...more)
}

// React Native always has these. A message comes sooner than a timeout of zero.
if (!globalThis.setImmediate) {
  const { port1, port2 } = new MessageChannel(), waiting = new Map()
  let last = 0
  port1.onmessage = ({ data }) => { const run = waiting.get(data); waiting.delete(data); run?.() }
  globalThis.setImmediate = (run, ...args) => { waiting.set(++last, () => run(...args)); port2.postMessage(last); return last }
  globalThis.clearImmediate = id => { waiting.delete(id) }
}

// Reanimated's native half says with this that the app's own code isn't what runs next to the screen. Its code can ask before it has set it itself.
globalThis._WORKLET ??= false
// Nor is React Native without this: it tells an app what went wrong in its code, if that wants to know.
if (!globalThis.ErrorUtils) {
  let handler = () => {}
  const tell = (error, isFatal) => { try { handler(error, isFatal) } catch (another) { console.error(another) } }
  const applyWithGuard = (run, context, args) => { try { return run.apply(context, args) } catch (error) { tell(error, true); return null } }
  globalThis.ErrorUtils = {
    setGlobalHandler(next) { handler = next }, getGlobalHandler: () => handler, reportError: error => tell(error, false), reportFatalError: error => tell(error, true),
    applyWithGuard, applyWithGuardIfNeeded: applyWithGuard, inGuard: () => false, guard: (run, _, context = null) => (...args) => applyWithGuard(run, context, args),
  }
  addEventListener('error', ({ error }) => { if (error) tell(error, true) })
}

// All of React Native at once. Its parts use each other, and one that an app begins with could find another only half there.
require('./index')
