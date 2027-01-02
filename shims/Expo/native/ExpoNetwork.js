import { native } from './base'

export default native('ExpoNetwork', { getNetworkStateAsync: async () => ({ type: 'WIFI', isConnected: true, isInternetReachable: true }), getIpAddressAsync: async () => '192.168.1.24', isAirplaneModeEnabledAsync: async () => false })
