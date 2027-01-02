import { native } from './base'

let colour = null
export default native('ExpoSystemUI', {
  getBackgroundColorAsync: async () => colour,
  // What is behind the app. It comes as the number that React Native makes of a colour, or as text.
  async setBackgroundColorAsync(value) {
    colour = value
    document.documentElement.style.background = typeof value === 'number' ? `rgba(${[16, 8, 0].map(by => (value >> by) & 255)}, ${(value >>> 24) / 255})` : value ?? ''
  },
})
