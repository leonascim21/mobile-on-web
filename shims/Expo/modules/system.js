// Small things that packages ask the system: its language, the volume, the sensors, and what the app is called.
import { Appearance, DeviceEventEmitter, View } from 'react-native'
import { newId, kept } from '../native/base'
import brightness from '../native/ExpoBrightness'
import localization from '../native/ExpoLocalization'
import { all, pull, tilt } from '../native/system/motion'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { app } from './app'

const emit = (name, body) => DeviceEventEmitter.emit(name, body), failed = (code, message) => Object.assign(new Error(message), { code })
const members = about => ({ ...about, getConstants: () => about })

// react-native-localize: older versions read it all at once, and later ones ask for each.
const locales = localization.getLocales(), [first] = locales, [calendar] = localization.getCalendars()
const language = {
  calendar: { gregory: 'gregorian' }[calendar.calendar] ?? calendar.calendar, country: first.regionCode, currencies: [...new Set(locales.map(one => one.currencyCode))],
  locales: locales.map(one => ({ languageCode: one.languageCode, ...one.languageScriptCode && { scriptCode: one.languageScriptCode }, countryCode: one.regionCode, languageTag: one.languageTag, isRTL: one.textDirection === 'rtl' })),
  numberFormatSettings: { decimalSeparator: first.decimalSeparator, groupingSeparator: first.digitGroupingSeparator }, temperatureUnit: first.temperatureUnit, timeZone: calendar.timeZone,
  uses24HourClock: calendar.uses24hourClock, usesMetricSystem: first.measurementSystem === 'metric', usesAutoDateAndTime: null, usesAutoTimeZone: null,
}
provide({ RNLocalize: silent({ initialConstants: language, ...members({ initialConstants: language }), ...Object.fromEntries(Object.entries(language).map(([name, value]) => [name.startsWith('uses') ? name : `get${name[0].toUpperCase()}${name.slice(1)}`, () => value])) }) })

// What the app is called, and which one it is.
const region = first.regionCode, ios = '26.0', model = 'iPhone'
provide({
  RNVersionCheck: silent(members({ country: region, packageName: app.id, currentVersion: app.version, currentBuildNumber: app.build })),
  ...Object.fromEntries(['RNVersionNumber', 'RNVersionInfo'].map(name => [name, silent(members({ appVersion: app.version, buildVersion: app.build, bundleIdentifier: app.id }))])),
  RNUserAgent: silent({
    ...members({ systemName: 'iOS', systemVersion: ios, packageName: app.id, applicationName: app.name, applicationVersion: app.version, buildNumber: app.build, darwinVersion: '25.0.0', cfnetworkVersion: '3860.100.1', deviceName: model, modelName: model, userAgent: `${app.name}/${app.version}.${app.build} CFNetwork/3860.100.1 Darwin/25.0.0 (${model} iOS/${ios})` }),
    getWebViewUserAgent: async () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  }),
})

// jail-monkey: constants at first, and functions later. Nothing is wrong with this phone.
provide({ JailMonkey: { isJailBroken: false, canMockLocation: false, trustFall: false, hookDetected: false, isOnExternalStorage: false, AdbEnabled: false, jailBrokenMessage: '', jailBrokenErrorMessage: '', isDebuggedMode: async () => false, isDevelopmentSettingsMode: async () => false, getConstants() { const { getConstants: _, ...rest } = this; return rest }, addListener() {}, removeListeners() {} } })

// How loud it is, and how bright.
let volume = kept.get('volume', 0.5)
function setVolume(next) { volume = Math.min(1, Math.max(0, next)); kept.set('volume', volume); emit('EventVolume', { value: volume }); emit('RNVMEventVolume', { volume }) }
let heard
provide({
  SystemSetting: silent({
    getBrightness: brightness.getBrightnessAsync, async setBrightness(value) { await brightness.setBrightnessAsync(value); return true }, getVolume: async () => volume, setVolume: async value => setVolume(value),
    isWifiEnabled: async () => 1, isLocationEnabled: async () => true, isBluetoothEnabled: async () => true, isAirplaneEnabled: async () => false, getLocationMode: async () => 1, activeListener: async type => { if (type !== 'bluetooth') throw failed('-1', `unsupported listener type: ${type}`); return true },
  }),
  VolumeManager: silent({ getVolume: async () => ({ volume }), setVolume: async value => setVolume(value) }),
  VolumeManagerSilentListener: silent({ addListener(name) { if (name === 'RNVMSilentEvent') { clearTimeout(heard); heard = setTimeout(() => emit('RNVMSilentEvent', { isMuted: false, initialQuery: true })) } } }),
  KCKeepAwake: silent(), ReactNativeKCKeepAwake: silent(), IdleTimerManager: silent(),
})

