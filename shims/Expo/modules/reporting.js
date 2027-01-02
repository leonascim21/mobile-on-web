// Services that count what people do, collect crashes or write to them. Each of them starts, and nothing ever leaves the demo.
import { View } from 'react-native'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { app } from './app'

const names = (...all) => Object.fromEntries(all.map(name => [name, name])), none = async () => [], no = async () => false, yes = async () => true, zero = async () => 0
const many = (all, known) => Object.fromEntries(all.map(name => [name, silent({ ...known })]))

provide({
  ...many(['DdLogs', 'DdRum', 'DdSdk']), DdTrace: silent({ startSpan: async () => '0' }), DdFlags: silent({ setEvaluationContext: async () => ({}) }),
  BrazeReactBridge: silent({ getContentCards: none, getCachedContentCards: none, getAllFeatureFlags: none }),
  ...many(['Adjust', 'AdjustEventEmitter', 'RNRudderSdkModule', 'SmartlookEventEmitter', 'SmartlookAnalytics', 'RNHeap', 'ClarityEmitter']), Clarity: silent({ initialize: yes, pause: yes, resume: yes, isPaused: no }),
  // Nobody is at the other side of the developer's tools.
  Flipper: silent(),
})
provideViews({ SmartlookSensitiveView: View })

const intercom = names('UNREAD_COUNT_CHANGE_NOTIFICATION', 'WINDOW_DID_HIDE_NOTIFICATION', 'WINDOW_DID_SHOW_NOTIFICATION', 'USER_JWT_REQUESTED_NOTIFICATION')
const done = Object.fromEntries(['loginUnidentifiedUser', 'loginUserWithUserAttributes', 'logout', 'updateUser', 'logEvent', 'setUserHash', 'setUserJwt', 'setAuthTokens', 'sendTokenToIntercom', 'setInAppMessageVisibility', 'setLauncherVisibility', 'setNeedsStatusBarAppearanceUpdate', 'setLogLevel', 'setBottomPadding', 'initialize', 'hideIntercom',
  'presentIntercom', 'presentIntercomSpace', 'presentContent', 'presentMessageComposer', 'presentMessageComposerWithInitialMessage', 'presentConversation', 'presentHelpCenter', 'presentCollection', 'presentArticle', 'presentCarousel', 'presentSurvey'].map(name => [name, yes]))
provide({
  IntercomEventEmitter: silent(intercom),
  IntercomModule: silent({ ...done, isUserLoggedIn: no, getUnreadConversationCount: zero, fetchLoggedInUserAttributes: async () => ({}), fetchHelpCenterCollections: none, searchHelpCenter: none, fetchHelpCenterCollection: async () => null }),
})

// It names its events here. They never come.
const cleverTap = names('CleverTapProfileDidInitialize', 'CleverTapProfileSync', 'CleverTapInAppNotificationDismissed', 'CleverTapInAppNotificationShowed', 'CleverTapInAppNotificationButtonTapped', 'CleverTapCustomTemplatePresent', 'CleverTapCustomTemplateClose', 'CleverTapCustomFunctionPresent', 'CleverTapInboxDidInitialize', 'CleverTapInboxMessagesDidUpdate',
  'CleverTapInboxMessageButtonTapped', 'CleverTapInboxMessageTapped', 'CleverTapDisplayUnitsLoaded', 'CleverTapFeatureFlagsDidUpdate', 'CleverTapProductConfigDidInitialize', 'CleverTapProductConfigDidFetch', 'CleverTapProductConfigDidActivate', 'CleverTapPushNotificationClicked', 'CleverTapPushPermissionResponseReceived', 'CleverTapOnVariablesChanged',
  'CleverTapOnOneTimeVariablesChanged', 'CleverTapOnValueChanged', 'CleverTapOnVariablesChangedAndNoDownloadsPending', 'CleverTapOnceVariablesChangedAndNoDownloadsPending', 'CleverTapOnFileValueChanged', 'FCM')
const empty = (...told) => { told.find(one => typeof one === 'function')?.(null, []) }, nought = (...told) => { told.find(one => typeof one === 'function')?.(null, 0) }
provide({
  CleverTapReact: silent({ ...cleverTap, getAllInboxMessages: empty, getUnreadInboxMessages: empty, getAllDisplayUnits: empty, getInboxMessageCount: nought, getInboxMessageUnreadCount: nought, getUserEventLogCount: nought, getUserAppLaunchCount: nought }), CleverTapReactEventEmitter: silent(),
  MoEReactBridge: silent({ getSelfHandledInApps: async () => JSON.stringify({ accountMeta: {}, campaigns: [] }) }),
})

// Bugsnag gets its settings from its native half, and can't start without a key.
const bugsnag = () => ({ apiKey: '0'.repeat(32), appVersion: app.version, autoDetectErrors: true, autoTrackSessions: false, releaseStage: 'production', enabledErrorTypes: { unhandledExceptions: true, unhandledRejections: true, anrs: false, ndkCrashes: false, ooms: false } })
const payload = () => ({ threads: [], breadcrumbs: [], app: {}, device: {}, deviceMetadata: {}, appMetadata: {} })
provide({ BugsnagReactNative: silent({ configure: bugsnag, configureAsync: async () => bugsnag(), dispatch: () => true, dispatchAsync: yes, getPayloadInfo: payload, getPayloadInfoAsync: async () => payload() }) })

// Instabug told a function at first, and later a promise.
const answer = value => async (...told) => { told.find(one => typeof one === 'function')?.(value); return value }
provide(many(['IBGAPM', 'IBGBugReporting', 'IBGCrashReporting', 'IBGFeatureRequests', 'IBGNetworkLogger', 'IBGReplies', 'IBGSessionReplay', 'IBGSurveys', 'Instabug'], {
  getNetworkBodyMaxSize: async () => 10240, isEnabled: no, getUnreadRepliesCount: answer(0), getAvailableSurveys: answer([]), hasRespondedToSurvey: answer(false), ...Object.fromEntries(['isW3ExternalTraceIDEnabled', 'isW3ExternalGeneratedHeaderEnabled', 'isW3CaughtHeaderEnabled'].map(name => [name, no])),
}))
