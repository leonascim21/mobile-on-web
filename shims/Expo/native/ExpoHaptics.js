import { native } from './base'

// A screen has nothing to knock with.
export default native('ExpoHaptics', { impactAsync: async () => {}, notificationAsync: async () => {}, selectionAsync: async () => {} })
