// The native halves of packages for Wi-Fi, Bluetooth and what else is near. The phone is in a Wi-Fi at home, its Bluetooth is on,
// and no other device is there.
import { Alert, DeviceEventEmitter } from 'react-native'
import { CodedError } from '../native/base'
import { name as appName } from '../native/system/app'
import { provideHybrids } from './nitro'
import { provide } from '../react-native/NativeModules'

const emit = (name, body) => setTimeout(() => DeviceEventEmitter.emit(name, body))
const address = '192.168.1.24'

let network = 'Home'
/** Asks like iOS does, and then the phone is in that network. */
function join(ssid) {
  if (!ssid) throw new CodedError('invalidSSID', 'Error while configuring WiFi')
  if (ssid === network) return null
  return new Promise((done, fail) => Alert.alert(`“${appName}” Wants to Join Wi-Fi Network “${ssid}”?`, undefined, [
    { text: 'Cancel', style: 'cancel', onPress: () => fail(new CodedError('userDenied', 'user denied.')) }, { text: 'Join', onPress: () => { network = ssid; done(null) } },
  ]))
}
const protectedBy = passphrase => { if (passphrase && passphrase.length < 8) throw new CodedError('invalidPassphrase', 'invalid WPA/WPA2 passphrase.') }
const joinWith = async (ssid, passphrase) => { protectedBy(passphrase); return join(ssid) }
const noDevice = async () => { throw new CodedError('device_not_found', 'Device is not currently bonded/paired') }, notConnected = async () => { throw new CodedError('device_not_connected', 'Device is not currently connected') }
const notOnPhones = async () => { throw new CodedError('UNSUPPORTED', 'Not implemented in iOS') }

provide({
  RNNetworkInfo: {
    getSSID: async () => network, getBSSID: async () => '3c:22:fb:10:8e:41', getBroadcast: async () => '192.168.1.255', getIPAddress: async () => address, getIPV4Address: async () => address, getWIFIIPV4Address: async () => address,
    getGatewayIPAddress: async () => '192.168.1.1', getSubnet: async () => '255.255.255.0',
  },
  WifiManager: {
    getCurrentWifiSSID: async () => network, connectToSSID: async ssid => join(ssid), connectToSSIDPrefix: async ssid => join(ssid), connectToProtectedSSID: joinWith, connectToProtectedSSIDOnce: joinWith, connectToProtectedSSIDPrefix: joinWith, connectToProtectedSSIDPrefixOnce: joinWith,
    connectToProtectedWifiSSID: async ({ ssid, password }) => joinWith(ssid, password),
    async disconnectFromSSID(ssid) { if (ssid === network) network = 'Home'; return null },
  },

  RNBluetoothStateManager: { EVENT_BLUETOOTH_STATE_CHANGE: 'EVENT_BLUETOOTH_STATE_CHANGE', getState: async () => 'PoweredOn', openSettings: async () => null, enable: notOnPhones, disable: notOnPhones, requestToEnable: notOnPhones, addListener() {}, removeListeners() {} },
  RNBluetoothClassic: {
    isBluetoothEnabled: async () => true, getBondedDevices: async () => [], getConnectedDevices: async () => [], connectToDevice: noDevice, isDeviceConnected: async () => false, addListener() {}, removeListener() {}, removeAllListeners() {},
    ...Object.fromEntries(['disconnectFromDevice', 'getConnectedDevice', 'writeToDevice', 'readFromDevice', 'clearFromDevice', 'availableFromDevice'].map(name => [name, notConnected])),
  },
})
provideHybrids({
  BluetoothStateManager: () => {
    let last = 0
    return { getState: async () => 'PoweredOn', getStateSync: () => 'PoweredOn', addListener: () => last++, removeListener() {}, openSettings: async () => {}, requestToEnable: notOnPhones, requestToDisable: notOnPhones, dispose() {} }
  },
})

// Zeroconf finds what the app itself has published, and nothing else. Since version 0.15 each search has a number.
const published = new Map(), searches = new Map()
const shown = ({ name, type, protocol, domain, port, txt }, isFound) => ({ name, fullName: `${name}._${type}._${protocol}.${domain}`, ...isFound ? { host: 'iPhone.local.' } : {}, port, addresses: isFound ? [address] : [], txt })
const isOne = (service, search) => service.type === search.type && service.protocol === search.protocol
function found(service, [scanId, search]) {
  if (!isOne(service, search)) return
  const more = scanId === undefined ? {} : { scanId }
  emit('RNZeroconfFound', { name: service.name, ...more })
  emit('RNZeroconfResolved', { ...shown(service, true), ...more })
}
const domainOf = domain => domain || 'local.'
provide({
  RNZeroconf: {
    scan(...told) {
      const [scanId, type, protocol] = typeof told[4] === 'object' ? told : [undefined, ...told], search = { type, protocol }
      searches.set(scanId, search)
      emit('RNZeroconfStart', scanId === undefined ? undefined : { scanId })
      for (const service of published.values()) found(service, [scanId, search])
    },
    stop(scanId) { if (!searches.delete(scanId)) searches.delete(undefined); emit('RNZeroconfStop', scanId ? { scanId } : undefined) },
    async registerService(type, protocol, domain, name, port, txt) {
      let free = name
      for (let count = 2; published.has(free); count++) free = `${name} (${count})`
      const service = { type, protocol, domain: domainOf(domain), name: free, port, txt: Array.isArray(txt) ? Object.fromEntries(txt) : txt ?? {} }
      published.set(free, service)
      emit('RNZeroconfServiceRegistered', shown(service))
      for (const search of searches) found(service, search)
      return shown(service)
    },
    async updateService(name, txt) {
      const service = published.get(name)
      if (!service) throw new CodedError('NOT_PUBLISHED', `Service ${name} is not published`)
      service.txt = Object.fromEntries(txt)
      return shown(service)
    },
    async unregisterService(name) {
      const service = published.get(name)
      if (!service) throw new CodedError('NOT_PUBLISHED', `Service ${name} is not published`)
      published.delete(name)
      emit('RNZeroconfServiceUnregistered', shown(service))
      for (const [scanId, search] of searches) if (isOne(service, search)) emit('RNZeroconfRemove', { name, ...scanId === undefined ? {} : { scanId } })
      return shown(service)
    },
    async resolveService(name, type, protocol) {
      const service = published.get(name)
      if (!service || !isOne(service, { type, protocol })) throw new CodedError('TIMEOUT', `Service ${name} didn’t answer in time`)
      return shown(service, true)
    },
    checkLocalNetworkAccess: async () => 'granted', addListener() {}, removeListeners() {},
  },
})
