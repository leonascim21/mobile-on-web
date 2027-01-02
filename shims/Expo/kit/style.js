// The colours, materials and motion of iOS, as CSS. Everything drawn here is inside of a `mw` element, which has them.
import { useColorScheme } from 'react-native'
import { glass } from '../made-for'

const added = new Set()
/** Adds a part's styles to the page, once. */
export function css(text) {
  if (added.has(text)) return
  added.add(text)
  document.head.append(Object.assign(document.createElement('style'), { textContent: text }))
}

export const font = '-apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif'
/** Names of colours with their light and dark values. iOS 26 has brighter ones than those before. */
const own = glass ? {
  red: ['#ff383c', '#ff4245'], orange: ['#ff8d28', '#ff9230'], yellow: ['#ffcc00', '#ffd600'], green: ['#34c759', '#30d158'], mint: ['#00c8b3', '#00dac3'], teal: ['#00c3d0', '#00d2e0'],
  cyan: ['#00c0e8', '#3cd3fe'], blue: ['#0088ff', '#0091ff'], indigo: ['#6155f5', '#6d7cff'], purple: ['#cb30e0', '#db34f2'], pink: ['#ff2d55', '#ff375f'], brown: ['#ac7f5e', '#b78a66'],
} : {
  red: ['#ff3b30', '#ff453a'], orange: ['#ff9500', '#ff9f0a'], yellow: ['#ffcc00', '#ffd60a'], green: ['#34c759', '#30d158'], mint: ['#00c7be', '#63e6e2'], teal: ['#30b0c7', '#40c8e0'],
  cyan: ['#32ade6', '#64d2ff'], blue: ['#007aff', '#0a84ff'], indigo: ['#5856d6', '#5e5ce6'], purple: ['#af52de', '#bf5af2'], pink: ['#ff2d55', '#ff375f'], brown: ['#a2845e', '#ac8e68'],
}
export const colors = {
  ...own,
  gray: ['#8e8e93', '#8e8e93'], gray2: ['#aeaeb2', '#636366'], gray3: ['#c7c7cc', '#48484a'], gray4: ['#d1d1d6', '#3a3a3c'], gray5: ['#e5e5ea', '#2c2c2e'], gray6: ['#f2f2f7', '#1c1c1e'],
  label: ['#000', '#fff'], label2: ['rgba(60,60,67,.6)', 'rgba(235,235,245,.6)'], label3: ['rgba(60,60,67,.3)', 'rgba(235,235,245,.3)'], label4: ['rgba(60,60,67,.18)', 'rgba(235,235,245,.16)'],
  separator: ['rgba(60,60,67,.29)', 'rgba(84,84,88,.6)'], opaqueSeparator: ['#c6c6c8', '#38383a'],
  fill: ['rgba(120,120,128,.2)', 'rgba(120,120,128,.36)'], fill2: ['rgba(120,120,128,.16)', 'rgba(120,120,128,.32)'], fill3: ['rgba(118,118,128,.12)', 'rgba(118,118,128,.24)'], fill4: ['rgba(116,116,128,.08)', 'rgba(118,118,128,.18)'],
  background: ['#fff', '#000'], background2: ['#f2f2f7', '#1c1c1e'], background3: ['#fff', '#2c2c2e'],
  grouped: ['#f2f2f7', '#000'], grouped2: ['#fff', '#1c1c1e'], grouped3: ['#f2f2f7', '#2c2c2e'],
  // What is over everything else: sheets and menus.
  raised: ['#fff', '#1c1c1e'], raisedGrouped: ['#f2f2f7', '#1c1c1e'], raisedGrouped2: ['#fff', '#2c2c2e'],
}
const variables = index => Object.entries(colors).map(([name, values]) => `--${name}:${values[index]}`).join(';')

