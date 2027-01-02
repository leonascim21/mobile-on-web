// What an app keeps in the user defaults, and after a reload as well.
import { defaults } from '../native/system/defaults'
import NativeModules from './NativeModules'

const watchers = new Map(), { get, set, watch } = defaults()
let last = 0
watch(isChanged => { for (const { names, listener } of [...watchers.values()]) if (names.some(isChanged)) listener() })

export default {
  // Some of these are iOS's own, which every app finds there.
  get: name => get(name) ?? NativeModules.SettingsManager.settings[name],
  set,
  watchKeys(names, listener) {
    watchers.set(++last, { names: [names].flat(), listener })
    return last
  },
  clearWatch: id => { watchers.delete(id) },
}
