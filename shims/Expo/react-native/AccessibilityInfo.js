const motion = window.matchMedia('(prefers-reduced-motion: reduce)'), contrast = window.matchMedia('(prefers-contrast: more)'), never = async () => false
const medias = { reduceMotionChanged: motion, darkerSystemColorsChanged: contrast, highTextContrastChanged: contrast }
const find = one => (one?.nodeType ? one : one?.current)

let place
/** For a screen reader, which reads out what changes in here. */
function announceForAccessibility(text) {
  if (!place) {
    place = document.createElement('div')
    place.setAttribute('aria-live', 'assertive')
    place.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'
    document.body.append(place)
  }
  place.textContent = ''
  setTimeout(() => { place.textContent = text }, 50)
}
function setAccessibilityFocus(view) {
  const node = find(view)
  if (!node) return
  if (!node.matches('a, button, input, textarea, [tabindex]')) node.tabIndex = -1
  node.focus({ preventScroll: true })
}

export default {
  isReduceMotionEnabled: async () => motion.matches,
  isDarkerSystemColorsEnabled: async () => contrast.matches, isHighTextContrastEnabled: async () => contrast.matches,
  isScreenReaderEnabled: never, fetch: never, isBoldTextEnabled: never, isGrayscaleEnabled: never, isInvertColorsEnabled: never, isReduceTransparencyEnabled: never, prefersCrossFadeTransitions: never, isAccessibilityServiceEnabled: never,
  getRecommendedTimeoutMillis: async time => time,
  announceForAccessibility, announceForAccessibilityWithOptions: announceForAccessibility,
  setAccessibilityFocus, sendAccessibilityEvent: (view, type) => { if (type === 'focus') setAccessibilityFocus(view) },
  addEventListener(type, listener) {
    const media = medias[type], look = event => listener(event.matches)
    media?.addEventListener('change', look)
    return { remove: () => media?.removeEventListener('change', look) }
  },
}
