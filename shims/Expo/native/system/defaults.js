// The user defaults of iOS: small values that an app keeps, and others that it shares with its widgets under the name of a group.
import { kept } from '../base'

const suites = new Map(), standard = 'standard'
/** The values of a group, or the app's own. */
export function defaults(name) {
  const key = name || standard
  if (!suites.has(key)) {
    const place = `defaults/${key}`, watchers = new Set()
    let values = kept.get(place, {})
    suites.set(key, {
      get values() { return values },
      get: name => values[name],
      set(next) {
        const before = values
        values = { ...values, ...next }
        for (const name of Object.keys(next)) if (next[name] == null) delete values[name]
        try { kept.set(place, values) } catch { /* A page in a frame can be kept from it. Then it only lasts until then. */ }
        for (const tell of [...watchers]) tell(name => before[name] !== values[name])
      },
      watch(tell) { watchers.add(tell); return () => watchers.delete(tell) },
    })
  }
  return suites.get(key)
}
/** A value as the text that iOS makes of it, or nothing. */
export const textOf = value => (value === undefined ? null : typeof value === 'boolean' ? (value ? '1' : '0') : typeof value === 'object' ? null : String(value))
