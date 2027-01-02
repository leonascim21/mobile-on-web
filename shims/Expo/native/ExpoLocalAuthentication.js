import { native } from './base'
import { recognise } from './system/face'

export default native('ExpoLocalAuthentication', {
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  // Face ID, and nothing that is stronger.
  supportedAuthenticationTypesAsync: async () => [2],
  getEnrolledLevelAsync: async () => 3,
  authenticateAsync: async () => { await recognise(); return { success: true } },
  cancelAuthenticate: async () => {},
})
