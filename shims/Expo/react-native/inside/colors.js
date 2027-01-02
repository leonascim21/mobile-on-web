// Apple's colours by their names, light and then dark. The phone's look decides, which is the page's `color-scheme`.

const gray = (light, dark = light) => [`60, 60, 67, ${light}`, `235, 235, 245, ${dark}`]
const fill = (light, dark) => [`120, 120, 128, ${light}`, `120, 120, 128, ${dark}`]
/** Apple made some of them a little stronger for iOS 26. Those come third and fourth. */
const named = {
  systemRed: ['#ff3b30', '#ff453a', '#ff383c', '#ff4245'], systemOrange: ['#ff9500', '#ff9f0a', '#ff8d28', '#ff9230'], systemYellow: ['#ffcc00', '#ffd60a', '#ffcc00', '#ffd600'],
  systemGreen: ['#34c759', '#30d158'], systemMint: ['#00c7be', '#63e6e2', '#00c8b3', '#00dac3'], systemTeal: ['#30b0c7', '#40c8e0', '#00c3d0', '#00d2e0'], systemCyan: ['#32ade6', '#64d2ff', '#00c0e8', '#3cd3fe'],
  systemBlue: ['#007aff', '#0a84ff', '#0088ff', '#0091ff'], systemIndigo: ['#5856d6', '#5e5ce6', '#6155f5', '#6d7cff'], systemPurple: ['#af52de', '#bf5af2', '#cb30e0', '#db34f2'], systemPink: ['#ff2d55', '#ff375f'],
  systemBrown: ['#a2845e', '#ac8e68', '#ac7f5e', '#b78a66'],
  systemGray: ['#8e8e93', '#8e8e93'], systemGray2: ['#aeaeb2', '#636366'], systemGray3: ['#c7c7cc', '#48484a'], systemGray4: ['#d1d1d6', '#3a3a3c'], systemGray5: ['#e5e5ea', '#2c2c2e'], systemGray6: ['#f2f2f7', '#1c1c1e'],
  label: ['#000000', '#ffffff'], secondaryLabel: gray(0.6), tertiaryLabel: gray(0.3), quaternaryLabel: gray(0.18, 0.16), placeholderText: gray(0.3),
  systemFill: fill(0.2, 0.36), secondarySystemFill: fill(0.16, 0.32), tertiarySystemFill: ['118, 118, 128, 0.12', '118, 118, 128, 0.24'], quaternarySystemFill: ['116, 116, 128, 0.08', '118, 118, 128, 0.18'],
  systemBackground: ['#ffffff', '#000000'], secondarySystemBackground: ['#f2f2f7', '#1c1c1e'], tertiarySystemBackground: ['#ffffff', '#2c2c2e'],
  systemGroupedBackground: ['#f2f2f7', '#000000'], secondarySystemGroupedBackground: ['#ffffff', '#1c1c1e'], tertiarySystemGroupedBackground: ['#f2f2f7', '#2c2c2e'],
  separator: ['60, 60, 67, 0.29', '84, 84, 88, 0.6'], opaqueSeparator: ['#c6c6c8', '#38383a'], link: ['#007aff', '#0984ff', '#0088ff', '#0091ff'], tint: ['#007aff', '#0a84ff', '#0088ff', '#0091ff'],
  darkText: ['#000000', '#000000'], lightText: ['255, 255, 255, 0.6', '255, 255, 255, 0.6'], clear: ['transparent', 'transparent'],
  black: ['#000000', '#000000'], white: ['#ffffff', '#ffffff'], gray: ['#808080', '#808080'], darkGray: ['#555555', '#555555'], lightGray: ['#aaaaaa', '#aaaaaa'],
  red: ['#ff0000', '#ff0000'], green: ['#00ff00', '#00ff00'], blue: ['#0000ff', '#0000ff'], cyan: ['#00ffff', '#00ffff'], yellow: ['#ffff00', '#ffff00'], magenta: ['#ff00ff', '#ff00ff'], orange: ['#ff8000', '#ff8000'], purple: ['#800080', '#800080'], brown: ['#996633', '#996633'],
}
const css = color => (/^\d/.test(color) ? `rgba(${color})` : color)

/** The light and the dark colour of one of Apple's names, with or without "Color" after it. */
export function systemColor(name, isNew) {
  const pair = named[name] ?? named[name.replace(/Color$/, '')]
  if (!pair) return
  return (isNew && pair.length > 2 ? pair.slice(2) : pair.slice(0, 2)).map(css)
}

/** One colour for both looks that the browser itself keeps right. */
export const both = (light, dark) => (light === dark ? light : `light-dark(${light}, ${dark})`)

/** The two in a colour that `both` made. Any other colour is the same twice. */
export function partsOf(color) {
  if (typeof color !== 'string' || !color.startsWith('light-dark(')) return [color, color]
  let depth = 0
  for (let at = 11; at < color.length; at++) {
    if (color[at] === '(') depth++
    else if (color[at] === ')') depth--
    else if (color[at] === ',' && !depth) return [color.slice(11, at), color.slice(at + 1, -1).trim()]
  }
  return [color, color]
}
