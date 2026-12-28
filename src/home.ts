import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { patch, runtime } from './runtime.ts'

const patched = createHash('sha256').update(readFileSync(patch)).digest('hex').slice(0, 8)

/** Where setup puts the compiler and the browser frameworks. Each lives in a folder named after its version. */
export function home() {
  const root = resolve(process.env.MOBILE_ON_WEB_HOME ?? join(homedir(), '.mobile-on-web'))
  const { swift, swiftuiWeb } = runtime
  return {
    root,
    toolchain: join(root, 'toolchains', swift),
    swift: join(root, 'toolchains', swift, 'usr/bin/swift'),
    sdks: join(root, 'sdks'),
    sdkName: `swift-${swift}-RELEASE_wasm`,
    sdk: join(root, 'sdks', `swift-${swift}-RELEASE_wasm.artifactbundle`),
    frameworks: join(root, 'swiftui-web', `${swiftuiWeb.commit.slice(0, 12)}-${patched}`),
    builds: process.env.MOBILE_ON_WEB_TEST_BUILDS ?? join(root, 'builds'),
  }
}
