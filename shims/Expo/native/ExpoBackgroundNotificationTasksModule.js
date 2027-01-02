import { native } from './base'
import { background } from './system/notifications'
import { register, unregister } from './system/tasks'

export default native('ExpoBackgroundNotificationTasksModule', {
  registerTaskAsync: async name => { register(name, 'remote-notification'); background.add(name); return null }, unregisterTaskAsync: async name => { unregister(name); background.delete(name); return null },
})
