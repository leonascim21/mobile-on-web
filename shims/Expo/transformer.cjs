// Before the app's own Babel settings: has the app's code see an iPhone. That it runs in a browser only matters to packages.
const fs = require('node:fs')
const path = require('node:path')

const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'))
const settings = read('settings.json'), expo = require.resolve('@expo/metro-config/babel-transformer', { paths: [require.resolve('expo/package.json', { paths: [settings.app] })] })
// What turns other files into code, such as drawings, hands it on to React Native's own transformer. That builds for a phone.
const Module = require('node:module'), { _resolveFilename: find } = Module
// An app's Babel settings can be in a package, which asks for React Native's own preset from its own place. Expo's own makes use of that one.
const forBrowser = (name, [parent, isMain, options]) => [parent, isMain, settings.isXcode && /^(?:@react-native\/|metro-react-native-)babel-preset$/.test(name) && !/[\\/]node_modules[\\/]babel-preset-expo[\\/]/.test(parent?.filename) ? { paths: [settings.app] } : options]
Module._resolveFilename = function (name, ...more) {
  if (/^(?:@react-native\/metro-babel-transformer|metro-react-native-babel-transformer)$/.test(name)) return expo
  // It writes down for a phone what a native view can do, and fails for packages whose code says too little.
  if (name === '@react-native/babel-plugin-codegen') return path.join(__dirname, 'no-plugin.cjs')
  return find.call(this, name, ...forBrowser(name, more))
}
const upstream = require(read('upstream.json') ?? expo)
const babel = require(require.resolve('@babel/core', { paths: [settings.app, require.resolve('expo/package.json', { paths: [settings.app] })] }))
const iPhone = 'mobile-on-web:iphone'
const sources = new Set(['react-native', 'expo', 'expo-modules-core', 'react-native-web', 'react-native/Libraries/Utilities/Platform'])
/** Parts of packages that draw what iOS would, if they know that it is iOS. */
const drawn = settings.asOnPhone.map(text => new RegExp(text))

