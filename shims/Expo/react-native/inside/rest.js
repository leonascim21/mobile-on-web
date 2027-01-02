// The smaller parts of React Native that its version for browsers doesn't have. Most of these do nothing on an iPhone either.
import { createContext, forwardRef, useRef, useSyncExternalStore } from 'react'
import { unstable_batchedUpdates } from 'react-dom'
import { version } from 'real:react-native/package.json'
import TextAncestorContext from 'real:react-native-web/dist/exports/Text/TextAncestorContext'
import PressResponder from 'real:react-native-web/dist/modules/usePressEvents/PressResponder'
import EventEmitter from 'real:react-native-web/dist/vendor/react-native/vendor/emitter/EventEmitter'
import VirtualizedSectionList from 'real:react-native-web/dist/vendor/react-native/VirtualizedSectionList'
import Animated from '../Animated'
import AppState from '../AppState'
import Dimensions from '../Dimensions'
import Text from '../Text'
import View from '../View'

const once = make => { const ref = useRef(null); return ref.current ??= make() }
export const useAnimatedValueXY = value => once(() => new Animated.ValueXY(value))
export const useAnimatedColor = value => once(() => new Animated.Color(value))

const subscribe = tell => { const { remove } = AppState.addEventListener('change', tell); return remove }
export const useAppState = () => useSyncExternalStore(subscribe, () => AppState.currentState)
export const useVerticalBarEdgeIOS = () => null

export const unstable_enableLogBox = () => {}
/** Requests go out with the browser's own `fetch` and XMLHttpRequest. */
export const Networking = { addListener: () => ({ remove() {} }), sendRequest() {}, abortRequest() {}, clearCookies: done => done?.(false) }

export { EventEmitter, TextAncestorContext as unstable_TextAncestorContext, unstable_batchedUpdates, VirtualizedSectionList, Text as unstable_NativeText, View as unstable_NativeView }
export const DeviceInfo = { getConstants: () => ({ Dimensions: { window: Dimensions.get('window'), screen: Dimensions.get('screen') }, isIPhoneX_deprecated: true }) }
// What checked props before TypeScript did. Older packages put these together when they start, and nothing is checked here.
export const ColorPropType = () => null, EdgeInsetsPropType = ColorPropType, PointPropType = ColorPropType
export const ViewPropTypes = { style: ColorPropType, hitSlop: ColorPropType, pointerEvents: ColorPropType, testID: ColorPropType, onLayout: ColorPropType }
export const DevMenu = { show() {} }
export const DevSettings = { addMenuItem() {}, reload: () => window.location.reload(), onFastRefresh() {} }
/** A class with the numbers themselves since React Native 0.89, and a `version` with them before that. */
export const ReactNativeVersion = (([number, prerelease = null]) => { const [major, minor, patch] = number.split('.').map(Number), all = { major, minor, patch, prerelease }; return { ...all, version: all, getVersionString: () => version } })(version.split('-'))
export const RootTagContext = createContext(1)
export const registerCallableModule = () => {}
export const Systrace = { isEnabled: () => false, setEnabled() {}, beginEvent() {}, endEvent() {}, beginAsyncEvent: () => 0, endAsyncEvent() {}, counterEvent() {} }
export const UTFSequence = { BOM: '\ufeff', BULLET: '\u2022', BULLET_SP: '\u00A0\u2022\u00A0', MIDDOT: '\u00B7', MIDDOT_SP: '\u00A0\u00B7\u00A0', MIDDOT_KATAKANA: '\u30FB', MDASH: '\u2014', MDASH_SP: '\u00A0\u2014\u00A0', NDASH: '\u2013', NDASH_SP: '\u00A0\u2013\u00A0', NEWLINE: '\u000A', NBSP: '\u00A0', PIZZA: '\uD83C\uDF55', TRIANGLE_LEFT: '\u25c0', TRIANGLE_RIGHT: '\u25b6' }
export const experimental_LayoutConformance = ({ children }) => children ?? null

/** What handles presses, for a view that isn't one of React Native's buttons. */
export const usePressability = config => {
  const { onPressIn, onPressOut, onPressMove, ...rest } = config ?? {}, presses = once(() => new PressResponder({}))
  presses.configure({ ...rest, onPressStart: onPressIn, onPressEnd: onPressOut, onPressMove })
  return config ? presses.getEventHandlers() : null
}

// Android's.
export const NativeDialogManagerAndroid = null
const nothing = forwardRef(({ children, style }, ref) => <View ref={ref} style={style}>{children}</View>)
export const DrawerLayoutAndroid = Object.assign(nothing, { positions: { Left: 'left', Right: 'right' } })
export const ProgressBarAndroid = nothing
export const ToastAndroid = { SHORT: 0, LONG: 1, TOP: 0, BOTTOM: 1, CENTER: 2, show() {}, showWithGravity() {}, showWithGravityAndOffset() {} }
const permissions = ['READ_CALENDAR', 'WRITE_CALENDAR', 'CAMERA', 'READ_CONTACTS', 'WRITE_CONTACTS', 'GET_ACCOUNTS', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION', 'RECORD_AUDIO', 'READ_PHONE_STATE', 'CALL_PHONE', 'BODY_SENSORS',
  'SEND_SMS', 'RECEIVE_SMS', 'READ_SMS', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO', 'READ_MEDIA_VISUAL_USER_SELECTED', 'BLUETOOTH_CONNECT', 'BLUETOOTH_SCAN', 'BLUETOOTH_ADVERTISE', 'ACTIVITY_RECOGNITION', 'POST_NOTIFICATIONS', 'NEARBY_WIFI_DEVICES']
export const PermissionsAndroid = {
  PERMISSIONS: Object.fromEntries(permissions.map(name => [name, `android.permission.${name}`])), RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  check: async () => false, request: async () => 'denied', requestMultiple: async () => ({}),
}
