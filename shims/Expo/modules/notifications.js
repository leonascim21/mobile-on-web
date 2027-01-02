// Notifications of the packages for apps without Expo, all with the phone's one list of them: what is to come, what was there, and the banner.
import { DeviceEventEmitter } from 'react-native'
import { kept, newId } from '../native/base'
import tokens from '../native/ExpoPushTokenManager'
import { allPlanned, cancel, cancelAll, categories, deciders, dismiss, dueOf, emitter, present, presented, schedule } from '../native/system/notifications'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, body) => setTimeout(() => DeviceEventEmitter.emit(name, body))
const time = value => (typeof value === 'number' ? value : new Date(value).getTime()), all = { shouldShowBanner: true, shouldShowList: true, shouldSetBadge: true }
const clear = () => { for (const { request } of [...presented]) dismiss(request.identifier) }
const badge = count => { kept.set('badge', count); if (!count) clear() }
const isDefault = action => action === 'expo.modules.notifications.actions.DEFAULT', apple = action => (isDefault(action) ? 'com.apple.UNNotificationDefaultActionIdentifier' : action)
const onTap = listener => emitter.addListener('onDidReceiveNotificationResponse', listener)
/** The parts of a date that come back: `{ hour, minute, second }` is every day. */
const parts = { year: date => date.getFullYear(), month: date => date.getMonth() + 1, day: date => date.getDate(), weekday: date => date.getDay() + 1, hour: date => date.getHours(), minute: date => date.getMinutes(), second: date => date.getSeconds() }
const every = (at, units) => ({ type: 'calendar', repeats: true, ...Object.fromEntries(units.map(unit => [unit, parts[unit](new Date(at))])) })

// Notifee. It keeps the whole of what the app gave it with each notification, as it does on a phone.
const seconds = { SECONDS: 1, MINUTES: 60, HOURS: 3600, DAYS: 86400 }, repeated = [['minute', 'second'], ['hour', 'minute', 'second'], ['weekday', 'hour', 'minute', 'second']]
const notifee = (type, detail) => emit('app.notifee.notification-event', { type, detail })
function toContent({ title, subtitle, body, data, ios = {} }, notification, trigger) {
  return { title, subtitle, body, badge: ios.badgeCount, sound: ios.sound ?? null, attachments: ios.attachments?.map(one => ({ identifier: one.id, url: one.url })), categoryIdentifier: ios.categoryId, threadIdentifier: ios.threadId, data: { ...data, __notifee_notification: notification, ...trigger && { __notifee_trigger: trigger } } }
}
const ofNotifee = ({ content, identifier }) => ({ notification: content.data.__notifee_notification ?? { id: identifier, title: content.title ?? undefined, subtitle: content.subtitle ?? undefined, body: content.body ?? undefined, data: content.data, ios: {} }, trigger: content.data.__notifee_trigger })
deciders.add(({ request }) => {
  const { __notifee_notification: notification, __notifee_trigger: trigger } = request.content.data
  if (!notification) return
  if (trigger) notifee(3, { notification })
  const { alert, badge: count, banner, list } = notification.ios?.foregroundPresentationOptions ?? { banner: true, list: true }
  return { shouldShowBanner: !!(banner || (alert && !list)), shouldShowList: !!(list || (alert && !banner)), shouldSetBadge: !!count }
})
const settings = { authorizationStatus: 1, ios: { alert: 1, badge: 1, criticalAlert: 1, showPreviews: 1, sound: 1, carPlay: 1, lockScreen: 1, announcement: 1, notificationCenter: 1, inAppNotificationSettings: 1, authorizationStatus: 1 } }
const gone = ids => { for (const id of ids) { cancel(id); dismiss(id) } }, count = () => kept.get('badge', 0)
let notifeeCategories = []
provide({
  NotifeeApiModule: silent({
    async displayNotification(notification) { present(notification.id, toContent(notification, notification), null); notifee(3, { notification }) },
    async createTriggerNotification(notification, trigger) {
      const again = repeated[trigger.repeatFrequency]
      schedule(notification.id, toContent(notification, notification, trigger), trigger.type === 1 ? { type: 'timeInterval', seconds: trigger.interval * seconds[trigger.timeUnit], repeats: true } : again ? every(trigger.timestamp, again) : { type: 'date', timestamp: trigger.timestamp })
      notifee(7, { notification })
    },
    getTriggerNotificationIds: async () => allPlanned().map(one => one.identifier), getTriggerNotifications: async () => allPlanned().map(ofNotifee),
    getDisplayedNotifications: async () => presented.map(({ request, date }) => ({ id: request.identifier, date, ...ofNotifee(request) })),
    cancelNotification: async id => gone([id]), cancelDisplayedNotification: async id => dismiss(id), cancelTriggerNotification: async id => cancel(id),
    async cancelAllNotifications() { cancelAll(); clear() }, cancelDisplayedNotifications: async () => clear(), cancelTriggerNotifications: async () => cancelAll(),
    cancelAllNotificationsWithIds: async ids => gone(ids), cancelDisplayedNotificationsWithIds: async ids => ids.forEach(dismiss), cancelTriggerNotificationsWithIds: async ids => ids.forEach(cancel),
    requestPermission: async () => settings, getNotificationSettings: async () => settings, getInitialNotification: async () => null,
    async setNotificationCategories(list) {
      notifeeCategories = list
      for (const { id, actions = [] } of list) categories.set(id, { options: { customDismissAction: true }, actions: actions.map(({ id: identifier, title, input, destructive }) => ({ identifier, buttonTitle: title, options: { isDestructive: destructive }, ...input && { textInput: { placeholder: input.placeholderText ?? '', submitButtonTitle: input.buttonText ?? 'Send' } } })) })
    },
    getNotificationCategories: async () => notifeeCategories,
    getBadgeCount: async () => count(), setBadgeCount: async number => badge(number), incrementBadgeCount: async by => badge(count() + by), decrementBadgeCount: async by => badge(Math.max(0, count() - by)),
  }),
})
onTap(({ notification: { request }, actionIdentifier, userText }) => {
  const { __notifee_notification: notification } = request.content.data
  if (!notification) return
  if (/Dismiss/.test(actionIdentifier)) return notifee(0, { notification })
  notifee(isDefault(actionIdentifier) ? 1 : 2, { notification, pressAction: { id: isDefault(actionIdentifier) ? 'default' : actionIdentifier }, ...userText !== undefined && { input: userText } })
})

