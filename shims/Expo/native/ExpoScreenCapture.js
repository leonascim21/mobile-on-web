import { allow, native } from './base'

export default native('ExpoScreenCapture', { preventScreenCapture: async () => {}, allowScreenCapture: async () => {}, enableAppSwitcherProtection: async () => {}, disableAppSwitcherProtection: async () => {}, getPermissionsAsync: allow(), requestPermissionsAsync: allow() })
