import { allow, native } from './base'
import { addressAt, distance, find, position } from './system/place'
import { isRegistered, register, run, unregister } from './system/tasks'

const foreground = allow({ ios: { scope: 'always', accuracy: 'full' }, scope: 'always', accuracy: 'full' })
const now = (time = Date.now()) => ({ coords: { ...position(time), accuracy: 5, altitudeAccuracy: 3 }, timestamp: time })
const watches = new Map()
/** Calls with every new place, the first at once. iOS asks about once a second. */
function follow(id, { distanceInterval = 0 } = {}, tell) {
  end(id)
  let last
  const look = () => { const next = now(); if (last && distance(last.coords, next.coords) < distanceInterval) return; last = next; tell(next) }
  watches.set(id, setInterval(look, 1000))
  setTimeout(() => { if (watches.has(id)) look() }, 60)
}
const end = id => { clearInterval(watches.get(id)); watches.delete(id) }

const module = native('ExpoLocation', {
  getProviderStatusAsync: async () => ({ locationServicesEnabled: true, backgroundModeEnabled: true }), hasServicesEnabledAsync: async () => true, enableNetworkProviderAsync: async () => {},
  getPermissionsAsync: foreground, requestPermissionsAsync: foreground, getForegroundPermissionsAsync: foreground, requestForegroundPermissionsAsync: foreground, getBackgroundPermissionsAsync: foreground, requestBackgroundPermissionsAsync: foreground, getMotionActivityPermissionsAsync: allow(), requestMotionActivityPermissionsAsync: allow(),
  getCurrentPositionAsync: () => new Promise(done => setTimeout(() => done(now()), 250)),
  getLastKnownPositionAsync: async () => now(Date.now() - 1000),
  watchPositionImplAsync: async (watchId, options) => follow(watchId, options, location => module.emit('Expo.locationChanged', { watchId, location })),
  async watchDeviceHeading(watchId) {
    const tell = () => { const { heading } = position(), shown = heading + Math.sin(Date.now() / 900) * 1.5; module.emit('Expo.headingChanged', { watchId, heading: { trueHeading: shown, magHeading: (shown - 13 + 360) % 360, accuracy: 3 } }) }
    watches.set(watchId, setInterval(tell, 200))
    setTimeout(tell, 20)
  },
  async watchMotionActivityImplAsync(watchId) { setTimeout(() => module.emit('Expo.motionActivityChanged', { watchId, activity: { type: 'walking', confidence: 'high', timestamp: Date.now(), walking: true } }), 60) },
  removeWatchAsync: async id => end(id),
  geocodeAsync: async address => find(address).map(one => ({ ...one, altitude: 0, accuracy: 100 })),
  reverseGeocodeAsync: async place => [addressAt(place)],
  async startLocationUpdatesAsync(task, options) { register(task, 'location', options, () => end(task)); follow(task, options, location => run(task, { locations: [location] })) },
  async stopLocationUpdatesAsync(task) { unregister(task) },
  hasStartedLocationUpdatesAsync: async task => isRegistered(task),
  async startGeofencingAsync(task, { regions }) {
    register(task, 'geofencing', { regions }, () => end(task))
    const inside = new Map()
    follow(task, {}, ({ coords }) => regions.forEach((region, index) => {
      const isIn = distance(coords, region) <= region.radius
      if (isIn === inside.get(index)) return
      const isFirst = !inside.has(index)
      inside.set(index, isIn)
      // 1 is going in, or being there already.
      if (isIn ? region.notifyOnEnter !== false : !isFirst && region.notifyOnExit !== false) run(task, { eventType: isIn ? 1 : 2, region: { ...region, identifier: region.identifier ?? `${index}`, state: isIn ? 1 : 2 } })
    }))
  },
  async stopGeofencingAsync(task) { unregister(task) },
  hasStartedGeofencingAsync: async task => isRegistered(task),
})
export default module
