// What Firebase's packages have in native code. What only tells Google something is silent. What an app gets from Firebase isn't there, and says so.
import { DeviceEventEmitter } from 'react-native'
import { app } from './app'
import { provide } from '../react-native/NativeModules'

const emit = (name, body) => setTimeout(() => DeviceEventEmitter.emit(`rnfb_${name}`, body))
const words = text => text.trim().split(/\s+/)
// By name, because Firebase's own code goes through what there is.
const quiet = names => Object.fromEntries(words(names).map(name => [name, async () => null]))
const lost = (product, code, names) => Object.fromEntries(words(names).map(name => [name, async () => { throw missing(product, code) }]))
const missing = (product, code) => {
  const message = `Firebase ${product} doesn’t work in this demo, because nothing in it reaches Firebase.`
  return Object.assign(new Error(message), { code, userInfo: { code, message } })
}
const events = quiet('addListener removeListeners')

const firebaseApp = {
  appConfig: { name: '[DEFAULT]', automaticDataCollectionEnabled: false, automaticResourceManagement: false },
  options: { apiKey: 'demo', appId: '1:0:ios:0', projectId: 'demo', messagingSenderId: '0', storageBucket: 'demo.appspot.com', databaseURL: 'https://demo.firebaseio.com', clientId: 'demo', iosBundleId: app.id },
}
const preferences = {}
const core = {
  NATIVE_FIREBASE_APPS: [firebaseApp], FIREBASE_RAW_JSON: '{}', ...events,
  initializeApp: async (options, appConfig) => ({ options, appConfig }), deleteApp: async () => null, setAutomaticDataCollectionEnabled() {}, setLogLevel() {},
  eventsNotifyReady() {}, eventsGetListeners: async () => ({ listeners: 0, queued: 0, events: {} }), eventsPing: async (name, body) => { emit(name, body); return body }, eventsAddListener() {}, eventsRemoveListener() {},
  metaGetAll: async () => ({}), jsonGetAll: async () => ({}), preferencesGetAll: async () => preferences, preferencesClearAll: async () => { for (const key in preferences) delete preferences[key]; return null },
  preferencesSetBool: async (key, value) => { preferences[key] = value; return null }, preferencesSetString: async (key, value) => { preferences[key] = value; return null },
}
const utils = {
  isRunningInTestLab: false, androidPlayServices: { isAvailable: true, status: 0, hasResolution: false, isUserResolvableError: false }, ...quiet('androidGetPlayServicesStatus androidPromptForPlayServices androidResolutionForPlayServices androidMakePlayServicesAvailable'),
  ...Object.fromEntries(Object.entries({ MAIN_BUNDLE: '/app', CACHES_DIRECTORY: '/Library/Caches', DOCUMENT_DIRECTORY: '/Documents', TEMP_DIRECTORY: '/tmp', LIBRARY_DIRECTORY: '/Library', FILE_TYPE_REGULAR: 'NSFileTypeRegular', FILE_TYPE_DIRECTORY: 'NSFileTypeDirectory' })),
}

const analytics = {
  ...quiet('logEvent setAnalyticsCollectionEnabled setSessionTimeoutDuration setUserId setUserProperty setUserProperties resetAnalyticsData setDefaultEventParameters setConsent logTransaction initiateOnDeviceConversionMeasurementWithEmailAddress initiateOnDeviceConversionMeasurementWithHashedEmailAddress initiateOnDeviceConversionMeasurementWithPhoneNumber initiateOnDeviceConversionMeasurementWithHashedPhoneNumber'),
  getAppInstanceId: async () => '0123456789ABCDEF0123456789ABCDEF', getSessionId: async () => 1,
}
const crashlytics = {
  isCrashlyticsCollectionEnabled: true, isErrorGenerationOnJSCrashEnabled: false, isCrashlyticsJavascriptExceptionHandlerChainingEnabled: true,
  ...quiet('crash crashWithStack deleteUnsentReports log logPromise sendUnsentReports setAttribute setAttributes setUserId recordError recordErrorPromise setCrashlyticsCollectionEnabled'),
  checkForUnsentReports: async () => false, didCrashOnPreviousExecution: async () => false,
}
let asked = false
const messaging = {
  isAutoInitEnabled: true, isRegisteredForRemoteNotifications: true, isDeliveryMetricsExportToBigQueryEnabled: false, isNotificationDelegationEnabled: false,
  ...quiet('getInitialNotification setAutoInitEnabled signalBackgroundMessageHandlerSet completeNotificationProcessing deleteToken register unregister setAPNSToken registerForRemoteNotifications unregisterForRemoteNotifications sendMessage subscribeToTopic unsubscribeFromTopic setDeliveryMetricsExportToBigQuery setNotificationDelegationEnabled'),
  getDidOpenSettingsForNotification: async () => false, getIsHeadless: async () => false, getToken: async () => 'demo-token', getAPNSToken: async () => '00'.repeat(32),
  hasPermission: async () => (asked ? 1 : -1), requestPermission: async () => { asked = true; return 1 },
}

