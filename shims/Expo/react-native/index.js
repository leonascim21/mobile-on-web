// React Native for a package in a browser: react-native-web, with what it leaves out or does unlike an iPhone.
// Getters, so that a part only runs when something asks for it, and parts can use each other.
const own = {
  get AccessibilityInfo() { return require('./AccessibilityInfo').default },
  get ActionSheetIOS() { return require('./ActionSheetIOS').default },
  get ActivityIndicator() { return require('./ActivityIndicator').default },
  get Alert() { return require('./Alert').default },
  get Animated() { return require('./Animated').default },
  get Appearance() { return require('./Appearance').default },
  get AppRegistry() { return require('./AppRegistry').default },
  get AppState() { return require('./AppState').default },
  get AssetRegistry() { return require('real:react-native-web/dist/modules/AssetRegistry') },
  get BackHandler() { return require('./BackHandler').default },
  get Button() { return require('./Button').default },
  get codegenNativeCommands() { return require('./codegenNativeCommands').default },
  get codegenNativeComponent() { return require('./codegenNativeComponent').default },
  get Dimensions() { return require('./Dimensions').default },
  get DynamicColorIOS() { return require('./DynamicColorIOS').default },
  get findNodeHandle() { return require('./findNodeHandle').default },
  get I18nManager() { return require('./I18nManager').default },
  get Image() { return require('./Image').default },
  get ImageBackground() { return require('./ImageBackground').default },
  get InputAccessoryView() { return require('./InputAccessoryView').default },
  get Keyboard() { return require('./Keyboard').default },
  get KeyboardAvoidingView() { return require('./KeyboardAvoidingView').default },
  get LayoutAnimation() { return require('./LayoutAnimation').default },
  get Linking() { return require('./Linking').default },
  get Modal() { return require('./Modal').default },
  get NativeAppEventEmitter() { return web.DeviceEventEmitter },
  get NativeComponentRegistry() { return require('./NativeComponentRegistry').default },
  get NativeEventEmitter() { return require('./NativeEventEmitter').default },
  get NativeModules() { return require('./NativeModules').default },
  get PlatformColor() { return require('./PlatformColor').default },
  get Pressable() { return require('./Pressable').default },
  get processColor() { return require('./processColor').default },
  get PushNotificationIOS() { return require('./PushNotificationIOS').default },
  get RefreshControl() { return require('./RefreshControl').default },
  get requireNativeComponent() { return require('./requireNativeComponent').default },
  get SafeAreaView() { return require('./SafeAreaView').default },
  get ScrollView() { return require('./ScrollView').default },
  get SectionList() { return require('./SectionList').default },
  get Settings() { return require('./Settings').default },
  get Share() { return require('./Share').default },
  get StatusBar() { return require('./StatusBar').default },
  get StyleSheet() { return require('./StyleSheet').default },
  get Switch() { return require('./Switch').default },
  get Text() { return require('./Text').default },
  get TextInput() { return require('./TextInput').default },
  get TouchableHighlight() { return require('./TouchableHighlight').default },
  get TouchableNativeFeedback() { return require('./TouchableNativeFeedback').default },
  get TouchableOpacity() { return require('./TouchableOpacity').default },
  get TouchableWithoutFeedback() { return require('./TouchableWithoutFeedback').default },
  get TurboModuleRegistry() { return require('./TurboModuleRegistry').default },
  get UIManager() { return require('./UIManager').default },
  get useAnimatedValue() { return require('./useAnimatedValue').default },
  get useColorScheme() { return require('./useColorScheme').default },
  get Vibration() { return require('./Vibration').default },
  get View() { return require('./View').default },
}
const rest = ['ColorPropType', 'DeviceInfo', 'DevMenu', 'DevSettings', 'DrawerLayoutAndroid', 'EdgeInsetsPropType', 'EventEmitter', 'experimental_LayoutConformance', 'NativeDialogManagerAndroid', 'Networking', 'PermissionsAndroid', 'PointPropType', 'ProgressBarAndroid', 'ReactNativeVersion', 'registerCallableModule', 'RootTagContext',
  'Systrace', 'ToastAndroid', 'unstable_batchedUpdates', 'unstable_enableLogBox', 'unstable_NativeText', 'unstable_NativeView', 'unstable_TextAncestorContext', 'useAnimatedColor', 'useAnimatedValueXY', 'useAppState', 'usePressability',
  'useVerticalBarEdgeIOS', 'UTFSequence', 'ViewPropTypes', 'VirtualizedSectionList']
const virtual = ['unstable_createVirtualCollectionView', 'unstable_DEFAULT_INITIAL_NUM_TO_RENDER', 'unstable_VirtualArray', 'unstable_VirtualColumn', 'unstable_VirtualColumnGenerator', 'unstable_VirtualRow', 'unstable_VirtualView', 'VirtualViewMode']
for (const name of rest) Object.defineProperty(own, name, { enumerable: true, get: () => require('./inside/rest')[name] })
for (const name of virtual) Object.defineProperty(own, name, { enumerable: true, get: () => require('./inside/virtual')[name] })
const web = require('react-native-web')
// Older code imports it as a whole.
Object.defineProperties(exports, { __esModule: { value: true }, default: { value: exports } })
for (const from of [web, own]) for (const name of Object.keys(from)) {
  if (name !== 'default') Object.defineProperty(exports, name, { enumerable: true, configurable: true, get: () => from[name] })
}
