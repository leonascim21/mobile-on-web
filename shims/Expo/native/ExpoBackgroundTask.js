import { native } from './base'
import { register, runAll, unregister } from './system/tasks'

export default native('ExpoBackgroundTask', {
  // Available.
  getStatusAsync: async () => 2,
  registerTaskAsync: async (name, options) => register(name, 'backgroundTask', options), unregisterTaskAsync: async name => { unregister(name) },
  triggerTaskWorkerForTestingAsync: async () => { runAll('backgroundTask'); return true },
})
