// Files that load in the background, and where the phone goes while nobody looks.
import { DeviceEventEmitter } from 'react-native'
import { newId } from '../native/base'
import { blobOf, disk, documents, pathOf } from '../native/system/disk'
import { distance, position } from '../native/system/place'
import { download, stop, upload } from '../native/system/transfer'
import { provide, silent } from '../react-native/NativeModules'

const emit = (name, event) => DeviceEventEmitter.emit(name, event)
const tasks = new Map(), constants = { documents: pathOf(documents).replace(/\/$/, ''), TaskRunning: 0, TaskSuspended: 1, TaskCanceling: 2, TaskCompleted: 3, OnlyWifi: 0, AllNetworks: 1, PriorityHigh: 1, PriorityNormal: 0, PriorityLow: -1 }
/** Runs until it is through. What is paused starts over, as with a server that can't go on in the middle of a file. */
async function load(id) {
  const task = tasks.get(id), { url, destination, source, headers, method = 'POST', fieldName, mimeType, parameters, progressInterval = 1000 } = task, isUpload = !!source, kind = isUpload ? 'upload' : 'download', so = isUpload ? 'bytesUploaded' : 'bytesDownloaded'
  const name = task.name = {}
  let last = 0
  const tell = (size, all) => {
    Object.assign(task, { size, all })
    if (!task.begun) { task.begun = true; emit(`${kind}Begin`, { id, expectedBytes: all, headers: {} }) }
    if (Date.now() - last < progressInterval && size !== all) return
    last = Date.now()
    // The older package tells a share and the newer ones tell bytes.
    emit(`${kind}Progress`, [{ id, percent: all > 0 ? size / all : 0, written: size, total: all, [so]: size, bytesTotal: all }])
  }
  try {
    const done = isUpload ? await upload(url, source, { httpMethod: method, headers, uploadType: fieldName ? 1 : 0, fieldName, mimeType, parameters, name, tell }) : await download(url, destination, { headers, name, tell })
    tasks.delete(id)
    if (!isUpload && done.status >= 400) { disk.remove(destination); throw Object.assign(new Error(`The server answered ${done.status}`), { code: done.status }) }
    const size = isUpload ? blobOf(source).size : done.bytes.length
    if (!task.begun) tell(size, size)
    emit(`${kind}Complete`, { id, location: destination, responseCode: done.status, responseBody: done.body, responseHeaders: done.headers, [so]: size, bytesTotal: size })
  } catch (error) {
    if (error.name === 'AbortError') return
    tasks.delete(id)
    emit(`${kind}Failed`, { id, error: error.message, errorcode: error.code ?? -1, errorCode: error.code ?? -1 })
  }
}
const pause = async id => { const task = tasks.get(id); if (task) { task.isPaused = true; stop(task.name) } return null }
const resume = async id => { const task = tasks.get(id); if (task?.isPaused) { task.isPaused = false; load(id) } return null }
const end = async id => { const task = tasks.get(id); tasks.delete(id); if (task) stop(task.name); return null }
const begin = ({ id, source, destination, ...options }) => { tasks.set(id, { ...options, source: source && pathOf(source), destination: destination && pathOf(destination) }); load(id) }
const under = isUpload => async () => [...tasks].filter(([, one]) => !!one.source === isUpload).map(([id, { metadata = '{}', isPaused, size = 0, all = 0, destination }]) => ({ id, metadata, state: isPaused ? 1 : 0, percent: all > 0 ? size / all : 0, bytesWritten: size, totalBytes: all, bytesDownloaded: size, bytesUploaded: size, bytesTotal: all, destination }))

