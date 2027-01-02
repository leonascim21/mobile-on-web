import { allow, native } from './base'

const permissions = allow({ ios: { status: 2, allowsAlert: true, allowsBadge: true, allowsSound: true, allowsDisplayInNotificationCenter: true, allowsDisplayOnLockScreen: true, allowsDisplayInCarPlay: null, allowsCriticalAlerts: null, alertStyle: 1, allowsPreviews: 1, providesAppNotificationSettings: false, allowsAnnouncements: null } })
export default native('ExpoNotificationPermissionsModule', { getPermissionsAsync: permissions, requestPermissionsAsync: permissions })
