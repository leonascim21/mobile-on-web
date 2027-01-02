// What an app keeps in the user defaults, and after a reload as well.
const key = 'react-native-settings', watchers = new Map()
let values = {}
try { values = JSON.parse(localStorage.getItem(key)) ?? {} } catch { /* A page in a frame can be kept from it. */ }
let last = 0

export default {
  get: name => values[name],
  set(next) {
    const before = values
    values = { ...values, ...next }
    for (const name of Object.keys(next)) if (next[name] == null) delete values[name]
    try { localStorage.setItem(key, JSON.stringify(values)) } catch { /* Then it only lasts until then. */ }
    for (const { names, listener } of [...watchers.values()]) if (names.some(name => before[name] !== values[name])) listener()
  },
  watchKeys(names, listener) {
    watchers.set(++last, { names: [names].flat(), listener })
    return last
  },
  clearWatch: id => { watchers.delete(id) },
}
