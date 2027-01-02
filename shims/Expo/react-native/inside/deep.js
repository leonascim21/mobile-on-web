// What packages take out of React Native's own folders, `react-native/Libraries/...`, by the name of its file. Everything that
// React Native exports is there under its own name without this; see `deepImports` in metro.cjs.
import { getAssetByID, registerAsset } from 'real:react-native-web/dist/modules/AssetRegistry'
import deepDiffer from 'real:react-native-web/dist/vendor/react-native/deepDiffer'
import TextAncestorContext from 'real:react-native-web/dist/exports/Text/TextAncestorContext'
import * as all from '../index'
import * as RendererProxy from '../RendererProxy'
import TextInputState from '../TextInputState'

const nothing = () => {}, Passing = ({ children }) => children ?? null, styles = new Proxy({}, { get: () => true })

const own = {
  get resolveAssetSource() { return Object.assign(source => all.Image.resolveAssetSource(source), { addCustomSourceTransformer: nothing, setCustomSourceTransformer: nothing, pickScale: scales => scales.find(scale => scale >= 3) ?? scales[scales.length - 1] ?? 1 }) },
  AssetRegistry: { getAssetByID, registerAsset },
  get RCTDeviceEventEmitter() { return all.DeviceEventEmitter },
  get RCTNativeAppEventEmitter() { return all.DeviceEventEmitter },
  RCTEventEmitter: { register: nothing },
  get flattenStyle() { return all.StyleSheet.flatten },
  deepDiffer,
  // The same number with its parts in another order.
  normalizeColor: color => { const number = all.processColor(color); return typeof number === 'number' ? ((number << 8) | (number >>> 24)) >>> 0 : number ?? null },
  get PlatformColorValueTypes() { return { PlatformColor: all.PlatformColor, normalizeColorObject: color => color, processColorObject: all.processColor } },
  get PlatformColorValueTypesIOS() { return { DynamicColorIOS: all.DynamicColorIOS, DynamicColorIOSPrivate: all.DynamicColorIOS } },
  TextAncestor: TextAncestorContext, TextAncestorContext, TextInputState,
  get UnimplementedView() { return all.View },
  get ViewNativeComponent() { return all.View },
  get TextNativeComponent() { return { NativeText: all.Text, NativeVirtualText: all.Text } },
  ReactNativeStyleAttributes: styles, ViewPropTypes: {}, DeprecatedViewPropTypes: {}, DeprecatedColorPropType: nothing, DeprecatedTextPropTypes: {}, DeprecatedImagePropType: {}, DeprecatedEdgeInsetsPropType: nothing, DeprecatedPointPropType: nothing,
  ReactNative: RendererProxy, ReactFabric: RendererProxy, RendererProxy,
  ReactFabricPublicInstance: { getNativeTagFromPublicInstance: one => one, getNodeFromPublicInstance: one => one, getInternalInstanceHandleFromPublicInstance: nothing },
  ReactNativeViewConfigRegistry: { customBubblingEventTypes: {}, customDirectEventTypes: {}, eventTypes: {}, register: name => name, get: () => ({ uiViewClassName: '', validAttributes: {} }) },
  get createReactNativeComponentClass() { return all.requireNativeComponent ?? (() => all.View) },
  AppContainer: Passing,
  get dismissKeyboard() { return () => all.Keyboard.dismiss() },
  RCTNetworking: { addListener: () => ({ remove: nothing }), sendRequest: nothing, abortRequest: nothing, clearCookies: done => done?.(false) },
  InitializeCore: {}, ReactNativePrivateInitializeCore: {}, ReactNativeViewViewConfig: { validAttributes: {} }, setUpReactDevTools: {}, ExceptionsManager: { reportException: nothing, handleException: error => console.error(error), installConsoleErrorReporter: nothing, unstable_setExceptionDecorator: nothing, SyntheticError: Error },
  getDevServer: () => ({ url: '', fullBundleUrl: null, bundleLoadedFromServer: false }), parseErrorStack: () => [], symbolicateStackTrace: async stack => ({ stack }), openFileInEditor: nothing, openURLInBrowser: nothing,
  BatchedBridge: { registerCallableModule: nothing, registerLazyCallableModule: nothing, getCallableModule: nothing, enqueueNativeCall: nothing, spy: nothing },
  PressabilityDebug: { PressabilityDebugView: () => null, isEnabled: () => false, setEnabled: nothing },
}

/** A module for `import one from`, `require(...)` and `require(...).default` alike, because that changed over time. */
export function moduleOf(name) {
  const value = (name in own ? own[name] : all[name]) ?? {}
  let whole
  if (typeof value === 'function') {
    whole = function (...args) { return new.target ? Reflect.construct(value, args, new.target === whole ? value : new.target) : value.apply(this, args) }
    whole.prototype = value.prototype
    Object.setPrototypeOf(whole, value)
  } else whole = Object.create(value)
  return Object.defineProperties(whole, { __esModule: { value: true }, default: { value }, [name]: { value, configurable: true } })
}
