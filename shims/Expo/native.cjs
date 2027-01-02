// Which packages can't work in a browser. Used by the command itself and, while the app is built, by metro.cjs.
const fs = require('node:fs')
const path = require('node:path')

const list = folder => { try { return fs.readdirSync(folder, { withFileTypes: true }) } catch { return [] } }

/**
 * Whether a package knows of browsers: files or folders for them, a file for iOS next to one for the rest, or code that asks
 * whether it is in one. Not where its tests and examples are.
 */
function knowsWeb(folder, depth = 0) {
  const entries = list(folder), names = new Set(entries.map(({ name }) => name.replace(/\.(?:d\.ts|[cm]?[jt]sx?)$/, '')))
  return entries.some(entry => {
    const { name } = entry
    if (entry.isDirectory()) return depth < 7 && !/^(?:node_modules|ios|apple|android|examples?|__tests__|__mocks__|apps?|docs|plugin|expo-plugin)$/i.test(name) && (name === 'web' || knowsWeb(path.join(folder, name), depth + 1))
    if (!/\.[cm]?[jt]sx?$/.test(name) || name.endsWith('.d.ts')) return false
    const variant = /^(.+)\.(web|ios|native)\.[cm]?[jt]sx?$/.exec(name)
    return variant ? variant[2] === 'web' || names.has(variant[1]) : depth > 0 && /(['"])web\1/.test(fs.readFileSync(path.join(folder, name), 'utf8'))
  })
}

const known = new Map()
/** Whether a package is native code with nothing for a browser. `fine` are names of those that are known to do without, or a whole scope of them, `@scope/`. */
exports.isNativeOnly = (folder, fine) => {
  if (known.has(folder)) return known.get(folder)
  const read = name => { try { return JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')) } catch { return undefined } }
  const module = read('expo-module.config.json'), manifest = read('package.json')
  const isNative = module ? !!(module.ios || module.apple || module.android || module.platforms?.some(name => name !== 'web'))
    : list(folder).some(({ name }) => name.endsWith('.podspec')) || !!manifest?.codegenConfig
  const only = isNative && !fine.some(name => (name.endsWith('/') ? manifest?.name?.startsWith(name) : manifest?.name === name)) && !manifest?.browser && !knowsWeb(folder)
  known.set(folder, only)
  return only
}
