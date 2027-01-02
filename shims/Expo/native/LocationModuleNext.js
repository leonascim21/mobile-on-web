// `expo-location/next`.
import { allow, native, Shared } from './base'
import { addressAt, find, position } from './system/place'
import { isRegistered, register, run, unregister } from './system/tasks'

function now() {
  const { latitude, longitude, altitude, heading, speed } = position()
  return { coordinates: { latitude, longitude }, horizontalAccuracy: 5, timestamp: Date.now(), altitude, mslAltitude: altitude, verticalAccuracy: 3, mocked: false, heading, headingAccuracy: 10, speed, speedAccuracy: 0.5 }
}
const addressOf = coordinates => { const { name, formattedAddress, city, country, isoCountryCode } = addressAt(coordinates); return { coordinates, name, formattedAddress, city, country, isoCountryCode } }

class PositionWatchHandle extends Shared {
  seconds = 1
  isPaused = false
  startObserving() { this.restart() }
  stopObserving() { clearInterval(this.timer); this.timer = undefined }
  tell = () => this.emit('positionChanged', { data: now(), error: null })
  pause() { this.isPaused = true; this.stopObserving() }
  resume() { this.isPaused = false; return this.restart() }
  withProfile() { return this }
  withInterval(seconds) { this.seconds = seconds; if (this.timer) this.restart(); return this }
  restart() {
    this.stopObserving()
    if (this.isPaused) return false
    this.timer = setInterval(this.tell, this.seconds * 1000)
    setTimeout(() => { if (this.timer) this.tell() }, 60)
    return true
  }
  status() { const isStarted = this.timer !== undefined; return { isSubscribed: this.listenerCount('positionChanged') > 0, canDeliverUpdates: true, isHandleAlive: true, isStarted, isPaused: this.isPaused, areUpdatesAllowed: true, isInForeground: true } }
  release() { this.stopObserving() }
}
const last = new Map()
class LocationUpdatesHandle {
  constructor(name) { this.name = name }
  withProfile() {}
  async start() {
    await this.stop()
    const timer = setInterval(() => { last.set(this.name, Date.now()); run(this.name, now()) }, 1000)
    register(this.name, 'location', {}, () => clearInterval(timer))
  }
  async stop() { unregister(this.name) }
  async hasStarted() { return isRegistered(this.name) }
  status() { return { isRunning: isRegistered(this.name), lastFixAt: last.get(this.name) ?? null } }
}
class BackgroundSession {
  static async ensureStarted() {}
  static async stop() {}
  static status() { return { stopOnTaskRemoved: false, unthrottled: true } }
}
class LocationProvider extends Shared {
  static Gms() { return new Shared() }
  static Android() { return new Shared() }
  static Fallback() { return new Shared() }
}
const allowed = allow({ scope: 'always', accuracy: 'full' })
export default native('LocationModuleNext', {
  PositionWatchHandle, LocationUpdatesHandle, BackgroundSession, LocationProvider,
  getForegroundPermissions: allowed, requestForegroundPermissions: allowed, getBackgroundPermissions: allowed, requestBackgroundPermissions: allowed, getNotificationPermissions: allow(), requestNotificationPermissions: allow(),
  setLocationProvider() {}, getSelectedLocationProviderName: () => 'CoreLocation', hasLocationServicesEnabled: () => true, enableLocationServices: async () => true,
  getPosition: async () => now(), watchPosition: () => new PositionWatchHandle(),
  geocode: async address => find(address).map(addressOf), reverseGeocode: async place => [addressOf(place)],
})
