// The native halves of packages that do little that anyone sees.
import { DeviceEventEmitter } from 'react-native'
import { env } from '../about'
import { app } from './app'
import { onTurn, orientation, turn } from '../phone'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, body) => DeviceEventEmitter.emit(name, body)

// A demo never goes to the background, so the work that waits for that doesn't start, and the rest goes on.
const timers = new Map()
provide({
  RNBackgroundTimer: silent({
    start: async delay => { setTimeout(() => emit('backgroundTimer'), delay) }, stop: async () => {},
    setTimeout: async (id, delay) => { timers.set(id, setTimeout(() => emit('backgroundTimer.timeout', id), delay)) }, clearTimeout: async id => clearTimeout(timers.get(id)),
  }),
  RNBackgroundFetch: silent({ configure: async () => 2, start: async () => 2, status: async () => 2, scheduleTask: async () => true, stop: async () => true }),
  RNBackgroundActions: silent(),
  RNHapticFeedback: silent({ isSupported: () => true, getSystemHapticStatus: async () => ({ vibrationEnabled: true, ringerMode: null }) }),
  SplashScreen: silent(), ReactNativeBiometrics: silent({
    isSensorAvailable: async () => ({ available: true, biometryType: 'FaceID' }), simplePrompt: async () => ({ success: true }), createKeys: async () => ({ publicKey: 'demo' }), biometricKeysExist: async () => ({ keysExist: true }),
    deleteKeys: async () => ({ keysDeleted: true }), createSignature: async () => ({ success: true, signature: 'demo' }),
  }),
  RNCNetInfo: (() => {
    const state = { type: 'wifi', isConnected: true, isInternetReachable: true, details: { isConnectionExpensive: false, ssid: null, bssid: null, strength: null, ipAddress: '192.168.1.24', subnet: '255.255.255.0', frequency: null } }
    return silent({ getCurrentState: async () => state })
  })(),
})

// What the app's `.env` says, which was written down when the demo was built.
// The module itself was what an app got before version 1.6.
provide({ RNCConfigModule: { ...env, getConfig: () => ({ config: env }) }, ReactNativeConfig: env })

// The app is always the newest there is.
provide({
  CodePush: silent({
    codePushInstallModeImmediate: 0, codePushInstallModeOnNextRestart: 1, codePushInstallModeOnNextResume: 2, codePushInstallModeOnNextSuspend: 3, codePushUpdateStateRunning: 0, codePushUpdateStatePending: 1, codePushUpdateStateLatest: 2,
    getConfiguration: async () => ({ appVersion: app.version, clientUniqueId: 'demo', deploymentKey: 'demo', serverUrl: 'https://codepush.example.com/' }), isFailedUpdate: async () => false, isFirstRun: async () => false, restartApp: () => window.location.reload(),
  }),
})

let restart = null
try { restart = sessionStorage.getItem('restart-reason') } catch { /* A page in a frame can be kept from it. */ }
const again = reason => {
  try { if (reason == null) sessionStorage.removeItem('restart-reason'); else sessionStorage.setItem('restart-reason', reason) } catch { /* See above. */ }
  window.location.reload()
}
provide({ RNRestart: silent({ restart: again, Restart: again, getReason: async () => restart }) })

// Turns the phone that the page draws around the app.
const upright = () => (orientation() === 'landscape' ? 'LANDSCAPE-LEFT' : 'PORTRAIT')
const hold = to => () => { turn(to); emit('lockDidChange', { orientation: upright() }) }
provide({
  Orientation: silent({
    initialOrientation: upright(), getConstants: () => ({ initialOrientation: upright() }),
    getOrientation: tell => tell(upright()), getDeviceOrientation: tell => tell(upright()), getAutoRotateState: tell => tell(true),
    lockToPortrait: hold('portrait'), lockToPortraitUpsideDown: hold('portrait'), lockToLandscape: hold('landscape'), lockToLandscapeLeft: hold('landscape'), lockToLandscapeRight: hold('landscape'),
    lockToAllOrientationsButUpsideDown: hold(), unlockAllOrientations: hold(),
  }),
})
onTurn(() => { emit('orientationDidChange', { orientation: upright() }); emit('deviceOrientationDidChange', { deviceOrientation: upright() }) })

