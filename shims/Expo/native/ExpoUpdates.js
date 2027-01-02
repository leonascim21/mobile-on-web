import { config } from '../about'
import { native } from './base'

const version = typeof config.runtimeVersion === 'string' ? config.runtimeVersion : config.version ?? '1.0.0'
const context = { isUpdateAvailable: false, isUpdatePending: false, isRollback: false, isChecking: false, isDownloading: false, isRestarting: false, isStartupProcedureRunning: false, restartCount: 0, sequenceNumber: 0, downloadProgress: 0, lastCheckForUpdateTime: null }
// The app as it came from the store, for which there is never anything newer.
export default native('ExpoUpdates', {
  isEnabled: true, isEmbeddedLaunch: true, isEmergencyLaunch: false, emergencyLaunchReason: null, isUsingEmbeddedAssets: true, launchDuration: 120, channel: 'production', runtimeVersion: version, checkAutomatically: 'ALWAYS',
  updateId: null, manifest: {}, localAssets: {}, commitTime: null, shouldDeferToNativeForAPIMethodAvailabilityInDevelopment: false, initialContext: context,
  getNativeStateMachineContextAsync: async () => context,
  checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: false, reason: 'noUpdateAvailableOnServer' }),
  fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
  reload: async () => window.location.reload(),
  getExtraParamsAsync: async () => ({}), setExtraParamAsync: async () => {}, readLogEntriesAsync: async () => [], clearLogEntriesAsync: async () => {},
  setUpdateURLAndRequestHeadersOverride() {}, setUpdateRequestHeadersOverride() {}, showReloadScreen: async () => {}, hideReloadScreen: async () => {},
})
