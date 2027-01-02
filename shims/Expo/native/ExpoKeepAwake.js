import { native } from './base'

// The phone never goes dark here.
export default native('ExpoKeepAwake', { activate: async () => true, deactivate: async () => true, isAvailableAsync: async () => true })
