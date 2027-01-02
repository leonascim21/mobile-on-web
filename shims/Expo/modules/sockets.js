// The native halves of the packages for TCP and UDP. A browser has neither, so there is a small network in the demo itself: its
// servers and clients reach each other at the phone's own addresses, and everything else can't be reached.
import { DeviceEventEmitter } from 'react-native'
import { provide } from '../react-native/NativeModules'

const phone = '192.168.1.24'
const isHere = host => ['localhost', '127.0.0.1', '0.0.0.0', '::1', '::', phone].includes(host)
const emit = (name, body) => DeviceEventEmitter.emit(name, body)
const taken = (ports, wanted) => { if (wanted) return ports.has(Number(wanted)) ? undefined : Number(wanted); let port = 49152; while (ports.has(port)) port++; return port }

// TCP. Each end of a connection has the number that JavaScript gave it, and the server's ends get numbers that it never gives.
const servers = new Map(), ends = new Map()
let last = 5000, lastPort = 52000
const serverAt = port => [...servers.values()].find(one => one.port === port)
/** Whatever an end hears comes in order, and not before the call that caused it is over. */
const tell = (id, name, body) => setTimeout(() => { if (ends.has(id) || name === 'close' || name === 'error') emit(name, { id, ...body }) })
function connect(id, host, port) {
  const server = isHere(host) && serverAt(port)
  if (!server) { ends.set(id, {}); tell(id, 'error', { error: isHere(host) ? 'Connection refused' : 'Network is unreachable' }); return }
  const other = last++, from = lastPort++, address = host === phone ? phone : '127.0.0.1'
  ends.set(id, { other })
  ends.set(other, { other: id, server: server.id })
  const info = { id: other, connection: { localAddress: address, localPort: port, remoteAddress: address, remotePort: from, remoteFamily: 'IPv4' } }
  setTimeout(() => emit(server.isSecure ? 'secureConnection' : 'connection', { id: server.id, info }))
  tell(id, 'connect', { connection: { localAddress: address, localPort: from, remoteAddress: address, remotePort: port, remoteFamily: 'IPv4' } })
}
function close(id) {
  const end = ends.get(id)
  if (!end) return
  ends.delete(id)
  tell(id, 'close', { hadError: false })
}
function finish(id) {
  const end = ends.get(id)
  if (!end || end.isDone) return
  end.isDone = true
  const other = ends.get(end.other)
  if (!other) { close(id); return }
  tell(end.other, 'end')
  // Both are done when the other one has said so too.
  if (other.isDone) setTimeout(() => { close(id); close(end.other) }, 5)
}

// UDP. `groups` are the many-to-many addresses that a socket listens to.
const sockets = new Map(), isGroup = address => /^(?:22[4-9]|23\d)\./.test(address), isEveryone = address => address === '255.255.255.255' || address === '192.168.1.255'

provide({
  TcpSockets: {
    connect: (id, host, port) => connect(id, host, port),
    write(id, data, msgId) {
      const end = ends.get(id)
      if (!end) { tell(id, 'error', { error: `no client found with id ${id}` }); return }
      tell(id, 'written', ends.has(end.other) && !end.isDone ? { msgId } : { msgId, err: 'Broken pipe' })
      if (ends.has(end.other) && !end.isDone) tell(end.other, 'data', { data })
    },
    end: finish,
    destroy(id) { const other = ends.get(id)?.other; close(id); if (ends.has(other)) { tell(other, 'end'); setTimeout(() => close(other), 5) } },
    close(id) { servers.delete(id) },
    listen(id, { port: wanted, host = '0.0.0.0', tls }) {
      const port = taken(new Map([...servers.values()].map(one => [one.port, one])), wanted)
      if (!port) { setTimeout(() => emit('error', { id, error: 'Address already in use' })); return }
      servers.set(id, { id, port, isSecure: !!tls })
      setTimeout(() => emit('listening', { id, connection: { localAddress: host === 'localhost' ? '127.0.0.1' : host, localPort: port, localFamily: 'IPv4' } }))
    },
    startTLS() {}, setNoDelay() {}, setKeepAlive() {}, pause() {}, resume() {}, addListener() {}, removeListeners() {},
    hasIdentity: async () => false, getPeerCertificate: async () => null, getCertificate: async () => null,
  },

  UdpSockets: {
    createSocket: id => { sockets.set(id, { groups: new Set() }) },
    bind(id, wanted, address, ...rest) {
      const socket = sockets.get(id), done = rest.at(-1), canShare = rest[0]?.reusePort
      const ports = new Map([...sockets.values()].filter(one => one.port && !(canShare && one.canShare)).map(one => [one.port, one])), port = taken(ports, wanted)
      if (!port) { setTimeout(() => done('Address already in use')); return }
      Object.assign(socket, { port, canShare })
      setTimeout(() => done(null, { address, port }))
    },
    send(id, data, port, address, done) {
      const from = sockets.get(id)
      if (!from) { setTimeout(() => done(`no client found with id ${id}`)); return }
      if (isEveryone(address) && !from.isBroadcasting) { setTimeout(() => done('Permission denied')); return }
      // What nobody listens to is lost without a word, as on any network.
      for (const [to, one] of sockets) if (one.port === Number(port) && (isHere(address) || isEveryone(address) || (isGroup(address) && one.groups.has(address)))) setTimeout(() => emit(`udp-${to}-data`, { data, address: isHere(address) && address !== phone ? '127.0.0.1' : phone, port: from.port, ts: String(Date.now()) }))
      setTimeout(() => done())
    },
    close(id, done) { sockets.delete(id); setTimeout(() => done?.()) },
    setBroadcast(id, isOn, done) { const one = sockets.get(id); if (one) one.isBroadcasting = isOn; setTimeout(() => done?.()) },
    addMembership: (id, group) => { sockets.get(id)?.groups.add(group) }, dropMembership: (id, group) => { sockets.get(id)?.groups.delete(group) },
  },
})