// The app's own defaults are what counts, as on a phone without a connection.
const config = { values: {}, settings: { fetchTimeout: 60, minimumFetchInterval: 43200 } }
const constants = () => ({ values: config.values, ...config.settings, lastFetchTime: Date.now(), lastFetchStatus: 'success' })
const answer = result => async () => ({ result, constants: constants() })
const remoteConfig = {
  ...events, activate: answer(false), fetch: answer(null), fetchAndActivate: answer(false), ensureInitialized: answer(null), setDefaultsFromResource: answer(null), setCustomSignals: answer(null), onConfigUpdated() {}, removeConfigUpdateRegistration() {},
  setConfigSettings: async (name, { fetchTimeout, minimumFetchInterval } = {}) => { config.settings = { fetchTimeout: fetchTimeout ?? config.settings.fetchTimeout, minimumFetchInterval: minimumFetchInterval ?? config.settings.minimumFetchInterval }; return { result: null, constants: constants() } },
  setDefaults: async (name, defaults) => { for (const key in defaults) config.values[key] = { value: String(defaults[key]), source: 'default' }; return { result: null, constants: constants() } },
  reset: async () => { config.values = {}; return { result: null, constants: constants() } },
}

/** Nobody is signed in, and nobody can. */
const signedOut = name => (appName, id) => emit(name, { appName: appName ?? '[DEFAULT]', authStateListenerId: id, user: null })
const auth = {
  APP_LANGUAGE: { '[DEFAULT]': 'en' }, APP_USER: {}, ...events, addAuthStateListener: signedOut('auth_state_changed'), addIdTokenListener: signedOut('auth_id_token_changed'),
  isSignInWithEmailLink: () => false, fetchSignInMethodsForEmail: async () => [], getCustomAuthDomain: async () => null,
  ...Object.fromEntries(words('removeAuthStateListener removeIdTokenListener configureAuthDomain setLanguageCode useDeviceLanguage useEmulator').map(name => [name, () => {}])),
  ...quiet('forceRecaptchaFlowForTesting setAutoRetrievedSmsCodeForPhoneNumber setAppVerificationDisabledForTesting useUserAccessGroup setTenantId signOut'),
  ...lost('Authentication', 'network-request-failed', `signInAnonymously createUserWithEmailAndPassword signInWithEmailAndPassword signInWithEmailLink signInWithCustomToken signInWithCredential signInWithProvider signInWithPhoneNumber
    revokeToken sendPasswordResetEmail sendSignInLinkToEmail confirmationResultConfirm verifyPhoneNumber confirmPasswordReset applyActionCode checkActionCode verifyPasswordResetCode verifyPhoneNumberWithMultiFactorInfo verifyPhoneNumberForMultiFactor
    resolveMultiFactorSignIn resolveTotpSignIn generateTotpSecret getSession unenrollMultiFactor finalizeMultiFactorEnrollment finalizeTotpEnrollment linkWithCredential linkWithProvider unlink reauthenticateWithCredential reauthenticateWithProvider
    deleteUser reload sendEmailVerification verifyBeforeUpdateEmail updateEmail updatePassword updatePhoneNumber updateProfile getIdToken getIdTokenResult`),
}

/** Listeners hear the error, as they do when they aren't allowed to read. Since version 21 the database's name is in front, and so the listener's number comes later. */
const refuse = (event, before) => (...told) => {
  const [appName, databaseId] = told, at = told.findIndex(one => typeof one === 'number'), listenerId = told[at]
  const { message } = missing('Firestore'), error = { code: 'unavailable', message }
  emit(event, { appName, ...at > before ? { databaseId } : {}, eventName: event, listenerId, body: { type: 'error', error, listenerId } })
}
const offline = names => lost('Firestore', 'unavailable', names)
const firestore = {
  ...events, ...quiet('setLogLevel clearPersistence waitForPendingWrites disableNetwork enableNetwork useEmulator settings terminate persistenceCacheIndexManager addSnapshotsInSync removeSnapshotsInSync'), ...offline('loadBundle'),
}
const collections = { ...events, namedQueryOnSnapshot: refuse('firestore_collection_sync_event', 6), collectionOnSnapshot: refuse('firestore_collection_sync_event', 6), collectionOffSnapshot() {}, ...offline('namedQueryGet collectionGet collectionCount aggregateQuery pipelineExecute') }
const documents = { ...events, documentOnSnapshot: refuse('firestore_document_sync_event', 2), documentOffSnapshot() {}, ...offline('documentGet documentDelete documentSet documentUpdate documentBatch') }
const transactions = {
  ...events, ...offline('transactionGetDocument'), transactionDispose() {}, transactionApplyBuffer() {},
  transactionBegin: refuse('firestore_transaction_event', 1),
}

