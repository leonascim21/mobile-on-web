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
/** Our own Swift files, for what neither the compiler nor swiftui-web has. */
export const shims = fileURLToPath(new URL('../shims', import.meta.url))
export const ours = new Set(readdirSync(join(shims, 'Sources')).filter(name => name !== 'WebLibc'))
export const available = new Set([...standard, ...Object.values(runtime.modules).flat(), ...ours])

/**
 * Those of ours that really do in a browser what the original does: frameworks first, then libraries that are in Objective-C
 * themselves. Everything else of ours only pretends, such as a Bluetooth where no device is ever near, and a report says so.
 */
export const working = new Set([
  'CoreLocationUI', 'DeveloperToolsSupport', 'GameplayKit', 'GeoToolbox', 'QuickLookThumbnailing', 'Spatial', 'SwiftUICore',
  'ActionSheetPicker_3_0', 'BEMCheckBox', 'CocoaLumberjack', 'DZNEmptyDataSet', 'HMSegmentedControl', 'JGProgressHUD', 'MBProgressHUD', 'MJRefresh',
  'Reachability', 'SVProgressHUD', 'Toast', 'UITextView_Placeholder',
])
export const simulated = new Set([...ours].filter(name => !working.has(name)))

/** What we add to swiftui-web. */
export const patch = new URL('../patches/swiftui-web.patch', import.meta.url)
