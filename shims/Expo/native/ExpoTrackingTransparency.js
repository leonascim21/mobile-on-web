import { allow, native } from './base'

const id = '7C0B5E1D-3A94-4D26-B1F8-92E6A7D04C53'
export default native('ExpoTrackingTransparency', { getAdvertisingId: () => id, getAdvertisingIdAsync: async () => id, getPermissionsAsync: allow(), requestPermissionsAsync: allow() })
