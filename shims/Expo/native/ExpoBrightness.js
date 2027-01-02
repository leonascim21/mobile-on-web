import { allow, native } from './base'

let level = 0.5, shade
/** A screen can't be made brighter from here. Darker than before is something black over it. */
function set(value) {
  level = value
  if (!shade) document.body.append(shade = Object.assign(document.createElement('div'), { style: 'position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; background: #000' }))
  shade.style.opacity = Math.max(0, 0.5 - value) * 1.6
  module.emit('Expo.brightnessDidChange', { brightness: value })
}
const module = native('ExpoBrightness', { getBrightnessAsync: async () => level, setBrightnessAsync: async value => set(value), getPermissionsAsync: allow(), requestPermissionsAsync: allow() })
export default module
