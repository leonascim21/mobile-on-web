// React Native's own notifications, which it has for older apps.
import { DeviceEventEmitter } from 'react-native-web'
import NativeModules from './NativeModules'
import '../modules/notifications'

const phone = NativeModules.PushNotificationManager, listeners = new Map()
const names = { notification: 'remoteNotificationReceived', localNotification: 'localNotificationReceived', register: 'remoteNotificationsRegistered', registrationError: 'remoteNotificationRegistrationError' }
const passed = ['presentLocalNotification', 'scheduleLocalNotification', 'cancelAllLocalNotifications', 'removeAllDeliveredNotifications', 'getDeliveredNotifications', 'removeDeliveredNotifications', 'setApplicationIconBadgeNumber', 'getApplicationIconBadgeNumber',
  'cancelLocalNotifications', 'getScheduledLocalNotifications', 'abandonPermissions', 'checkPermissions', 'getAuthorizationStatus']

class PushNotificationIOS {
  static FetchResult = { NewData: 'UIBackgroundFetchResultNewData', NoData: 'UIBackgroundFetchResultNoData', ResultFailed: 'UIBackgroundFetchResultFailed' }
  static AuthorizationStatus = { UNAuthorizationStatusNotDetermined: 0, UNAuthorizationStatusDenied: 1, UNAuthorizationStatusAuthorized: 2, UNAuthorizationStatusProvisional: 3 }
  static requestPermissions(permissions) { return phone.requestPermissions(permissions) }
  static async getInitialNotification() { return null }
  static addEventListener(type, handler) {
    listeners.set(type, DeviceEventEmitter.addListener(names[type], body => handler(type === 'register' ? body.deviceToken : type === 'registrationError' ? body : new PushNotificationIOS(body))))
  }
  static removeEventListener(type) { listeners.get(type)?.remove(); listeners.delete(type) }

  constructor({ alertBody, soundName, category, applicationIconBadgeNumber, userInfo }) { this.one = { alertBody, soundName, category, applicationIconBadgeNumber, userInfo } }
  finish() {}
  getMessage() { return this.one.alertBody }
  getAlert() { return this.one.alertBody }
  getSound() { return this.one.soundName }
  getCategory() { return this.one.category }
  getBadgeCount() { return this.one.applicationIconBadgeNumber }
  getData() { return this.one.userInfo }
  getContentAvailable() {}
  getThreadID() {}
}
for (const name of passed) PushNotificationIOS[name] = (...told) => { phone[name](...told) }
export default PushNotificationIOS