// Background Geolocation follows the demo's own walk through San Francisco.
let config = {}, isOn = false, timer, last, odometer = 0, isMoving = false
const places = [], fences = new Map(), watches = new Map()
const here = (more = {}) => {
  const { altitude, ...at } = position()
  return { uuid: newId(), timestamp: new Date().toISOString(), age: 0, odometer, is_moving: isMoving, event: '', coords: { ...at, accuracy: 5, altitude, ellipsoidal_altitude: altitude, altitude_accuracy: 3, heading_accuracy: 10, speed_accuracy: 0.5, floor: null }, activity: { type: 'walking', confidence: 100 }, battery: { level: 1, is_charging: true }, extras: {}, ...more }
}
const state = () => ({ ...config, enabled: isOn, isMoving, trackingMode: 1, schedulerEnabled: false, odometer, didLaunchInBackground: false, isFirstBoot: false })
function look() {
  const now = here(), moved = last ? distance(last.coords, now.coords) : 0
  for (const [id, fence] of fences) {
    const isIn = distance(fence, now.coords) <= fence.radius
    if (isIn !== !!fence.isIn) { fence.isIn = isIn; if (isIn ? fence.notifyOnEntry !== false : fence.notifyOnExit) emit('geofence', { identifier: id, action: isIn ? 'ENTER' : 'EXIT', location: now, extras: fence.extras ?? {}, timestamp: now.timestamp }) }
  }
  if (last && moved < (config.distanceFilter ?? config.geolocation?.distanceFilter ?? 10)) return
  odometer += moved
  last = now
  places.push(now)
  emit('location', now)
}
async function start() {
  if (isOn) return state()
  isOn = isMoving = true
  timer = setInterval(look, 1000)
  setTimeout(() => { emit('enabledchange', { enabled: true }); emit('motionchange', { isMoving, location: here({ event: 'motionchange' }) }); emit('activitychange', { activity: 'walking', confidence: 100 }); look() })
  return state()
}
async function halt() {
  clearInterval(timer)
  if (isOn) setTimeout(() => emit('enabledchange', { enabled: false }))
  isOn = isMoving = false
  last = undefined
  return state()
}
const set = async more => { Object.assign(config, more); return state() }
const provider = async () => ({ enabled: true, status: 3, gps: true, network: true, accuracyAuthorization: 0, platform: 'ios' })
/** For the packages that only ask where the phone is. */
const point = () => { const { coords: { altitude_accuracy: altitudeAccuracy, latitude, longitude, altitude, accuracy, heading, speed } } = here(); return { coords: { latitude, longitude, altitude, accuracy, altitudeAccuracy, heading, speed }, timestamp: Date.now() } }
let watching
const geolocation = {
  getCurrentPosition: (_options, done) => { setTimeout(() => done(point()), 200) }, stopObserving: () => clearInterval(watching), addListener() {}, removeListeners() {}, setConfiguration() {},
  startObserving: ({ distanceFilter = 0 } = {}) => {
    clearInterval(watching)
    let before
    const tell = () => { const now = point(); if (before && distance(before.coords, now.coords) < distanceFilter) return; before = now; emit('geolocationDidChange', now) }
    watching = setInterval(tell, 1000)
    setTimeout(tell, 60)
  },
}
const fenceOf = ([identifier, { isIn: _, ...one }]) => ({ identifier, ...one })

provide({
  RNCGeolocation: { ...geolocation, requestAuthorization: done => done?.() }, RNFusedLocation: { ...geolocation, requestAuthorization: async () => 'granted' },
  RNBackgroundDownloader: silent({
    ...constants, download: begin, upload: begin, pauseTask: pause, resumeTask: resume, stopTask: end, pauseUploadTask: pause, resumeUploadTask: resume, stopUploadTask: end, updateTaskHeaders: async (id, headers) => { const task = tasks.get(id); if (task) task.headers = headers; return !!task },
    getExistingDownloadTasks: under(false), getExistingUploadTasks: under(true), checkForExistingDownloads: under(false), addListener() {}, removeListeners() {}, onDownloadBegin: undefined,
  }),
  RNBackgroundGeolocation: silent({
    ready: set, configure: set, setConfig: set, reset: async more => { config = {}; return set(more) }, getState: async () => state(), start, stop: halt, startGeofences: start, startSchedule: async () => state(), stopSchedule: async () => state(), changePace: async to => { isMoving = to; return state() },
    getCurrentPosition: async ({ extras } = {}) => here({ extras }), watchPosition: async ({ interval = 1000 } = {}) => { const id = watches.size + 1; watches.set(id, setInterval(() => emit('watchposition', here()), interval)); return id }, stopWatchPosition: async id => { clearInterval(watches.get(id)); return true },
    getOdometer: async () => odometer, setOdometer: async to => { odometer = to; return here() }, getLocations: async () => [...places], getCount: async () => places.length, destroyLocations: async () => { places.length = 0; return true }, destroyLocation: async id => { places.splice(places.findIndex(one => one.uuid === id) >>> 0, 1); return true }, insertLocation: async one => { places.push(one); return one.uuid ?? '' }, sync: async () => places.splice(0),
    addGeofence: async ({ identifier, ...one }) => { fences.set(identifier, one); return true }, addGeofences: async all => { for (const { identifier, ...one } of all) fences.set(identifier, one); return true }, removeGeofence: async id => fences.delete(id), removeGeofences: async ids => { if (ids?.length) ids.forEach(id => fences.delete(id)); else fences.clear(); return true },
    getGeofences: async () => [...fences].map(fenceOf), getGeofence: async id => (fences.has(id) ? fenceOf([id, fences.get(id)]) : null), geofenceExists: async id => fences.has(id), beginBackgroundTask: async () => 1, finish: async id => id,
    getTransistorToken: async () => ({ accessToken: 'demo', refreshToken: 'demo', expires: -1, url: '' }), getLog: async () => '', log: async () => true, getSensors: async () => ({ platform: 'ios', motion_hardware: true, accelerometer: true, gyroscope: true, magnetometer: true }), getDeviceInfo: async () => ({ uuid: 'demo', model: 'iPhone18,1', platform: 'ios', manufacturer: 'Apple', version: '26.0', framework: 'react-native' }),
    isPowerSaveMode: async () => false, isIgnoringBatteryOptimizations: async () => true, getProviderState: provider, requestPermission: async () => 3, requestTemporaryFullAccuracy: async () => 0, addListener() {}, removeListeners() {},
  }),
})
