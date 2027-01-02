// The visitor allows everything, once the app asks.
import { provide } from '../react-native/NativeModules'

const asked = new Set(), all = ['APP_TRACKING_TRANSPARENCY', 'BLUETOOTH', 'CALENDARS', 'CALENDARS_WRITE_ONLY', 'CAMERA', 'CONTACTS', 'FACE_ID', 'LOCATION_ALWAYS', 'LOCATION_WHEN_IN_USE', 'MEDIA_LIBRARY', 'MICROPHONE', 'MOTION', 'PHOTO_LIBRARY', 'PHOTO_LIBRARY_ADD_ONLY', 'REMINDERS', 'SIRI', 'SPEECH_RECOGNITION', 'STOREKIT']
// Older versions ask by the name alone, and nobody has the others on an iPhone.
const known = permission => (permission.startsWith('ios.permission.') ? all.includes(permission.slice(15)) : all.includes(permission))
const check = async permission => (!known(permission) ? 'unavailable' : asked.has(permission) ? 'granted' : 'denied')
const request = async permission => { if (known(permission)) asked.add(permission); return check(permission) }
const each = async (permissions, one) => Object.fromEntries(await Promise.all(permissions.map(async name => [name, await one(name)])))
const settings = options => Object.fromEntries(['alert', 'badge', 'sound', 'lockScreen', 'notificationCenter', ...options].map(name => [name, true]))
let wanted

const native = {
  available: all.map(name => `ios.permission.${name}`), getConstants: () => native,
  check, request, checkMultiple: list => each(list, check), requestMultiple: list => each(list, request),
  checkNotifications: async () => (wanted ? { status: 'granted', settings: settings(wanted) } : { status: 'denied', settings: {} }),
  requestNotifications: async options => { wanted = options ?? []; return native.checkNotifications() },
  checkLocationAccuracy: async () => 'full', requestLocationAccuracy: async () => 'full',
  openSettings: async () => true, openLimitedPhotoLibraryPicker: async () => true, openPhotoPicker: async () => true, openContactPicker: async () => true,
  canScheduleExactAlarms: async () => false, canUseFullScreenIntent: async () => false, shouldShowRequestRationale: async () => false,
}
provide({ RNPermissions: native, RNPermissionsModule: native })
