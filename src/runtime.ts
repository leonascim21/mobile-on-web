import { readFileSync } from 'node:fs'

export interface RuntimeLock {
  swift: string
  wasmSdkChecksum: string
  swiftuiWeb: { repository: string, commit: string }
  /** The modules each package of the browser runtime offers. */
  modules: Record<string, string[]>
}

export const runtime: RuntimeLock = JSON.parse(readFileSync(new URL('../runtime.lock.json', import.meta.url), 'utf8'))

/** Modules that come with the Swift compiler. */
const standard = ['Swift', 'Observation', 'Synchronization', 'RegexBuilder', '_Concurrency', '_StringProcessing']
export const available = new Set([...standard, ...Object.values(runtime.modules).flat()])