// Light and dark, for packages from before React Native could say it.
Appearance.addChangeListener(({ colorScheme }) => { emit('appearanceChanged', { colorScheme }); emit('currentModeChanged', colorScheme) })
provide({ RNCAppearance: silent({ get initialPreferences() { return { colorScheme: Appearance.getColorScheme() } } }), RNDarkMode: silent({ get initialMode() { return Appearance.getColorScheme() }, supportsDarkMode: true }) })
provideViews({ RNCAppearanceProvider: View })

// react-native-sensors. The phone lies in a quiet hand.
function attitude(time) {
  const { alpha: yaw, beta: pitch, gamma: roll } = tilt(time), [a, b, c] = [yaw, pitch, roll].map(angle => [Math.cos(angle / 2), Math.sin(angle / 2)])
  return { pitch, roll, yaw, qx: a[0] * b[1] * c[0] - a[1] * b[0] * c[1], qy: a[0] * b[0] * c[1] + a[1] * b[1] * c[0], qz: a[1] * b[0] * c[0] + a[0] * b[1] * c[1], qw: a[0] * b[0] * c[0] - a[1] * b[1] * c[1] }
}
const readings = { Accelerometer: all.accelerometer, Gyroscope: all.gyroscope, Magnetometer: all.magnetometer, Barometer: time => ({ pressure: all.barometer(time).pressure }), Orientation: attitude, Gravity: pull }
provide(Object.fromEntries(Object.entries(readings).map(([kind, read]) => {
  let every = 100, timer
  const stopUpdates = () => { clearInterval(timer); timer = undefined }, startUpdates = () => { stopUpdates(); timer = setInterval(() => emit(`RNSensors${kind}`, { ...read(performance.now() / 1000), timestamp: Date.now() }), every) }
  return [`RNSensors${kind}`, silent({ isAvailable: async () => true, startUpdates, stopUpdates, setUpdateInterval(time) { every = Math.max(10, time); if (timer) startUpdates() } })]
})))

// When the app started. The page did, here, and its code runs by now.
const marks = { nativeLaunchStart: 0, nativeLaunchEnd: performance.now(), runJsBundleStart: performance.now() }
let isMarked = false
provide({
  RNPerformanceManager: silent({
    addListener(name) {
      if (name !== 'mark' || isMarked) return
      isMarked = true
      const mark = (one, startTime = performance.now()) => emit('mark', { name: one, startTime: Math.round(startTime) })
      setTimeout(() => { for (const [one, at] of Object.entries(marks)) mark(one, at); mark('runJsBundleEnd'); requestAnimationFrame(() => mark('contentAppeared')) })
    },
  }),
})

// What goes to a widget is kept as the widget would find it.
const widgets = () => kept.get('widgetkit', {}), place = (key, group) => `${group} ${key}`
provide({ Widgetkit: silent({ getItem: async (key, group) => widgets()[place(key, group)] ?? null, async setItem(key, value, group) { kept.set('widgetkit', { ...widgets(), [place(key, group)]: value }); return true } }) })

// There is no watch. What an app would tell it waits forever, as it does on a phone without one.
let told = {}
const absent = () => Object.assign(failed('7006', 'Watch app is not installed.'), { domain: 'WCErrorDomain' }), away = async () => { throw absent() }
provide({
  WatchConnectivity: silent({
    isSupported: () => true, getSessionState: async () => 'activated', getRemainingComplicationUserInfoTransfers: async () => 0, getFileTransfers: async () => ({}), getQueuedFiles: async () => ({}), getQueuedUserInfo: async () => ({}), getApplicationContext: async () => told, updateApplicationContext(next) { told = next }, transferFile: async () => newId(),
    ...Object.fromEntries(['getReachability', 'getIsPaired', 'getIsWatchAppInstalled', 'getIsComplicationEnabled'].map(name => [name, async () => false])), sendMessage(message, reply, fail) { if (fail) setTimeout(() => fail(absent())); else return away() }, sendMessageData: away,
  }),
  RNShake: silent(),
  // Only Android has these, and some apps ask all the same.
  OtpVerify: silent(), AndroidLocationEnabler: silent(), SystemNavigationBar: silent(), RNQuickActionManager: silent({ initialAction: null, isSupported: tell => tell(null, true) }),
})
