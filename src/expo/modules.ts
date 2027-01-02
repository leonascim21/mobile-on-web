import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { shims } from '../runtime.ts'

/** Where the JavaScript is that goes into a demo of an Expo app. */
export const ours = join(shims, 'Expo')

export interface StandIn {
  /** The modules it is for, as code asks for them. */
  names: string[]
  /** Its file in `shims/Expo/modules`. */
  file?: string
  /** It is the package itself, as on a phone, and only its native modules are ours: what its file provides, or those in `shims/Expo/native`. */
  native?: true
  /** Files in the package itself, by their path in its code without the ending, and ours for each. */
  parts?: Record<string, string>
  /** The version of the package that has something for a browser itself. */
  before?: number | string
  /** Whether it does what the original does. If not, it only pretends, and the report says what that means. */
  works?: true
  note?: string
}

/** What stands in for packages that have nothing for a browser, or something that isn't like an iPhone. */
export const standIns: StandIn[] = existsSync(join(ours, 'modules/list.json')) ? JSON.parse(readFileSync(join(ours, 'modules/list.json'), 'utf8')) : []

/** Packages with native code that do without it in a browser, though nothing in them says so. */
export const fine = ['react-native', 'expo', 'expo-modules-core', '@react-native-vector-icons/']

/** Packages, or parts of them, that see an iPhone as those do that are `native` in the list. All others see a browser. */
export const asOnPhone = [
  // So that it leaves the sending to its native half, which our stand-in takes the place of.
  '^@sentry/react-native/',
]

/** Packages that follow the page's address. Each of them gets one of its own instead. */
export const addressed = ['^expo-router/', '^@react-navigation/', '^expo-linking/', '^react-native-web/dist/(?:cjs/)?exports/Linking/']
