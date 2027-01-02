import { native } from './base'
import { categories } from './system/notifications'

const both = ([identifier, { actions, options }]) => ({ identifier, actions, options })
export default native('ExpoNotificationCategoriesModule', {
  getNotificationCategoriesAsync: async () => [...categories].map(both),
  setNotificationCategoryAsync: async (identifier, actions, options = {}) => { categories.set(identifier, { actions, options }); return { identifier, actions, options } },
  deleteNotificationCategoryAsync: async identifier => categories.delete(identifier),
})