// What only tells someone something.
provide({
  OneSignal: silent({
    getTags: async () => ({}), getOptedIn: async () => true, hasNotificationPermission: async () => true, requestNotificationPermission: async () => true, canRequestNotificationPermission: async () => false, permissionNative: async () => 2, isLocationShared: async () => false,
    getPaused: async () => false, getPushSubscriptionId: async () => 'demo', getPushSubscriptionToken: async () => 'demo', getOnesignalId: async () => 'demo', registerForProvisionalAuthorization: done => done(true), promptForPushNotificationsWithUserResponse: (_, done) => done(true),
  }),
  RNBranch: silent({
    INIT_SESSION_START: 'RNBranch.initSessionStart', INIT_SESSION_SUCCESS: 'RNBranch.initSessionSuccess', INIT_SESSION_ERROR: 'RNBranch.initSessionError',
    notifyNativeToInit: async () => { setTimeout(() => emit('RNBranch.initSessionSuccess', { params: { '+is_first_session': false, '+clicked_branch_link': false }, error: null, uri: null })) },
    getLatestReferringParams: async () => ({}), getFirstReferringParams: async () => ({}), lastAttributedTouchData: async () => ({}), isTrackingDisabled: async () => false, createUniversalObject: async () => ({ ident: 'demo' }),
    getShortUrl: async () => 'https://demo.app.link/demo', generateShortUrl: async () => ({ url: 'https://demo.app.link/demo' }), showShareSheet: async () => ({ channel: null, completed: false, error: null }),
  }),
  RNBranchEventEmitter: silent(), Sovran: silent(),
  RNAppsFlyer: silent({ executeRpc: async () => JSON.stringify({ success: true, data: null }), getAppsFlyerUID: done => done(null, '0000000000000-0000000') }), PCAppsFlyer: silent(),
  MixpanelReactNative: silent({ initialize: async () => true, getDistinctId: async () => 'demo', hasOptedOutTracking: async () => false, getSuperProperties: async () => ({}), getGroupKey: async () => 'demo', eventElapsedTime: async () => 0 }),
  AmplitudeReactNative: silent({ getApplicationContext: async () => ({ version: app.version, platform: 'iOS', language: 'en', osName: 'ios', osVersion: '26.0', deviceBrand: 'Apple', deviceManufacturer: 'Apple', deviceModel: 'iPhone 17 Pro' }), getLegacySessionData: async () => ({}), getLegacyEvents: async () => [] }),
  AmplitudeReactNativeConnectivity: silent({ getNetworkConnectivityStatus: async () => ({ isConnected: true }) }),
  AnalyticsReactNative: silent({ getContextInfo: async () => ({ appName: app.name, appVersion: app.version, buildNumber: app.build, bundleId: app.id, deviceId: 'demo', deviceName: 'iPhone', deviceType: 'ios', manufacturer: 'Apple', model: 'iPhone18,1', osName: 'iOS', osVersion: '26.0', networkType: 'wifi', locale: 'en-US', timezone: 'America/New_York', screenWidth: 402, screenHeight: 874 }), getAnonymousId: async () => 'demo' }),
  RNSentry: silent({
    initNativeSdk: async () => true, fetchModules: async () => '{}', fetchNativeRelease: async () => ({ id: app.id, version: app.version, build: app.build }), fetchNativeDeviceContexts: async () => ({}), fetchNativeLogAttributes: async () => ({}), fetchNativeSdkInfo: async () => ({ name: 'sentry.cocoa', version: '9.0.0' }),
    fetchNativePackageName: () => app.id, fetchNativeStackFramesBy: () => null, startProfiling: () => ({ error: 'There is no profiler in a browser.' }), stopProfiling: () => ({ error: 'There is no profiler in a browser.' }), getCurrentReplayId: () => null, crashedLastRun: async () => false,
  }),
  RNSentryTimeToDisplay: silent(),
})

// What is near a phone: no device, tag or beacon.
provide({
  // Versions up to 3 wait with a function, and later ones for a promise. The sheet that looks for a tag is closed by the visitor.
  NfcManager: silent(Object.fromEntries(Object.entries({
    isSupported: true, isEnabled: true, isSessionAvailableIOS: true, isTagSessionAvailableIOS: true, isSessionAvailable: true, isTagSessionAvailable: true, hasTagEventRegistration: false, requestTechnology: new Error('UserCancel'),
  }).map(([name, answer]) => [name, async (...told) => {
    const done = told.find(one => typeof one === 'function'), isError = answer instanceof Error
    if (done) done(isError ? answer.message : null, isError ? undefined : answer)
    else if (isError) throw answer
    return answer
  }]))),
  BlePlx: silent({
    ...Object.fromEntries(['ScanEvent', 'ReadEvent', 'StateChangeEvent', 'RestoreStateEvent', 'DisconnectionEvent'].map(name => [name, `BlePlx${name}`])),
    state: async () => 'PoweredOn', enable: async () => 'PoweredOn', logLevel: async () => 'None', setLogLevel: async level => level, devices: async () => [], connectedDevices: async () => [], isDeviceConnected: async () => false,
    connectToDevice: async id => { throw new Error(JSON.stringify({ errorCode: 204, attErrorCode: null, iosErrorCode: null, androidErrorCode: null, reason: null, deviceID: id })) },
  }),
  // Only Android has it, but its package asks for it anyway.
  HealthConnect: silent(),
  BleManager: silent({ checkState: async () => { emit('BleManagerDidUpdateState', { state: 'on' }); return 'on' }, getDiscoveredPeripherals: async () => [], getConnectedPeripherals: async () => [], scan: async () => { setTimeout(() => emit('BleManagerStopScan', { status: 0 }), 3000) } }),
})
