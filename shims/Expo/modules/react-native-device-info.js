import { Appearance } from 'react-native'
import { app } from './app'
import { provide } from '../react-native/NativeModules'

const later = () => {}
const phone = {
  getUniqueId: '5D2A8C1E-7B34-4F0A-9E61-C0A7B3D9F214', getDeviceName: 'iPhone', getBuildId: '23A341', getFontScale: 1, getIpAddress: '192.168.1.24', getCarrier: '--',
  getTotalMemory: 12 * 2 ** 30, getUsedMemory: 180 * 2 ** 20, getMaxMemory: 12 * 2 ** 30, getTotalDiskCapacity: 256e9, getTotalDiskCapacityOld: 256e9, getFreeDiskStorage: 148e9, getFreeDiskStorageOld: 148e9,
  getBatteryLevel: 0.86, getPowerState: { batteryLevel: 0.86, batteryState: 'unplugged', lowPowerMode: false }, isBatteryCharging: false, getBrightness: 0.6,
  isPinOrFingerprintSet: true, isEmulator: false, isHeadphonesConnected: false, isWiredHeadphonesConnected: false, isBluetoothHeadphonesConnected: false, isLocationEnabled: true, isAirplaneMode: false, isCameraPresent: true,
  isMouseConnected: false, isKeyboardConnected: false, isTabletMode: false, getInstallerPackageName: 'AppStore', getAvailableLocationProviders: { headingAvailable: true, significantLocationChangeMonitoringAvailable: true, isRangingAvailable: true, locationServicesEnabled: true },
  getUserAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', getSupportedMediaTypeList: [], getStartupTime: Date.now(), getFirstInstallTime: Date.now() - 9 * 864e5, getLastUpdateTime: Date.now() - 2 * 864e5,
}
provide({
  RNDeviceInfo: {
    appName: app.name, appVersion: app.version, buildNumber: app.build, bundleId: app.id, brand: 'Apple', model: 'iPhone 17 Pro', deviceId: 'iPhone18,1', deviceType: 'Handset', systemName: 'iOS', systemVersion: '26.0',
    isTablet: false, isLowRamDevice: false, isDisplayZoomed: false, uniqueId: phone.getUniqueId, supportedAbis: ['ARM64E'],
    getSupportedAbis: async () => ['ARM64E'], getSupportedAbisSync: () => ['ARM64E'], syncUniqueId: async () => phone.getUniqueId, getDeviceToken: async () => { throw new Error('Device check isn’t available') },
    isDarkMode: async () => Appearance.getColorScheme() === 'dark', addListener: later, removeListeners: later,
    ...Object.fromEntries(Object.entries(phone).flatMap(([name, value]) => [[name, async () => value], [`${name}Sync`, () => value]])),
  },
})
