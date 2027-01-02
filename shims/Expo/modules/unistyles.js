// react-native-unistyles for the web, which asks the phone and not the browser.
import { StyleSheet, UnistyleDependency, UnistylesRuntime } from 'real:react-native-unistyles'
import { insets, onChange, orientation, scheme } from './edges'
export * from 'real:react-native-unistyles'

const answers = {
  colorScheme: scheme, orientation, pixelRatio: () => 3, contentSizeCategory: () => 'Large', insets: () => ({ ...insets(), ime: 0 }),
  statusBar: () => ({ width: innerWidth, height: insets().top, setStyle() {}, setHidden() {}, equals: () => true, toString: () => 'StatusBar', name: 'StatusBar' }),
}
for (const [name, get] of Object.entries(answers)) Object.defineProperty(UnistylesRuntime, name, { configurable: true, get })
const { ColorScheme, Dimensions, Insets, Orientation, Theme, ThemeName } = UnistyleDependency
onChange(() => UnistylesRuntime.services?.listener.emitChanges([ColorScheme, Dimensions, Insets, Orientation, ...UnistylesRuntime.hasAdaptiveThemes ? [Theme, ThemeName] : []]))

/** Styles without what is only for browsers. */
function forPhone(value) {
  if (typeof value === 'function') return Object.assign((...args) => forPhone(value(...args)), value)
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value
  return Object.fromEntries(Object.entries(value).filter(([name]) => name !== '_web').map(([name, one]) => [name, forPhone(one)]))
}
const { create } = StyleSheet
StyleSheet.create = (styles, ...rest) => create(forPhone(styles), ...rest)
StyleSheet.hairlineWidth = 1 / 3
