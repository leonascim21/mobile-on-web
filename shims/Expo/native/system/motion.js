// The movement sensors of a phone that lies in someone's quiet hand.
import { allow, native } from '../base'

const wave = (time, ...parts) => parts.reduce((sum, [often, high, start = 0]) => sum + Math.sin(time * often + start) * high, 0)
/** How far it is tilted, in radians: back a little, as one holds it. */
export const tilt = time => ({ alpha: wave(time, [0.23, 0.03], [1.1, 0.004]), beta: 0.62 + wave(time, [0.61, 0.018], [1.7, 0.005, 1]), gamma: wave(time, [0.47, 0.022, 2], [1.9, 0.004]) })
const rate = time => { const [a, b] = [tilt(time), tilt(time + 0.01)]; return { alpha: (b.alpha - a.alpha) * 100, beta: (b.beta - a.beta) * 100, gamma: (b.gamma - a.gamma) * 100 } }
const shake = time => ({ x: wave(time, [7.3, 0.0012], [13, 0.0008]), y: wave(time, [6.1, 0.0012, 1], [11, 0.0009]), z: wave(time, [8.7, 0.0015, 2], [15, 0.0008]) })
/** The pull of the earth, in g, as the phone feels it. */
export const pull = time => { const { beta, gamma } = tilt(time); return { x: Math.sin(gamma) * Math.cos(beta), y: -Math.sin(beta), z: -Math.cos(beta) * Math.cos(gamma) } }

/** What each sensor says at a time, in seconds. */
export const all = {
  accelerometer: time => { const [a, b] = [pull(time), shake(time)]; return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z } },
  gyroscope: time => { const { alpha, beta, gamma } = rate(time); return { x: beta, y: gamma, z: alpha } },
  magnetometer: time => ({ x: 21.4 + wave(time, [0.3, 0.6]), y: -14.2 + wave(time, [0.41, 0.5]), z: -40.8 + wave(time, [0.37, 0.5]) }),
  magnetometerUncalibrated: time => ({ x: 121.4 + wave(time, [0.3, 0.6]), y: -214.2 + wave(time, [0.41, 0.5]), z: -340.8 + wave(time, [0.37, 0.5]) }),
  barometer: time => ({ pressure: 1013.2 + wave(time, [0.05, 0.03]), relativeAltitude: wave(time, [0.05, 0.25]) }),
  deviceMotion(time, interval) {
    const g = pull(time), a = shake(time), at = { timestamp: time }, metres = one => one * 9.80665, { alpha, beta, gamma } = rate(time), degrees = 180 / Math.PI
    return {
      acceleration: { x: metres(a.x), y: metres(a.y), z: metres(a.z), ...at }, accelerationIncludingGravity: { x: metres(a.x + g.x), y: metres(a.y + g.y), z: metres(a.z + g.z), ...at },
      rotation: { ...tilt(time), ...at }, rotationRate: { alpha: beta * degrees, beta: gamma * degrees, gamma: alpha * degrees, ...at }, interval, orientation: 0,
    }
  },
}

export function sensor(module, kind) {
  let every = 100, timer
  const start = () => { clearInterval(timer); timer = setInterval(() => { const time = performance.now() / 1000; made.emit(`${kind}DidUpdate`, { ...all[kind](time, every), timestamp: time }) }, every) }
  const made = native(module, {
    Gravity: 9.80665, isAvailableAsync: async () => true, getPermissionsAsync: allow(), requestPermissionsAsync: allow(),
    setUpdateInterval(time) { every = Math.max(10, time || 16); if (timer) start() },
    startObserving: start, stopObserving() { clearInterval(timer); timer = undefined },
  })
  return made
}
