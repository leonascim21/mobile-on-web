// NativeWind makes other classes for browsers than for phones. In the demo they are the iPhone's.
const fs = require('node:fs')
const path = require('node:path')

/** Changes what it has for browsers, in the build's own copy. Returns what makes elements with `className`, for packages too: on a phone their code is built with the app's. */
function adapt(app, shims) {
  const find = (name, from = app) => { try { return require.resolve(name, { paths: [from] }) } catch { return undefined } }
  const wind = find('nativewind/package.json'), preset = wind && path.join(path.dirname(wind), 'dist/tailwind/web.js')
  if (!preset || !fs.existsSync(preset)) return
  fs.appendFileSync(preset, `\nexports.default = require(${JSON.stringify(__filename)}).preset(exports.default, require("./safe-area").safeArea, require("tailwindcss/plugin"))\n`)
  const metro = find('react-native-css-interop/metro', path.dirname(wind)), functions = find('react-native-css-interop/css-to-rn/functions', path.dirname(wind))
  // What an app's Tailwind settings can ask about the phone. There they are only written down, for a phone to answer.
  if (functions) fs.appendFileSync(functions, `\nObject.assign(exports, require(${JSON.stringify(__filename)}).answers)\n`)
  if (!metro) return
  askPhone(shims)
  fs.writeFileSync(path.join(path.dirname(metro), '../runtime/web/color-scheme.js'), `exports.colorScheme = require(${JSON.stringify(path.join(shims, 'react-native/inside/scheme-of-nativewind.js'))}).default(require('../observable').observable, require('./stylesheet').StyleSheet)\n`)
  const interop = require(metro), real = interop.withCssInterop
  let rem
  interop.withCssInterop = (config, options) => {
    rem = options.inlineRem
    return real(config, options.getCSSForPlatform ? { ...options, getCSSForPlatform: async (...args) => forPhone(String(await options.getCSSForPlatform(...args)), rem) } : options)
  }
  // Before version 4.1 it is a file, which Metro only finds if it was there from the start.
  const cli = path.join(path.dirname(wind), 'dist/metro/tailwind-cli.js')
  if (fs.existsSync(cli)) {
    const all = require(cli), write = all.tailwindCli, settings = require(path.join(path.dirname(cli), 'index.js')), start = settings.withNativeWind
    settings.withNativeWind = (...args) => {
      const made = start(...args), file = `${made.transformer.nativewind.output}.web.css`
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, '')
      return made
    }
    all.tailwindCli = async (input, config, options) => {
      const css = forPhone(String(await write(input, config, options)), rem)
      fs.writeFileSync(options.output, css)
      return css
    }
  }
  return find('react-native-css-interop/jsx-runtime', path.dirname(wind))
}

/** Styles are light or dark as the app is, whatever the browser is. */
const askPhone = shims => fs.appendFileSync(path.join(shims, 'react-native/start.js'), "\nimport './inside/scheme-of-styles'\n")

/** A "rem" is smaller on phones, and the page knows how much room the phone's edges take. */
const forPhone = (css, rem = 14) => `${rem ? `html{font-size:${rem}px}\n` : ''}${css
  .replace(/env\(safe-area-inset-(\w+)\)/g, (all, side) => `var(--safe-${side}, env(safe-area-inset-${side}, 0px))`)}`

/** Version 5 reads `className` in parts of React Native of its own, and asks its styles which phone it is on. */
function adaptNew(app, { reactNativeCSS, transformerPath }, shims) {
  // An app can also leave it to its own imports.
  if (!reactNativeCSS) return
  fs.appendFileSync(transformerPath, `\n;{ const real = exports.transform; exports.transform = (...args) => require(${JSON.stringify(__filename)}).transformed(real, args) }\n`)
  askPhone(shims)
  if (!reactNativeCSS.globalClassNamePolyfill) return
  const folder = path.join(path.dirname(require.resolve('react-native-css/package.json', { paths: [app, path.dirname(transformerPath)] })), 'dist/module/components')
  const parts = new Map(fs.readdirSync(folder).filter(name => /^[A-Z]\w+\.js$/.test(name) && !/^(?:SafeArea|Virtualized)/.test(name)).map(name => [name.slice(0, -3), path.join(folder, name)]))
  const animated = path.join(shims, 'react-native/Animated-with-classes.js')
  fs.writeFileSync(animated, `const { Animated } = require('./index'), made = { ...Animated }
for (const [name, part] of [${['View', 'Text', 'Image', 'ScrollView', 'FlatList'].map(part => `['${part}', () => require(${JSON.stringify(parts.get(part))}).${part}]`).join(', ')}]) made[name] = Animated.createAnimatedComponent(part())
module.exports = { __esModule: true, default: made, Animated: made }
`)
  parts.set('Animated', animated)
  for (const name of ['app', 'index']) {
    fs.writeFileSync(path.join(shims, 'react-native', `${name}-with-classes.js`), `const all = require('./${name}'), own = { ${[...parts].map(([part, file]) => `get ${part}() { return require(${JSON.stringify(file)}).${part} }`).join(', ')} }
Object.defineProperties(exports, { __esModule: { value: true }, default: { value: exports } })
for (const name of Object.keys(all)) if (name !== 'default') Object.defineProperty(exports, name, { enumerable: true, get: () => (name in own ? own : all)[name] })
`)
  }
  return parts
}

async function transformed(real, [config, root, file, data, options]) {
  const made = await real(config, root, file, data, options), css = options.platform === 'web' && made.output[0]?.data?.css
  if (css?.code) css.code = forPhone(String(css.code)
    .replace(/@media[^{;]+/g, media => media.replace(/\b(ios|native|android|tv)\b/g, (all, one) => (one === 'ios' || one === 'native' ? 'all' : 'not all')))
    // How it tells a browser.
    .replace(/@supports selector\(\s*div\s*>\s*div\s*\)/g, '@media not all').replace(/(--font-sans:\s*)System\b/g, '$1-apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif')
    .replace(/(--font-mono:\s*Menlo)\b(?!,)/g, '$1, monospace'), config.reactNativeCSS?.inlineRem ?? 14)
  return made
}

const preset = (web, safeArea, plugin) => ({
  ...web,
  theme: { ...web.theme, extend: { ...web.theme?.extend, fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"Demo Sans"', 'system-ui', 'sans-serif'], serif: ['Georgia', 'serif'], mono: ['"Courier New"', 'monospace'] }, letterSpacing: { tighter: '-0.5px', tight: '-0.25px', normal: '0px', wide: '0.25px', wider: '0.5px', widest: '1px' } } },
  // The first of its own is for classes that only browsers get.
  plugins: [plugin(({ addVariant, config }) => { config('safelist')?.push('dark'); for (const on of ['ios', 'native']) addVariant(on, '&'); for (const off of ['web', 'android', 'windows', 'macos']) addVariant(off, '@media not all') }), safeArea, ...web.plugins.slice(1)],
})

const pick = (all, wanted) => all[Object.keys(all).filter(key => Number(key) <= wanted).sort((a, b) => b - a)[0]] ?? all.default
/** For a screen with three pixels to a point. */
const answers = {
  hairlineWidth: () => '0.333px', platformSelect: all => all.ios ?? all.native ?? all.default, pixelScaleSelect: all => pick(all, 3), fontScaleSelect: all => pick(all, 1),
  pixelScale: (value = 1) => value * 3, fontScale: (value = 1) => value, getPixelSizeForLayoutSize: value => value * 3, roundToNearestPixel: value => value,
}

module.exports = { answers, adapt, adaptNew, forPhone, preset, transformed }