const database = {
  database: { ...events, ...quiet('goOnline goOffline setPersistenceEnabled setLoggingEnabled setPersistenceCacheSizeBytes useEmulator') },
  reference: { ...events, ...lost('Realtime Database', 'unavailable', 'set update setWithPriority remove setPriority') },
  query: {
    ...events, ...lost('Realtime Database', 'unavailable', 'once get'), ...quiet('off keepSynced'),
    on: (appName, url, { key, registration } = {}) => emit('database_sync_event', { eventName: 'database_sync_event', body: { key, registration, error: { code: 'unavailable', message: missing('Realtime Database').message } } }),
  },
  disconnect: quiet('onDisconnectCancel onDisconnectRemove onDisconnectSet onDisconnectSetWithPriority onDisconnectUpdate'),
  transaction: {
    ...events, transactionTryCommit() {},
    transactionStart: (appName, url, path, id) => emit('database_transaction_event', { appName, id, eventName: 'database_transaction_event', body: { type: 'error', error: { code: 'unavailable', message: missing('Realtime Database').message } } }),
  },
}
const storage = {
  maxDownloadRetryTime: 600000, maxOperationRetryTime: 120000, maxUploadRetryTime: 600000, ...events, ...quiet('setMaxDownloadRetryTime setMaxOperationRetryTime setMaxUploadRetryTime useEmulator'), setTaskStatus: async () => false,
  ...lost('Storage', 'retry-limit-exceeded', 'deleteObject getDownloadURL getMetadata updateMetadata list listAll writeToFile putFile putString'),
}
const functions = { ...events, ...lost('Functions', 'unavailable', 'httpsCallable httpsCallableFromUrl httpsCallableStream httpsCallableStreamFromUrl'), removeFunctionsStreaming() {} }
const perf = { isPerformanceCollectionEnabled: true, isInstrumentationEnabled: true, ...quiet('setPerformanceCollectionEnabled instrumentationEnabled startTrace stopTrace startScreenTrace stopScreenTrace startHttpMetric stopHttpMetric') }
const inApp = { isMessagesDisplaySuppressed: false, isAutomaticDataCollectionEnabled: true, ...quiet('setAutomaticDataCollectionEnabled setMessagesDisplaySuppressed triggerEvent') }
const installations = { ...quiet('deleteInstallations'), getId: async () => 'demo-installation', getToken: async () => 'demo-token' }
const appCheck = { ...events, ...quiet('activate configureProvider addAppCheckListener removeAppCheckListener'), setTokenAutoRefreshEnabled() {}, isTokenAutoRefreshEnabled: async () => false, getToken: async () => ({ token: 'demo-token' }), getLimitedUseToken: async () => ({ token: 'demo-token' }) }

// Under both the old and the new names.
for (const [names, module] of [
  ['App', core], ['Utils', utils], ['Analytics', analytics], ['Crashlytics', crashlytics], ['Messaging', messaging], ['Config', remoteConfig], ['Auth', auth], ['Firestore', firestore], ['FirestoreCollection', collections], ['FirestoreDocument', documents],
  ['FirestoreTransaction', transactions], ['Database', database.database], ['DatabaseReference', database.reference], ['DatabaseQuery', database.query], ['DatabaseOnDisconnect', database.disconnect], ['DatabaseTransaction', database.transaction],
  ['Storage', storage], ['Functions', functions], ['Perf', perf], ['Fiam', inApp], ['Installations', installations], ['AppCheck', appCheck],
]) {
  const told = Object.fromEntries(Object.entries(module).filter(([, value]) => typeof value !== 'function'))
  Object.defineProperty(module, 'getConstants', { value: () => (module === remoteConfig ? constants() : told) })
  provide({ [`RNFB${names}Module`]: module, [`NativeRNFBTurbo${names}`]: module })
}
