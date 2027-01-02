import { native } from './base'

export default native('ExpoBattery', { isSupported: true, getBatteryLevelAsync: async () => 0.82, getBatteryStateAsync: async () => 1, isLowPowerModeEnabledAsync: async () => false, isBatteryOptimizationEnabledAsync: async () => false })
