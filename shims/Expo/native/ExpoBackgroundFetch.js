import { native } from './base'
import { register, unregister } from './system/tasks'

export default native('ExpoBackgroundFetch', {
  // Available.
  getStatusAsync: async () => 3, setMinimumIntervalAsync: async () => {},
  registerTaskAsync: async (name, options) => register(name, 'backgroundFetch', options), unregisterTaskAsync: async name => { unregister(name) },
})
