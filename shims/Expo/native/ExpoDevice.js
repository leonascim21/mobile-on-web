import { native } from './base'

const started = Date.now()
export default native('ExpoDevice', {
  isDevice: true, brand: 'Apple', manufacturer: 'Apple', modelName: 'iPhone 17 Pro', modelId: 'iPhone18,1', designName: null, productName: null,
  deviceType: 1, deviceYearClass: 2025, totalMemory: 12348030976, supportedCpuArchitectures: ['arm64e'],
  osName: 'iOS', osVersion: '26.0', osBuildId: '23A341', osInternalBuildId: '23A341', osBuildFingerprint: null, platformApiLevel: null, deviceName: 'iPhone',
  getDeviceTypeAsync: async () => 1,
  // Since it was last turned on: some days.
  getUptimeAsync: async () => 302400000 + Date.now() - started,
  isRootedExperimentalAsync: async () => false,
})
