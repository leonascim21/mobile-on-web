import { config } from '../about'
import { kept, native } from './base'

let installed = kept.get('installed')
if (!installed) kept.set('installed', installed = { time: Date.now(), id: crypto.randomUUID?.().toUpperCase() ?? '6E1C3B0A-52D4-4F0B-9C7E-0B7D1A9F4E21' })
// Without one in its settings, Expo makes up this one.
const id = config.ios.bundleIdentifier ?? `com.anonymous.${(config.slug ?? 'app').replace(/[^\w-]/g, '')}`
export default native('ExpoApplication', {
  applicationName: config.ios.infoPlist?.CFBundleDisplayName ?? config.name ?? null, applicationId: id,
  nativeApplicationVersion: config.ios.version ?? config.version ?? '1.0.0', nativeBuildVersion: config.ios.buildNumber ?? '1',
  getIosIdForVendorAsync: async () => installed.id,
  // 3 is the App Store.
  getApplicationReleaseTypeAsync: async () => 3,
  getPushNotificationServiceEnvironmentAsync: async () => 'production',
  getStoreEnvironmentAsync: async () => 'production',
  getInstallationTimeAsync: async () => installed.time,
})
