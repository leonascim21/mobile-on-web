import { native } from './base'
import { dismiss, present, presented } from './system/notifications'

export default native('ExpoNotificationPresenter', {
  getPresentedNotificationsAsync: async () => [...presented], dismissNotificationAsync: async identifier => dismiss(identifier), dismissAllNotificationsAsync: async () => { presented.length = 0 },
  presentNotificationAsync: async (identifier, content) => { present(identifier, content, null); return identifier },
})
