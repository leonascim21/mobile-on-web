// The half of react-native-navigation that is iOS: its own code runs, and asks this for every screen.
import { flushSync } from 'react-dom'
import { DeviceEventEmitter, View } from '../react-native'
import { default as AppRegistry, launchWith } from '../react-native/AppRegistry'
import Modal from '../react-native/Modal'
import { provide, provideViews } from '../react-native/NativeModules'
import { Native } from './navigation/native'
import { Root } from './navigation/views'
import { insetsOf } from './screens/insets'

const native = new Native({ emit: (name, body) => DeviceEventEmitter.emit(name, body) })

/** How high the bars are now. A screen asks for it to keep clear of them. */
const constants = () => {
  const room = insetsOf(), window = native.windows(true).at(-1), leaf = native.leaves(window, true)[0], stack = leaf?.up('Stack'), tabs = leaf?.up('BottomTabs')
  return { topBarHeight: stack?.front?.screen?.headerHeight ?? 0, statusBarHeight: room.top, bottomTabsHeight: tabs ? 49 + room.bottom : 0, backButtonId: '' }
}

const commands = { ...native.commands(), getConstants: constants, getNavigationConstants: async () => constants(), getNavigationConstantsSync: constants }, emitter = { addListener() {}, removeListeners() {} }
// By their names in version 7 and since version 8.
provide({ RNNBridgeModule: commands, RNNEventEmitter: emitter, RNNTurboModule: commands, RNNTurboEventEmitter: emitter })
// What the package puts in between only gives it the size of the window, which it has here.
provideViews({ RNNModalViewManager: ({ animation: _, blurOnUnmount, style, children, ...props }) => <Modal {...props} visible><View style={{ flex: 1 }}>{children.props.children}</View></Modal> })

// Nothing is drawn before the app says what.
native.draw = () => {
  if (!native.root && !native.overlays.length) return
  AppRegistry.registerComponent('react-native-navigation', () => () => <Root native={native} />)
  flushSync(() => AppRegistry.runApplication('react-native-navigation', { rootTag: document.getElementById('root') }))
}
// On an iPhone the package's own start takes the place of React Native's: the app hears that it runs, and then says what to show.
launchWith(() => {
  const isWaiting = native.isAsked || DeviceEventEmitter.listenerCount('RNN.AppLaunched') > 0 || !AppRegistry.getAppKeys().length
  if (isWaiting) native.later(() => native.emit('RNN.AppLaunched', {}))
  return isWaiting
})
