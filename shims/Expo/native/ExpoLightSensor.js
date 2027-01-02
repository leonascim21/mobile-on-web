import { native } from './base'

// An iPhone has one, but apps don't get to ask it.
export default native('ExpoLightSensor', { isAvailableAsync: async () => false, setUpdateInterval() {} })
