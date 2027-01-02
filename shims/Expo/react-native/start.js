// First of all: what has to be there before the app's code runs. The transformer has packages use this.
const { history, location: address } = require('../address'), { origin } = require('../made-for')

globalThis.mobileOnWeb = { history, get location() { return address }, set location(url) { address.assign(url) } }

// A phone follows no link by itself. The page would leave the app for it, so what a package for the web links to opens next to it.
addEventListener('click', event => {
  const link = event.target.closest?.('a[href]')
  if (!link || event.defaultPrevented) return
  // A call or a mail has no page to show.
  if (link.origin === location.origin || !/^https?:$/.test(link.protocol)) event.preventDefault()
  else Object.assign(link, { target: '_blank', rel: 'noopener' })
})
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

// All of React Native at once. Its parts use each other, and one that an app begins with could find another only half there.
require('./index')