/** Packages that read or change the page's address. On a phone there is none, so they get one of their own. */
const addressed = settings.addressed.map(text => new RegExp(text))
const nameIn = file => file.split(path.sep).join('/').replace(/^.*\/node_modules\//, '')

/** Packages that run as on a phone, with the native modules in `shims/native`. */
const isNative = file => !file.startsWith(__dirname + path.sep) && settings.native.some(name => nameIn(file).startsWith(`${name}/`))

function isPhone(file) {
  if (file.startsWith(__dirname + path.sep)) return false
  if (isNative(file)) return true
  const inside = path.relative(settings.tree, file)
  if (!inside.startsWith('..') && !/(?:^|[\\/])node_modules[\\/]/.test(inside)) return true
  return drawn.some(one => one.test(nameIn(file)))
}

function asOnPhone({ types: t }) {
  // Under another name, because Expo fills in "web" for everything that is called Platform.
  const phone = (program, one) => {
    const id = program.scope.generateUidIdentifier('iPhone')
    program.scope.rename(one.local.name, id.name)
    return () => program.unshiftContainer('body', t.importDeclaration([t.importSpecifier(id, t.identifier('Platform'))], t.stringLiteral(iPhone)))
  }
  return {
    visitor: {
      Program(program) {
        for (const statement of program.get('body')) {
          if (statement.isImportDeclaration() && sources.has(statement.node.source.value)) {
            for (const one of statement.get('specifiers')) {
              if (!one.isImportSpecifier() || (one.node.imported.name ?? one.node.imported.value) !== 'Platform') continue
              const add = phone(program, one.node)
              one.remove()
              add()
            }
            // `react-native-web/dist/exports/Platform` has it as its only one.
          } else if (statement.isImportDeclaration() && /^react-native(?:-web)?\/.*\/Platform(?:\/index)?$/.test(statement.node.source.value) && statement.node.specifiers.length === 1) {
            const add = phone(program, statement.node.specifiers[0])
            statement.remove()
            add()
          }
        }
      },
      VariableDeclarator(declarator) {
        const { id, init } = declarator.node
        if (!t.isObjectPattern(id) || !t.isCallExpression(init) || !t.isIdentifier(init.callee, { name: 'require' }) || !sources.has(init.arguments[0]?.value)) return
        const at = id.properties.findIndex(one => t.isObjectProperty(one) && one.key.name === 'Platform' && t.isIdentifier(one.value))
        if (at < 0) return
        const [{ value: { name } }] = id.properties.splice(at, 1)
        declarator.insertAfter(t.variableDeclarator(t.identifier(name), t.memberExpression(t.callExpression(t.identifier('require'), [t.stringLiteral(iPhone)]), t.identifier('Platform'))))
        declarator.scope.rename(name)
      },
      MemberExpression(member) {
        if (member.get('object').matchesPattern('process.env') && (member.node.property.name ?? member.node.property.value) === 'EXPO_OS' && !member.parentPath.isAssignmentExpression({ left: member.node })) member.replaceWith(t.stringLiteral('ios'))
      },
    },
  }
}

const has = name => fs.existsSync(path.join(__dirname, 'shims/native', `${name}.js`))
/** Whether it is `globalThis.expo.modules`, where packages can also look for a native module. */
const isModules = ({ object, property }) => property?.name === 'modules' && object.property?.name === 'expo' && object.object?.name === 'globalThis'
const withNative = ({ types: t }) => ({
  visitor: {
    'MemberExpression|OptionalMemberExpression'(member) {
      const { object, property, computed } = member.node
      // Only since React Native's new architecture do packages have some of their native views.
      if (property.name === 'RN$Bridgeless' && !member.parentPath.isAssignmentExpression({ left: member.node })) return void member.replaceWith(t.booleanLiteral(true))
      // How packages asked for a native module at first.
      if (computed || !(t.isIdentifier(object, { name: 'NativeModulesProxy' }) || isModules(object)) || !has(property.name)) return
      member.replaceWith(t.memberExpression(t.callExpression(t.identifier('require'), [t.stringLiteral(`mobile-on-web:native/${property.name}`)]), t.identifier('default')))
    },
    CallExpression(call) {
      // Native views are known by a number. Ours are known by what their `ref` has.
      if (t.isIdentifier(call.node.callee, { name: 'findNodeHandle' })) return void call.replaceWith(call.node.arguments[0])
      // Compiled code asks with `(0, expo.requireNativeView)(…)`.
      const callee = call.node.callee.expressions?.at(-1) ?? call.node.callee
      const [, kind] = /^require(?:Optional)?Native(Module|View)(?:Manager)?$/.exec(callee.property?.name ?? callee.name) ?? [], [name, view] = call.node.arguments
      if (!kind || !t.isStringLiteral(name) || !has(name.value)) return
      const found = t.callExpression(t.identifier('require'), [t.stringLiteral(`mobile-on-web:native/${name.value}`)])
      call.replaceWith(kind === 'Module' ? t.memberExpression(found, t.identifier('default'))
        : t.memberExpression(t.memberExpression(found, t.identifier('views')), view ?? t.stringLiteral('default'), true))
    },
  },
})

// These look whether a view can change without React, and then do something else than what works in a browser.
const asks = /^(?:react-native-(?:web|reanimated|worklets|gesture-handler|svg)|@react-three\/[^/]+)\//
/** `view.setNativeProps`, which views don't have in a browser. */
const withChange = ({ types: t }) => ({
  visitor: {
    'MemberExpression|OptionalMemberExpression'(member) {
      const { object, property, computed } = member.node, { parentPath: parent } = member
      if (computed || property.name !== 'setNativeProps' || t.isThisExpression(object) || t.isSuper(object)) return
      if (parent.isAssignmentExpression({ left: member.node }) || parent.isUpdateExpression() || parent.isUnaryExpression({ operator: 'delete' })) return
      const changer = t.callExpression(t.memberExpression(t.callExpression(t.identifier('require'), [t.stringLiteral('mobile-on-web:change')]), t.identifier('default')), [object])
      // What was asked of nothing is still nothing.
      if (member.isOptionalMemberExpression() && parent.isOptionalCallExpression({ callee: member.node })) return void parent.replaceWith(t.optionalCallExpression(changer, parent.node.arguments, true))
      member.replaceWith(changer)
    },
  },
})

/** What makes a link for the web also gives it an address, and the page would follow that. */
const withoutAddress = ({ types: t }) => ({
  visitor: {
    ReturnStatement({ node: { argument: made } }) {
      if (t.isObjectExpression(made) && made.properties.some(one => one.key?.name === 'onPress')) made.properties = made.properties.filter(one => one.key?.name !== 'href')
    },
  },
})

/** What goes wrong in packages in a browser, and not on a phone: in which file, what there, and what instead. */
const elsewhere = {
  createWorkletRuntime: "const [told, begin] = arguments, { name = 'anonymous', initializer = begin } = typeof told === 'string' ? { name: told } : told ?? {}; initializer?.(); return { name }",
  runOnRuntime: 'const [, work] = arguments; return (...told) => { setTimeout(() => work(...told)) }',
  scheduleOnRuntime: 'const [, work, ...told] = arguments; setTimeout(() => work(...told))',
  runOnRuntimeSync: 'const [, work, ...told] = arguments; return work(...told)',
  runOnRuntimeAsync: 'const [, work, ...told] = arguments; return new Promise(done => setTimeout(done)).then(() => work(...told))',
}
const repairs = [
  // Reanimated's useAnimatedGestureHandler is for where gestures begin and end as well.
  [/react-native-gesture-handler\/.*\/createHandler\.js$/, 'const state = event.nativeEvent.state;', 'if (!this.props.onHandlerStateChange && this.props.onGestureEvent?.__workletHash) this.props.onGestureEvent(event); $&'],
  [/react-native-gesture-handler\/.*\/web\/handlers\/GestureHandler\.js$/, 'bottom = width + this.config.hitSlop.bottom', 'bottom = height + this.config.hitSlop.bottom'],
  // A browser doesn't know all that a phone has for who gets a touch, and what is in the view has to go by it as well. Views have rules for this. A text has what React gave it first in its style.
  [/react-native-reanimated\/.*\/js-reanimated\/index\.[jt]s$/, /(\(component\.style as \w+\)|component\.style)\[key\] = domStyle\[key\]/, "if (key === 'pointerEvents') { component.style[key] = ''; component.setAttribute('pointerevents', domStyle[key]) } else $&"],
  // Nor does one count any more that has ended.
  [/react-native-reanimated\/.*\/js-reanimated\/index\.[jt]s$/, /(?<![.\w])style\[key\] = domStyle\[key\] \?\? ''/, "if (key === 'pointerEvents') component.removeAttribute('pointerevents'); $&"],
  // On a phone what can grow fills a row without a width, and here only what Paper does for browsers has it do that.
  [/react-native-paper\/.*\/BottomNavigationBar\.[jt]sx?$/, /\.\.\.\(Platform\.OS === 'web'/g, '...(true'],
  // It gives an iPhone one colour for on and off, which there shows only when on.
  [/react-native-paper\/.*\/Switch\/Switch\.[jt]sx?$/, 'false: onTintColor', 'false: undefined'],
  // It keeps a copy of its messages, and loses it where sizes are known before it has drawn that. A browser tells them sooner than a phone.
  [/react-native-gifted-chat\/(?:lib|src)\/GiftedChat\.[jt]sx?$/, 'messages={state.messages}', 'messages={messages}'],
  // Some packages come with what an older Reanimated made of their animations, which had another name for the values that those use.
  [/./, /([\w$]+)\._closure ?= ?(?=\{)/g, '$1.__closure = $1._closure = '],
  // It tells lists in its sheets apart by their numbers, which there are none of in a browser. Their elements do as well.
  [/^@gorhom\/bottom-sheet\/.*\/getRefNativeTag\.[jt]sx?$/, /!nativeTag \|\| typeof nativeTag !== 'number'/, '!(nativeTag ??= typeof ref === \'object\' && ref?.current)'],
  // What `require` gives for a film is its address here, and a number on a phone.
  [/react-native-video\/.*\/(?:Video|utils)\.[jt]sx?$/, /typeof (_?source) === 'number'/g, "typeof $1 !== 'object'"],
  // Version 2 of NativeWind makes its styles for a phone while the app is built, and then asks for a browser's where it runs.
  [/^nativewind\/dist\/style-sheet\/runtime\.js$/, /react_native_1\.Platform\b(?!Color)/g, `require('${iPhone}').Platform`],
  // Its built files look for what its sources have one folder up.
  [/react-native-nitro-image\/lib\/.*\/NativeNitroImage\.js$/, /(['"])\.\.\/nitrogen\//, '$1../../nitrogen/'],
  [/react-native-fast-tflite\/lib\/.*\/TensorflowModule\.js$/, /(['"])\.\.\/spec\//, '$1../../spec/'],
  // A file that isn't a picture is its address here, and a number there.
  [/(?:rive-react-native|@rive-app\/react-native|react-native-fast-tflite)\/.*\/(?:Rive|RiveFile|useRiveFile|utils|loadTensorflowModel|TensorflowLite)\.[jt]sx?$/, /typeof (source|currentInput) === 'number'/g, "typeof $1 !== 'object'"],
  // Daily’s calls switch these off, for a phone has no use for them. The page does.
  [/@daily-co\/react-native-daily-js\/dist\/index\.js$/, /global\.window\.(?:add|remove)EventListener = function \(\) \{ \};/g, ''],
  // A browser has one thread for the app, so what an app gives to another one runs on it, a moment later.
  [/react-native-worklets\/.*\/runtimes\.[jt]s$/, /throw new Error\(\s*'\[Worklets\] `(\w+)` is not supported on web\.'\s*\)/g, (all, name) => elsewhere[name] ?? all],
  // Parts that turn into sheets on a phone.
  [/@tamagui\/adapt\/.*\/Adapt\.m?js$/, /enabled = (isTouchable|!isWeb|isWeb|isIos)\b/g, (_, when) => `enabled = ${when !== 'isWeb'}`],
]

const withAddress = ({ types: t }) => ({
  visitor: {
    Identifier(path) {
      const { name } = path.node, { parentPath: parent } = path
      if (name !== 'location' && name !== 'history') return
      const ours = () => t.memberExpression(t.memberExpression(t.identifier('globalThis'), t.identifier('mobileOnWeb')), t.identifier(name))
      if (parent.isMemberExpression({ property: path.node, computed: false })) {
        if (t.isIdentifier(parent.node.object) && ['window', 'globalThis', 'self'].includes(parent.node.object.name)) parent.replaceWith(ours())
      } else if (path.isReferencedIdentifier() && !path.scope.hasBinding(name, true)) {
        if (parent.isObjectProperty({ shorthand: true })) parent.node.shorthand = false
        path.replaceWith(ours())
      }
    },
  },
})

/** What reads all that Flow has by now, such as components with a word of their own. Babel's own stopped at what it had before. */
const flow = (() => {
  const from = [settings.app, require.resolve('expo/package.json', { paths: [settings.app] })]
  const first = (...names) => { for (const name of names) try { return require.resolve(name, { paths: from }) } catch { /* The next one. */ } }
  const reader = first('babel-plugin-syntax-hermes-parser', 'flow-parser/babel-plugin'), strip = first('@babel/plugin-transform-flow-strip-types'), enums = first('babel-plugin-transform-flow-enums')
  return reader && strip && [[reader, { parseLangTypes: 'flow', reactRuntimeTarget: '19' }], ...enums ? [enums] : [], strip]
})()
function withoutFlow(src, file) {
  if (!flow || !/@flow\b/.test(src) || !/\.[cm]?jsx?$/.test(file)) return src
  try { return babel.transformSync(src, { babelrc: false, configFile: false, filename: file, retainLines: true, compact: false, parserOpts: { plugins: ['jsx', 'flow'] }, plugins: flow }).code } catch { return src }
}
/** Files with decorators. Those of fields need the fields made into assignments, as for a phone, and Expo leaves them as they are for a browser. */
const decorated = new Set()
const withFields = () => {
  const from = start => { try { return path.dirname(require.resolve(start, { paths: [settings.app, path.dirname(require.resolve('expo/package.json', { paths: [settings.app] }))] })) } catch {} }
  const expo = from('babel-preset-expo'), paths = [expo, from('@react-native/babel-preset'), settings.app].filter(Boolean)
  try {
    const file = require.resolve('babel-preset-expo', { paths }), preset = require(file)
    const plugins = ['class-properties', 'private-methods', 'private-property-in-object'].map(name => [require(require.resolve(`@babel/plugin-transform-${name}`, { paths })), { loose: true }])
    // The first of the presets comes last, after the types are gone.
    const last = () => ({ overrides: [{ test: name => decorated.has(name), plugins }] })
    require.cache[file].exports = Object.assign((...all) => { const made = preset(...all); return { ...made, presets: [last, ...made.presets ?? []] } }, preset)
  } catch { /* An app that builds without them does so here. */ }
}
withFields()

const transform = ({ ...options }) => {
  const { filename } = options, file = path.resolve(settings.app, filename)
  if (!/\.[cm]?[jt]sx?$/.test(file)) return upstream.transform(options)
  // React's compiler is for the app's own code, and would remember what ours looks up each time.
  if (file.startsWith(__dirname + path.sep)) return upstream.transform({ ...options, src: `'use no memo';${options.src}` })
  // Older Expo packages look for the app's files at the top of the server, which isn't where every demo is.
  const src = repairs.reduce((text, [where, wrong, right]) => (where.test(nameIn(file)) ? text.replace(wrong, right) : text), withoutFlow(options.src, file)).replace("replace(fromUrl.origin, '')", "replace(`${fromUrl.origin}/`, '')")
  if (/^\s*@[a-z]\w*/im.test(src) && /\bclass\b/.test(src)) decorated.add(file)
  const plugins = [
    ...(/\bPlatform\b|\bEXPO_OS\b/.test(src) && isPhone(file) ? [asOnPhone] : []),
    ...(/\brequire(?:Optional)?Native|\bNativeModulesProxy\.|\bexpo\??\.modules\b|\bfindNodeHandle\(|RN\$Bridgeless/.test(src) && isNative(file) ? [withNative] : []),
    ...(/\bsetNativeProps\b/.test(src) && !file.startsWith(__dirname + path.sep) && !asks.test(nameIn(file)) ? [withChange] : []),
    ...(/[\\/]useLink(?:ToPath)?Props\.[jt]sx?$/.test(file) && isNative(file) ? [withoutAddress] : []),
    ...(/\b(?:location|history)\b/.test(src) && addressed.some(one => one.test(nameIn(file))) ? [withAddress] : []),
  ]
  if (!plugins.length) return upstream.transform({ ...options, src })
  const isTyped = /\.[cm]?tsx?$/.test(file)
  const { code } = babel.transformSync(src, {
    babelrc: false, configFile: false, filename: file, retainLines: true, compact: false, sourceType: 'unambiguous',
    parserOpts: { plugins: [...isTyped ? ['typescript'] : ['flow'], ...file.endsWith('.ts') ? [] : ['jsx'], 'decorators-legacy', 'exportDefaultFrom'] },
    plugins,
  })
  return upstream.transform({ ...options, src: code })
}

module.exports = { ...upstream, transform }
