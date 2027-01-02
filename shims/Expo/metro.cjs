// Goes around the app's own Metro settings. Copied into the build's copy of the project, with settings.json next to it.
// The app's own code is built as it is for an iPhone, and the packages it uses as they are for a browser.
const fs = require('node:fs')
const path = require('node:path')
const { isNativeOnly } = require('./native.cjs')

const settings = JSON.parse(fs.readFileSync(path.join(__dirname, 'settings.json'), 'utf8'))
const shims = path.join(__dirname, 'shims')
const inside = (file, folder) => file === folder || file.startsWith(folder + path.sep)
const isPackage = file => /(?:^|[\\/])node_modules[\\/]/.test(file)
const isOurs = file => inside(file, __dirname)
/** Our parts of React Native, which are made of the real ones. */
const isPart = file => inside(file, path.join(shims, 'react-native'))
const isApp = file => inside(file, settings.tree) && !isPackage(path.relative(settings.tree, file)) && !isOurs(file)

const pieces = new Set(fs.readdirSync(path.join(shims, 'react-native')).map(name => name.replace(/\.js$/, '')))
/** The inner files of react-native-web that we have a version of, each in `react-native/inside`. */
const insides = new Map([['exports/StyleSheet/preprocess', 'preprocess'], ['modules/isWebColor/index', 'isWebColor'], ['modules/useLocale/index', 'direction']])
/**
 * The files of React Native itself, `react-native/Libraries/...`, that we have something for, by name. Each gets a small
 * module, which has to be there before Metro looks at the folder. `react-native/inside/deep.js` says what is in it.
 */
const deep = new Set(JSON.parse(fs.readFileSync(path.join(shims, 'react-native/deep.json'), 'utf8')))
fs.mkdirSync(path.join(shims, 'react-native/deep'), { recursive: true })
/** What Expo SDK 50 and 51 split off from React Native too, though its version for browsers has no files for it. */
const split = new Set(['DeviceInfo', 'DrawerLayoutAndroid', 'PermissionsAndroid', 'Systrace', 'ToastAndroid', 'TVEventHandler'])
for (const name of new Set([...deep, ...split])) fs.writeFileSync(path.join(shims, 'react-native/deep', `${name}.js`), `module.exports = require('../inside/deep').moduleOf('${name}')\n`)
const deepImport = (name, origin) => {
  const from = /[\\/]node_modules[\\/]react-native[\\/](.+)$/.exec(origin)?.[1], whole = name.startsWith('.') && from ? path.posix.join('react-native', path.dirname(from).split(path.sep).join('/'), name) : name
  const last = /^react-native\/(?:Libraries|src)\/(?:.+\/)?(\w+?)(?:\.(?:ios|js|native))*$/.exec(whole)?.[1]
  return deep.has(last) ? path.join(shims, 'react-native/deep', `${last}.js`) : undefined
}
const standIns = new Map(settings.standIns)
/** Files in packages that we have another one for, as `package/path`. */
const parts = new Map(settings.parts)
const replaced = new Map(settings.replaced)
/** Packages that get native modules of ours, and so their code for iOS. */
const onPhone = new Set(settings.native)

/** The folder of the package a file is in. What tools write into `node_modules/.cache` is in none. */
function packageFolder(file) {
  const at = file.lastIndexOf(`node_modules${path.sep}`)
  if (at < 0) return
  const parts = file.slice(at + 'node_modules/'.length).split(path.sep)
  if (parts[0].startsWith('.')) return
  return file.slice(0, at + 'node_modules/'.length) + parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join(path.sep)
}

const nameOf = folder => folder?.slice(folder.lastIndexOf(`node_modules${path.sep}`) + 'node_modules/'.length).split(path.sep).join('/')

const missing = new Map()
function miss(name, origin) {
  const known = missing.get(name) ?? []
  const from = isApp(origin) ? path.relative(settings.app, origin) : packageFolder(origin) ? `a file of ${path.relative(path.dirname(packageFolder(origin)).replace(/([\\/]node_modules)[\\/]@[^\\/]+$/, '$1'), packageFolder(origin))}` : origin
  if (!known.includes(from)) missing.set(name, [...known, from])
}
/** For the report and the licences: the packages that have a part in the demo, what stood in for others, and the files of ours. */
const used = { packages: new Set(), standIns: new Set(), replaced: new Set(), ours: new Set() }
process.on('exit', () => fs.writeFileSync(path.join(__dirname, 'used.json'), JSON.stringify({ missing: [...missing], packages: [...used.packages].sort(), standIns: [...used.standIns].sort(), replaced: [...used.replaced], ours: [...used.ours].sort() })))

