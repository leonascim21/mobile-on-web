import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface Download { url: string, sha256: string }

export interface RuntimeLock {
  swift: string
  wasmSdk: Download
  toolchains: Record<string, Download>
  swiftuiWeb: { repository: string, commit: string }
  /** The modules each package of the browser runtime offers. */
  modules: Record<string, string[]>
}

export const runtime: RuntimeLock = JSON.parse(readFileSync(new URL('../runtime.lock.json', import.meta.url), 'utf8'))

/** Modules that come with the Swift compiler. */
const standard = ['Swift', 'Observation', 'Synchronization', 'RegexBuilder', '_Concurrency', '_StringProcessing']
/** Our own Swift files: stand-ins for frameworks a browser can't have. */
export const shims = fileURLToPath(new URL('../shims', import.meta.url))
export const simulated = new Set(readdirSync(join(shims, 'Sources')).filter(name => name !== 'WebLibc'))
export const available = new Set([...standard, ...Object.values(runtime.modules).flat(), ...simulated])

/** What we add to swiftui-web. */
export const patch = new URL('../patches/swiftui-web.patch', import.meta.url)
