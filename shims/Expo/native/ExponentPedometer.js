import { allow, native } from './base'

/** Steps of someone who is awake from 7 to 23 and walks about 8000 of them a day. */
function steps(from, to) {
  let sum = 0
  const hour = 3600000
  for (let at = Math.floor(from / hour) * hour; at < to; at += hour) {
    const clock = new Date(at).getHours(), busy = clock >= 7 && clock < 23 ? 320 + ((Math.imul(Math.floor(at / hour), 2654435761) >>> 0) % 360) : 0
    sum += busy * (Math.min(to, at + hour) - Math.max(from, at)) / hour
  }
  return Math.round(sum)
}
let timer
const module = native('ExponentPedometer', {
  isAvailableAsync: async () => true, getPermissionsAsync: allow(), requestPermissionsAsync: allow(),
  getStepCountAsync: async (from, to) => ({ steps: steps(from, to) }),
  // Counts from when someone began to listen.
  startObserving() { let count = 0; timer = setInterval(() => module.emit('Exponent.pedometerUpdate', { steps: count += 2 + Math.round(Math.random() * 2) }), 2000) },
  stopObserving() { clearInterval(timer) },
})
export default module