/** The file of the app that an iPhone would take in place of this one. */
function forPhone(found, kinds) {
  const match = /^(.+?)(?:\.(?:web|ios|native))?\.([cm]?[jt]sx?)$/.exec(found)
  if (!match) return found
  const all = [...new Set([match[2], ...kinds.filter(kind => /^[cm]?[jt]sx?$/.test(kind))])]
  for (const variant of ['.ios', '.native', '']) for (const kind of all) if (fs.existsSync(`${match[1]}${variant}.${kind}`)) return `${match[1]}${variant}.${kind}`
  return found
}

/** What makes the elements of packages in an app with NativeWind, and the folder with what makes React Native's views know classes in one with Uniwind. */
let elements, styled
/** What NativeWind 5 puts in the place of parts of React Native, by their names. */
let withClasses
const file = filePath => ({ type: 'sourceFile', filePath })

function resolver(upstream) {
  // NativeWind 5 would also have React Native's own parts read `className`.
  const isPlain = origin => withClasses && (isOurs(origin) || nameOf(packageFolder(origin)) === 'react-native-web')
  // Expo takes its own icons for the older package. An app without Expo has that one, which is only found by its place then.
  const oldIcons = settings.hasOldIcons && settings.modules.map(one => path.join(one, 'react-native-vector-icons')).find(one => fs.existsSync(one))
  const placeOf = name => (oldIcons && /^react-native-vector-icons(?:\/|$)/.test(name) ? path.join(oldIcons, name.slice('react-native-vector-icons'.length) || 'index.js') : name)
  const pass = (context, name, platform) => ((!isPlain(context.originModulePath) && upstream) || context.resolveRequest)({ ...context }, placeOf(name), platform)
  // Firebase has another way to sign in for phones, which keeps who it was where the app says. What it needs is the same as all else of Firebase has.
  const signIn = (context, name, platform) => {
    const at = /[\\/]@firebase[\\/]auth[\\/]dist[\\/]rn[\\/]/.test(context.originModulePath) ? { ...context, isESMImport: true } : context, found = pass(at, name, platform)
    const phone = name === '@firebase/auth' && found.filePath?.replace(/([\\/]auth[\\/]dist[\\/]).*$/, `$1rn${path.sep}index.js`)
    return phone && fs.existsSync(phone) ? file(phone) : found
  }
  const real = (context, name, platform) => {
    const from = { ...context, ...styled && { originModulePath: path.join(styled, 'index.js') } }
    // Some packages say by this name what is for a phone, and have nothing but errors for all else.
    if (onPhone.has(name)) from.unstable_conditionNames = [...context.unstable_conditionNames ?? [], 'react-native']
    // Some only have a start for iOS.
    try { return pass(from, name, platform) } catch (error) { try { return pass({ ...from, preferNativePlatform: true }, name, 'ios') } catch { throw error } }
  }
  const there = new Map()
  /** Packages try for others that an app needn't have. What we put before one, or make of it, doesn't make it so, and the build would end at it. */
  const isThere = (context, name, standIn, platform) => {
    if (!there.has(name)) there.set(name, !fs.readFileSync(path.join(shims, 'modules', standIn), 'utf8').includes(`real:${name}'`) || (() => { try { return !!real({ ...context, originModulePath: path.join(shims, 'modules', standIn), isESMImport: true }, name, platform) } catch { return false } })())
    return there.get(name)
  }
  /** A file of a package that runs as on a phone: the one for iOS, or ours for it. */
  const asOnIt = (found, folder, kinds) => {
    used.packages.add(folder)
    used.standIns.add(nameOf(folder))
    const filePath = forPhone(found.filePath, kinds), inside = `${nameOf(folder)}/${path.relative(folder, filePath).split(path.sep).join('/').replace(/^(?:src|(?:lib|dist|build)(?:\/(?:module|commonjs|esm|cjs))?)\/|\.\w+$/g, '')}`
    return parts.has(inside) ? file(path.join(shims, 'modules', parts.get(inside))) : { ...found, filePath }
  }
  return function resolve(context, name, platform) {
    const origin = context.originModulePath
    if (platform !== 'web') return pass(context, name, platform)
    // The build gives a file of the app that is called like Expo's settings another name.
    const moved = settings.isXcode && isApp(origin) && /^\..*\bapp\.config\.\w+$/.test(name) && path.resolve(path.dirname(origin), name.replace(/\.(\w+)$/, '.native.$1'))
    if (moved && path.dirname(moved) === settings.app && fs.existsSync(moved)) return file(moved)
    // The page's own start is in the build's folder, and Expo's looks for the app next to itself.
    if (isOurs(origin) && name.startsWith('.')) {
      // It brings all of the phone's notifications, and few apps have any.
      if (name === './PushNotificationIOS' && !settings.hasPush) return { type: 'empty' }
      const found = pass(context, name, platform)
      if (found.filePath) used.ours.add(path.relative(shims, found.filePath).split(path.sep).join('/'))
      return found
    }

    // What makes an app's elements can need React Native itself (NativeWind), so the parts of that have React make theirs.
    if (isOurs(origin) && !inside(origin, path.join(shims, 'modules'))) {
      if (/\/jsx(?:-dev)?-runtime$/.test(name)) name = `react/${name.slice(name.lastIndexOf('/') + 1)}`
      else if (name === 'react-native-css-interop') return file(path.join(shims, 'react-native/inside/interop.js'))
    }

    // React Native, which babel-preset-expo splits up in its parts.
    const part = /^react-native(?:-web)?(?:\/(?:dist\/(?:cjs\/)?)?(?:index|exports\/(\w+)(?:\/index)?))?$/.exec(name)
    if (part && !isPart(origin) && !/[\\/]node_modules[\\/]react-native-web[\\/]/.test(origin)) {
      const classes = !isOurs(origin) && nameOf(packageFolder(origin)) !== 'react-native-css' && withClasses
      if (!part[1]) return file(path.join(shims, 'react-native', `${isApp(origin) || onPhone.has(nameOf(packageFolder(origin))) ? 'app' : 'index'}${classes ? '-with-classes' : ''}.js`))
      if (classes && classes.has(part[1])) return file(classes.get(part[1]))
      const own = styled && nameOf(packageFolder(origin)) !== 'uniwind' && path.join(styled, `${part[1]}.js`)
      if (own && fs.existsSync(own)) return file(own)
      if (pieces.has(part[1])) return file(path.join(shims, 'react-native', `${part[1]}.js`))
      if (split.has(part[1])) return file(path.join(shims, 'react-native/deep', `${part[1]}.js`))
    }
    const last = /^react-native\/Libraries\/(?:\w+\/)+(\w+)$/.exec(name)?.[1]
    if (pieces.has(last) && !deep.has(last)) return file(path.join(shims, 'react-native', `${last}.js`))
    if (name === 'mobile-on-web:iphone') return file(path.join(shims, 'platform.js'))
    if (name === 'mobile-on-web:change') return file(path.join(shims, 'react-native/inside/change.js'))
    if (name.startsWith('mobile-on-web:native/')) return file(path.join(shims, 'native', `${name.slice('mobile-on-web:native/'.length)}.js`))
    if (isOurs(origin) && name.startsWith('real:')) {
      // Uniwind would give back its own, which ask for ours. What it asks for itself, it gets.
      // An app imports packages, and some are there twice: for who imports them, and for who requires them.
      const at = inside(origin, path.join(shims, 'modules/on-top')) ? { ...context, isESMImport: true } : context
      const found = real(at, name.slice(5), platform), folder = packageFolder(found.filePath ?? '')
      if (onPhone.has(nameOf(folder))) return asOnIt(found, folder, context.sourceExts)
      // Its licence has to come along, also if this is the only file it has.
      if (folder && !name.endsWith('/package.json')) used.packages.add(folder)
      return found
    }

    if (elements && name === 'react/jsx-runtime' && isPackage(origin) && !/^react(?:-native(?:-web|-css-interop)?)?$/.test(nameOf(packageFolder(origin)))) return file(elements)

    const own = !isOurs(origin) && deepImport(name, origin)
    if (own) return file(own)
    if (replaced.has(name)) { used.replaced.add(name); return file(replaced.get(name)) }
    // A stand-in can use the real package under the same name, and the package itself when its native half is ours.
    const standIn = standIns.get(name)
    if (standIn && !isOurs(origin) && !(standIn.startsWith('on-top/') && `${name}/`.startsWith(`${nameOf(packageFolder(origin))}/`)) && isThere(context, name, standIn, platform)) {
      used.standIns.add(name)
      return file(path.join(shims, 'modules', standIn))
    }

    let found
    try {
      found = signIn(context, name, platform)
    } catch (error) {
      // Most of React Native's insides aren't in its version for browsers.
      if (/^react-native\//.test(name) || (name.startsWith('.') && /[\\/]node_modules[\\/]react-native[\\/]/.test(origin))) { miss(name, origin); return { type: 'empty' } }
      // An app in a workspace often only has the two main folders looked at. What a browser needs can be in another one.
      if (context.disableHierarchicalLookup) return resolve({ ...context, disableHierarchicalLookup: false }, name, platform)
      if (!isApp(origin) && !onPhone.has(nameOf(packageFolder(origin)))) throw error
      // Only there for iOS, then. Or what the package was built into lacks it, and only its source has it, which a phone takes.
      const source = origin.replace(/([\\/])(?:lib|dist|build)[\\/](?:module|commonjs|esm|cjs)[\\/]/, '$1src$1')
      for (const originModulePath of new Set([origin, source])) try { return pass({ ...context, originModulePath, preferNativePlatform: true }, name, 'ios') } catch {}
      throw error
    }
    // A package's pictures for iOS. Metro takes these for other pictures, and not for sizes of one.
    if (found.type === 'assetFiles' && onPhone.has(nameOf(packageFolder(origin)))) {
      const [, stem, kind] = /^(.+?)(?:@[\d.]+x)?\.(\w+)$/.exec(found.filePaths[0]), own = [`${stem}@3x.ios.${kind}`, `${stem}.ios.${kind}`].find(one => fs.existsSync(one))
      return own ? { type: 'assetFiles', filePaths: [own] } : found
    }
    if (found.type !== 'sourceFile') return found
    if (!settings.hasCss && isApp(origin) && /\.(?:s?css|sass)$/.test(found.filePath)) return file(path.join(__dirname, 'css.cjs'))
    // The parts of react-native-web use each other, and those are ours as well.
    const inner = name.startsWith('.') && /[\\/]node_modules[\\/]react-native-web[\\/]dist[\\/](?:cjs[\\/])?(.+)\.js$/.exec(found.filePath)?.[1].split(path.sep).join('/')
    if (inner) {
      const piece = /^exports\/(\w+)\/index$/.exec(inner)?.[1]
      if (pieces.has(piece)) return file(path.join(shims, 'react-native', `${piece}.js`))
      if (insides.has(inner)) return file(path.join(shims, 'react-native/inside', `${insides.get(inner)}.js`))
    }
    if (isApp(found.filePath)) return { ...found, filePath: forPhone(found.filePath, context.sourceExts) }
    const folder = packageFolder(found.filePath)
    if (folder && onPhone.has(nameOf(folder))) return asOnIt(found, folder, context.sourceExts)
    // What a package is called and its version can be read of any.
    if (folder && folder !== packageFolder(origin) && !/\/package\.json$/.test(name) && isNativeOnly(folder, settings.fine)) {
      miss(name, origin)
      return { type: 'empty' }
    }
    if (folder) used.packages.add(folder)
    return found
  }
}

/**
 * The settings of an app without Expo, made for React Native's own tools, on top of Expo's. What they say about how the code is put
 * together, kept and served fits only those. Settings from before React Native 0.72 have nothing but what is different.
 */
function fit(expo, { serializer, server, symbolicator, cacheStores, projectRoot, transformer = {}, resolver: own = {}, ...rest }) {
  const { unstable_conditionNames: names = [], blockList = expo.resolver.blockList } = own, { assetPlugins = [] } = expo.transformer
  // In Expo's own list, which what it writes at the end goes by.
  assetPlugins.push(...(transformer.assetPlugins ?? []).filter(one => !assetPlugins.includes(one)))
  // Nothing of the build itself, and nothing in packages unless it is about those: what a browser needs of them can have such a name.
  const spared = one => new RegExp(`^(?!(?:.*[\\\\/])?(?:\\.mobile-on-web|web[\\\\/]node_modules${/node_modules/.test(one.source) ? '' : '|node_modules'})(?:[\\\\/]|$))(?:.*?(?:${one.source}))`, one.flags)
  return {
    ...expo, ...rest,
    // Styles that are made while the app is built come in through this one.
    server: { ...expo.server, ...server?.enhanceMiddleware && { enhanceMiddleware: server.enhanceMiddleware } },
    transformer: {
      ...expo.transformer, ...transformer, assetPlugins,
      // React Native loads each import when it is first used, and files that import each other count on that. What packages have for browsers counts on the opposite.
      getTransformOptions: async (...args) => {
        const [theirs, { transform: wanted = {} } = {}] = await Promise.all([expo.transformer.getTransformOptions(...args), transformer.getTransformOptions?.(...args)])
        const { inlineRequires = true } = JSON.stringify(wanted) === JSON.stringify(theirs?.transform) ? {} : wanted, kept = inlineRequires.blockList ?? {}
        const blockList = new Proxy({}, { has: (_, file) => typeof file === 'string' && (file in kept || /[\\/](?:node_modules|\.mobile-on-web)[\\/]/.test(file)) })
        return { ...theirs, transform: { ...theirs?.transform, inlineRequires: inlineRequires ? { blockList } : false } }
      },
    },
    resolver: {
      ...expo.resolver, ...own, platforms: [...new Set([...own.platforms ?? expo.resolver.platforms ?? [], 'web'])],
      ...blockList ? { blockList: [blockList].flat().map(spared) } : {},
      // Packages are those for browsers.
      ...names.length ? { unstable_conditionNames: names.filter(name => name !== 'react-native') } : {},
    },
  }
}

module.exports = async () => {
  // An app's settings can be made by a package, which asks for those of React Native from its own place.
  const Module = require('node:module'), { _resolveFilename: find } = Module
  Module._resolveFilename = function (name, parent, isMain, options) { return find.call(this, name, parent, isMain, settings.isXcode && name === '@react-native/metro-config' ? { paths: [settings.app] } : options) }
  const load = async one => (one && typeof one === 'object' && 'default' in one ? one.default : one)
  elements = require('./nativewind.cjs').adapt(settings.app, shims)
  let config = settings.metro ? await load(await import(require('node:url').pathToFileURL(path.join(settings.app, settings.metro)).href)) : undefined
  const { getDefaultConfig } = require(require.resolve('expo/metro-config', { paths: [settings.app] }))
  if (typeof config === 'function') config = await config(getDefaultConfig(settings.app))
  config ??= getDefaultConfig(settings.app)
  if (settings.isXcode) config = fit(getDefaultConfig(settings.app), config)
  const { transformer = {}, resolver: own = {} } = config
  if (transformer.uniwind) styled = path.join(path.dirname(require.resolve('uniwind/package.json', { paths: [settings.app] })), 'dist/module/components/web')
  // In the list itself, because Expo's serializer holds on to it, also when NativeWind has made another object around it.
  // By their places, because Metro looks for `expo-asset` from where Metro is.
  const plugins = transformer.assetPlugins ??= []
  plugins.splice(0, plugins.length, path.join(__dirname, 'assets.cjs'), ...plugins.map(one => { try { return require.resolve(one, { paths: [settings.app] }) } catch { return one } }))
  withClasses = require('./nativewind.cjs').adaptNew(settings.app, { ...transformer, transformerPath: config.transformerPath }, shims)
  fs.writeFileSync(path.join(__dirname, 'upstream.json'), JSON.stringify(transformer.babelTransformerPath ?? null))
  return {
    ...config,
    watchFolders: [...new Set([...(config.watchFolders ?? []).filter(one => fs.existsSync(one)), settings.tree, ...settings.watched])],
    transformer: { ...transformer, babelTransformerPath: path.join(__dirname, 'transformer.cjs') },
    resolver: {
      ...own, resolveRequest: resolver(own.resolveRequest),
      // Where packages are that were only added for the browser.
      nodeModulesPaths: [...own.nodeModulesPaths ?? [], ...settings.modules],
      unstable_enableSymlinks: true,
      assetExts: [...new Set([...own.assetExts ?? [], 'wasm'])],
    },
  }
}