// The package that was React Native's own once, and React Native's own, which is the same with less.
const repeating = { year: ['month', 'day', 'hour', 'minute', 'second'], month: ['day', 'hour', 'minute', 'second'], week: ['weekday', 'hour', 'minute', 'second'], day: ['hour', 'minute', 'second'], hour: ['minute', 'second'], minute: ['second'] }
const iso = value => new Date(value).toISOString(), allowed = { alert: true, badge: true, sound: true, critical: false, lockScreen: true, notificationCenter: true, authorizationStatus: 2 }
const own = (owner, details, more) => ({ ...details.userInfo, __owner: owner, ...more }), info = ({ __owner, __details, ...rest }) => rest
function manager(owner, format) {
  const mine = ({ content }) => content.data.__owner === owner
  const local = ({ alertTitle = null, alertBody = null, applicationIconBadgeNumber, category, soundName, isSilent, userInfo, repeatInterval, fireDate }, isNow) => {
    const at = fireDate === undefined || fireDate === null ? Date.now() : time(fireDate)
    const content = { title: alertTitle, body: alertBody, badge: applicationIconBadgeNumber, categoryIdentifier: category, sound: isSilent ? null : soundName ?? 'default', data: own(owner, { userInfo }, { __details: { alertAction: null, repeatInterval: 0, fireDate: iso(at) } }), image: userInfo?.image }
    schedule(newId(), content, isNow || (at <= Date.now() && !repeatInterval) ? null : repeatInterval in repeating ? every(at, repeating[repeatInterval]) : { type: 'date', timestamp: at })
  }
  deciders.add(({ request }) => (mine(request) ? all : undefined))
  onTap(({ notification, actionIdentifier, userText }) => {
    if (!mine(notification.request) || /Dismiss/.test(actionIdentifier)) return
    const made = format(notification.request, notification.date), action = apple(actionIdentifier)
    emit('localNotificationReceived', { ...made, userInfo: { ...made.userInfo, userInteraction: 1, actionIdentifier: action }, actionIdentifier: action, ...userText !== undefined && { userText } })
  })
  return silent({
    presentLocalNotification: details => local(details, true), scheduleLocalNotification: details => local(details),
    addNotificationRequest({ id, title, subtitle, body, badge: number, category, threadId, sound, isSilent, userInfo, fireDate, repeats, repeatsComponent }) {
      const at = fireDate === undefined || fireDate === null ? null : time(fireDate), units = Object.keys(repeatsComponent ?? {}).filter(unit => repeatsComponent[unit]).map(unit => (unit === 'dayOfWeek' ? 'weekday' : unit))
      schedule(id ?? newId(), { title, subtitle, body, badge: number, categoryIdentifier: category, threadIdentifier: threadId, sound: isSilent ? null : sound ?? 'default', data: own(owner, { userInfo }), image: userInfo?.fcm_options?.image ?? userInfo?.image }, at === null ? null : repeats ? every(at, units) : { type: 'date', timestamp: at })
    },
    setNotificationCategories(list) { for (const { id, actions = [] } of list) categories.set(id, { options: {}, actions: actions.map(one => ({ identifier: one.id, buttonTitle: one.title, options: { isDestructive: one.options?.destructive }, ...one.textInput && { textInput: { placeholder: one.textInput.placeholder ?? '', submitButtonTitle: one.textInput.buttonTitle ?? 'Send' } } })) }) },
    cancelAllLocalNotifications: () => cancelAll(), removeAllPendingNotificationRequests: () => cancelAll(), removePendingNotificationRequests: ids => ids.forEach(cancel), removeAllDeliveredNotifications: () => clear(), removeDeliveredNotifications: ids => ids.forEach(dismiss),
    cancelLocalNotifications(wanted) { for (const { identifier, content } of allPlanned()) if (Object.keys(wanted).every(key => content.data[key] === wanted[key])) cancel(identifier) },
    setApplicationIconBadgeNumber: number => badge(number), getApplicationIconBadgeNumber: tell => tell(count()),
    getScheduledLocalNotifications: tell => tell(allPlanned().map(one => ({ alertTitle: one.content.title, alertBody: one.content.body, applicationIconBadgeNumber: one.content.badge ?? 0, category: one.content.categoryIdentifier, soundName: one.content.sound, userInfo: info(one.content.data), remote: false, ...one.content.data.__details }))),
    getPendingNotificationRequests: tell => tell(allPlanned().map(one => { const { identifier: id, ...rest } = asRequest(one); return { id, ...rest, date: iso(dueOf(id) ?? Date.now()) } })),
    getDeliveredNotifications: tell => tell(presented.map(({ request, date }) => asRequest(request, date))),
    requestPermissions: async () => { emit('remoteNotificationsRegistered', { deviceToken: await tokens.getDevicePushTokenAsync() }); return allowed }, checkPermissions: tell => tell(allowed), getAuthorizationStatus: tell => tell(2),
    getInitialNotification: async () => null, onFinishRemoteNotification() {}, abandonPermissions() {},
  })
}
const asRequest = ({ identifier, content }, date) => ({ identifier, ...date && { date: iso(date) }, title: content.title, subtitle: content.subtitle, body: content.body, badge: content.badge, sound: content.sound, category: content.categoryIdentifier, 'thread-id': content.threadIdentifier, userInfo: info(content.data) })
const asLocal = ({ content }) => ({ alertTitle: content.title, alertBody: content.body, applicationIconBadgeNumber: content.badge ?? 0, soundName: content.sound, category: content.categoryIdentifier, userInfo: info(content.data), remote: false, ...content.data.__details })
provide({ RNCPushNotificationIOS: manager('community', asRequest), PushNotificationManager: manager('react-native', asLocal) })