// Blurs what is behind, and a thin light edge for glass.
const material = (light, dark, blur = 30) => `.mw-${light[0]}{-webkit-backdrop-filter:blur(${blur}px) saturate(180%);backdrop-filter:blur(${blur}px) saturate(180%);background-color:${light[1]}}.dark.mw-${light[0]},.dark .mw-${light[0]}{background-color:${dark}}`
css(`
.mw{${variables(0)};--tint:var(--blue);--press:.2;color-scheme:light;font-family:${font};-webkit-font-smoothing:antialiased;color:var(--label);-webkit-user-select:none;user-select:none;cursor:default;box-sizing:border-box;text-align:start}
.mw.dark{${variables(1)};color-scheme:dark}
.mw *,.mw *::before,.mw *::after{box-sizing:border-box}
.mw button,.mw input,.mw textarea{font:inherit;color:inherit;letter-spacing:inherit;text-align:inherit;background:none;border:0;padding:0;margin:0;outline:none;-webkit-appearance:none;appearance:none}
.mw button{cursor:default;-webkit-user-select:none;user-select:none}
${material(['ultraThin', 'rgba(255,255,255,.42)'], 'rgba(37,37,37,.48)')}
${material(['thin', 'rgba(250,250,250,.58)'], 'rgba(37,37,37,.62)')}
${material(['regular', 'rgba(250,250,250,.74)'], 'rgba(37,37,37,.76)')}
${material(['thick', 'rgba(250,250,250,.88)'], 'rgba(37,37,37,.88)')}
${material(['ultraThick', 'rgba(250,250,250,.95)'], 'rgba(37,37,37,.95)')}
${material(['bar', 'rgba(249,249,249,.82)'], 'rgba(29,29,29,.82)', 20)}
.mw-glass{position:relative;-webkit-backdrop-filter:blur(14px) saturate(180%);backdrop-filter:blur(14px) saturate(180%);background-color:rgba(255,255,255,.56);box-shadow:0 8px 32px rgba(0,0,0,.1),0 1px 3px rgba(0,0,0,.05)}
.mw-glass::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.7),inset 1px 1px 1px -.5px rgba(255,255,255,.95),inset -1px -1px 1px -.5px rgba(255,255,255,.75)}
.dark.mw-glass,.dark .mw-glass{background-color:rgba(44,44,48,.55);box-shadow:0 8px 32px rgba(0,0,0,.28)}
.dark.mw-glass::after,.dark .mw-glass::after{box-shadow:inset 0 0 0 .5px rgba(255,255,255,.16),inset 1px 1px 1px -.5px rgba(255,255,255,.42),inset -1px -1px 1px -.5px rgba(255,255,255,.26)}
.mw-glass.clear{-webkit-backdrop-filter:blur(5px) saturate(140%);backdrop-filter:blur(5px) saturate(140%);background-color:rgba(255,255,255,.12)}
.dark.mw-glass.clear,.dark .mw-glass.clear{background-color:rgba(0,0,0,.12)}
`)

/** The class of an element that has these colours, for the look it is in. */
export const look = scheme => (scheme === 'dark' ? 'mw dark' : 'mw')
export const useLook = () => look(useColorScheme())

const names = {
  primary: 'label', secondary: 'label2', tertiary: 'label3', quaternary: 'label4', quinary: 'label4', accentColor: 'tint', clear: 'transparent', white: '#fff', black: '#000',
  label: 'label', secondaryLabel: 'label2', tertiaryLabel: 'label3', quaternaryLabel: 'label4', placeholderText: 'label3', separator: 'separator', opaqueSeparator: 'opaqueSeparator', link: 'blue', tintColor: 'tint',
  systemFill: 'fill', secondarySystemFill: 'fill2', tertiarySystemFill: 'fill3', quaternarySystemFill: 'fill4',
  systemBackground: 'background', secondarySystemBackground: 'background2', tertiarySystemBackground: 'background3',
  systemGroupedBackground: 'grouped', secondarySystemGroupedBackground: 'grouped2', tertiarySystemGroupedBackground: 'grouped3',
}
/** A colour by its name in SwiftUI or UIKit. */
export function named(name) {
  const known = names[name] ?? (name in own || name === 'gray' ? name : /^system[A-Z]/.test(name) ? name[6].toLowerCase() + name.slice(7) : undefined)
  return known === undefined ? undefined : known in colors || known === 'tint' ? `var(--${known})` : known in names || /^#|^transparent$/.test(known) ? known : undefined
}
/** A colour as React Native passes it on, as CSS. */
export function cssColor(value, isSwift = false) {
  if (value == null) return undefined
  if (typeof value === 'number') return `rgba(${value >>> 16 & 255},${value >>> 8 & 255},${value & 255},${Math.round((value >>> 24) / 2.55) / 100})`
  if (typeof value === 'object') {
    if (value.dynamic) return `light-dark(${cssColor(value.dynamic.light)},${cssColor(value.dynamic.dark)})`
    const list = [value.semantic ?? value.resource_paths ?? []].flat()
    return list.map(named).find(Boolean)
  }
  if (isSwift || /^(?:system|secondary|tertiary|quaternary|label$)/.test(value)) return named(value) ?? value
  return value
}

/** How iOS moves what slides in, and springs. */
export const ease = 'cubic-bezier(.32,.72,0,1)'
export const spring = 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)'
/** Above everything of the app, also its modals. */
export const layer = () => document.querySelector('#app') ?? document.body
/** The room the phone's own bars take. */
export const inset = side => `var(--safe-${side},env(safe-area-inset-${side},0px))`
export const range = (value, low, high) => Math.min(Math.max(value, low), high)
