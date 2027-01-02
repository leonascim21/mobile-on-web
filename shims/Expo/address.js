// The address that navigation packages see. It starts at the app's first screen, wherever the demo is, and the page's own
// address and history stay as they are: a phone has neither. `?path=/settings` in the page's address, or "path" in
// mobile-on-web.json, opens another screen.
const asked = document.querySelector('#app')?.dataset.path
// With more than one slash it would begin with the name of a server.
let here = new URL(`/${asked?.replace(/^[/\\\s]+/, '') ?? ''}`, 'http://localhost')
const entries = [{ state: null, url: here }]
let index = 0

const goTo = (url, state, isNew) => {
  here = new URL(url ?? here, here)
  if (isNew) entries.splice(++index, entries.length, { state, url: here })
  else entries[index] = { state, url: here }
}
/** As a link that nothing in the app handles: to another site in a new tab, and else to a screen. */
const open = (url, isNew) => {
  const to = new URL(url, here)
  // A call or a mail has no page to show.
  if (to.origin !== here.origin) return void (/^https?:$/.test(to.protocol) && window.open(to, '_blank', 'noopener'))
  goTo(to, null, isNew)
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
}

export const location = {
  ...Object.fromEntries(['protocol', 'host', 'hostname', 'port', 'pathname', 'origin'].map(name => [name, undefined])),
  assign: url => open(url, true), replace: url => open(url, false), reload: () => window.location.reload(), toString: () => here.href,
}
for (const name of ['protocol', 'host', 'hostname', 'port', 'pathname', 'origin', 'search', 'hash', 'href']) {
  Object.defineProperty(location, name, { enumerable: true, get: () => here[name], set: value => { const to = new URL(here); to[name] = value; open(to, true) } })
}

export const history = {
  get length() { return entries.length },
  get state() { return entries[index].state },
  scrollRestoration: 'manual',
  pushState: (state, _, url) => goTo(url, structuredClone(state), true),
  replaceState: (state, _, url) => goTo(url, structuredClone(state), false),
  go(by = 0) {
    if (!by) return
    // Later and with an event, as in a browser.
    setTimeout(() => {
      const to = index + by
      if (!entries[to]) return
      index = to
      here = entries[to].url
      window.dispatchEvent(new PopStateEvent('popstate', { state: entries[to].state }))
    })
  },
  back: () => history.go(-1),
  forward: () => history.go(1),
}

/** The address the app was opened with, as on a phone: none, unless it was opened with one. */
export const opened = asked === undefined ? null : here.href
