// Reads an app's settings with its own Expo, and writes them down as they are for the demo.
const fs = require('node:fs')
const path = require('node:path')

const [app, out] = process.argv.slice(2)
const expo = path.dirname(require.resolve('expo/package.json', { paths: [app] }))
const from = name => require(require.resolve(name, { paths: [expo, app] }))
process.chdir(app)
process.env.NODE_ENV = 'production'
// Expo's advice about the settings isn't for who makes a demo.
console.warn = () => {}
try { from('@expo/env').load(app, { silent: true }) } catch { /* Older ones have none. */ }

// Plugins change the project that Xcode builds, so they don't run. Some also tell the app something, such as where its server is or its fonts.
let plugins
try {
  const file = path.join(path.dirname(require.resolve('@expo/config/package.json', { paths: [expo, app] })), 'build/plugins/withConfigPlugins.js'), { withConfigPlugins } = require(file)
  require.cache[file].exports = { withConfigPlugins: (config, ...more) => { plugins = config.plugins; return withConfigPlugins(config, ...more) } }
} catch { /* Then what app.json says. */ }
try {
  const { exp, rootConfig, dynamicConfigPath, staticConfigPath } = from('@expo/config').getConfig(app, { skipSDKVersionRequirement: true, isPublicConfig: false, skipPlugins: true })
  plugins ??= (rootConfig.expo ?? rootConfig).plugins ?? []
  const router = Array.isArray(plugins) && plugins.find(one => one?.[0] === 'expo-router')?.[1]
  if (router) exp.extra = { ...exp.extra, router: { ...exp.extra?.router, ...router } }
  // Only for building and publishing, and where all of it is on this computer. An app can read its own app.json, so that gets none of it.
  for (const name of ['hooks', 'plugins', '_internal']) delete exp[name]
  fs.writeFileSync(out, JSON.stringify({ exp, plugins, rest: { ...rootConfig, expo: undefined }, files: [dynamicConfigPath, staticConfigPath].filter(Boolean) }))
} catch (error) {
  // What the app's own code threw, without where in Expo.
  process.stderr.write(String(error.message).split('\nRequire stack:')[0].replaceAll(app + path.sep, ''))
  process.exitCode = 1
}
