import { native } from './base'
import { allPlanned, cancel, cancelAll, schedule } from './system/notifications'
import { next } from './system/when'

export default native('ExpoNotificationScheduler', {
  getAllScheduledNotificationsAsync: async () => allPlanned(), scheduleNotificationAsync: async (identifier, content, trigger) => schedule(identifier, content, trigger),
  cancelScheduledNotificationAsync: async identifier => cancel(identifier), cancelAllScheduledNotificationsAsync: async () => cancelAll(),
  getNextTriggerDateAsync: async trigger => next(trigger, Date.now()),
})