// react-native-notifications. It asks the app whether one shows while it is open.
const payload = ({ identifier, content }, date) => ({ identifier, ...date && { date: iso(date) }, title: content.title, body: content.body, category: content.categoryIdentifier, thread: content.threadIdentifier, ...info(content.data) })
const asked = new Map(), isWix = request => request.content.data.__owner === 'notifications'
deciders.add(({ request, date }) => {
  // One that nobody waits for shows all the same: on a phone one would leave the app, and that isn't possible here.
  if (!isWix(request) || !DeviceEventEmitter.listenerCount('notificationReceived')) return
  emit('notificationReceived', payload(request, date))
  return new Promise(done => { asked.set(request.identifier, ({ alert, badge: number } = {}) => done({ shouldShowBanner: !!alert, shouldShowList: !!alert, shouldSetBadge: !!number })); setTimeout(() => done({}), 30000) })
})
onTap(({ notification: { request, date }, actionIdentifier, userText }) => { if (isWix(request) && !/Dismiss/.test(actionIdentifier)) emit('notificationOpened', { notification: payload(request, date), identifier: request.identifier, action: { identifier: apple(actionIdentifier), ...userText !== undefined && { text: userText } } }) })
provide({
  RNEventEmitter: silent(),
  RNBridgeModule: silent({
    async requestPermissions() { emit('remoteNotificationsRegistered', { deviceToken: await tokens.getDevicePushTokenAsync() }) }, registerPushKit() {}, abandonPermissions() {}, refreshToken() {},
    postLocalNotification({ fireDate, ...details }, id) {
      const at = fireDate === undefined || fireDate === null ? null : time(fireDate)
      schedule(String(id), { title: details.title, body: details.body, sound: details.silent ? null : details.sound ?? 'default', categoryIdentifier: details.category, data: { ...details, ...at && { fireDate: iso(at) }, __owner: 'notifications' } }, at ? { type: 'date', timestamp: at } : null)
    },
    cancelLocalNotification: id => cancel(String(id)), cancelAllLocalNotifications: () => cancelAll(), removeAllDeliveredNotifications: () => clear(), removeDeliveredNotifications: ids => ids.forEach(dismiss), getDeliveredNotifications: async () => presented.map(({ request, date }) => payload(request, date)),
    setCategories(list) { for (const { identifier: id, actions = [] } of list) categories.set(id, { options: {}, actions: actions.map(one => ({ identifier: one.identifier, buttonTitle: one.title, options: { isDestructive: one.destructive }, ...one.textInput && { textInput: { placeholder: one.textInput.placeholder ?? '', submitButtonTitle: one.textInput.buttonTitle ?? 'Send' } } })) }) },
    getBadgeCount: async () => count(), setBadgeCount: number => badge(number), getInitialNotification: async () => null, isRegisteredForRemoteNotifications: async () => true,
    checkPermissions: async () => ({ badge: true, sound: true, alert: true, carPlay: true, criticalAlert: false, notificationCenter: true, lockScreen: true, provisional: false, providesAppNotificationSettings: false, announcement: false }),
    finishPresentingNotification(id, options) { asked.get(id)?.(options); asked.delete(id) },
  }),
})
