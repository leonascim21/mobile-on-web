// The native half of react-native-unistyles 2, which keeps what its styles depend on.
import { DeviceEventEmitter } from 'react-native'
import { provide } from '../react-native/NativeModules'
import { insets, onChange, orientation, scheme } from './edges'

let themes = [], themeName = '', pairs = [], isAdaptive = false, plugins = []
const tell = (type, payload) => DeviceEventEmitter.emit('__unistylesOnChange', { type, payload })
const canAdapt = () => isAdaptive && themes.includes('light') && themes.includes('dark')
const breakpoint = () => pairs.findLast(([, from], index) => !index || innerWidth >= from)?.[0]
const none = { setColor() {}, setHidden() {} }
const change = name => { themeName = name; tell('theme', { themeName }) }

const bridge = {
  get themeName() { return themes.length === 1 ? themes[0] : themeName }, set themeName(name) { change(name) }, get themes() { return themes }, set themes(all) { themes = all },
  get screenWidth() { return innerWidth }, get screenHeight() { return innerHeight }, get breakpoint() { return breakpoint() }, get breakpoints() { return Object.fromEntries(pairs) }, get sortedBreakpointPairs() { return pairs },
  get hasAdaptiveThemes() { return isAdaptive }, get enabledPlugins() { return plugins }, get colorScheme() { return scheme() }, get insets() { return insets() }, get statusBar() { return { width: innerWidth, height: insets().top, ...none } }, navigationBar: { width: 0, height: 0, ...none },
  contentSizeCategory: 'Large', pixelRatio: 3, fontScale: 1, hairlineWidth: 1 / 3, rtl: false,
  useTheme: change, updateTheme: name => { if (name === bridge.themeName) change(name) }, useBreakpoints: all => { pairs = Object.entries(all).sort(([, a], [, b]) => a - b) },
  useAdaptiveThemes: on => { isAdaptive = on; if (canAdapt() && themeName !== scheme()) change(scheme()) },
  addPlugin: (name, isNew) => { plugins = [name, ...plugins]; if (isNew) tell('plugin') }, removePlugin: name => { plugins = plugins.filter(one => one !== name); tell('plugin') },
  setRootViewBackgroundColor: color => { document.body.style.backgroundColor = color }, setImmersiveMode() {}, setWindowResizeDebounceTimeMs() {},
}
onChange(() => {
  if (canAdapt() && themeName !== scheme()) change(scheme())
  tell('layout', { breakpoint: breakpoint(), orientation: orientation(), screen: { width: innerWidth, height: innerHeight }, statusBar: bridge.statusBar, insets: insets(), navigationBar: { width: 0, height: 0 } })
})
provide({ Unistyles: { install: () => { globalThis.__UNISTYLES__ = bridge; return true }, addListener() {}, removeListeners() {} } })
