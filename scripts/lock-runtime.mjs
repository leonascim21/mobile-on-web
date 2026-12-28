// Writes runtime.lock.json from a checkout of swiftui-web: node scripts/lock-runtime.mjs <checkout>
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const checkout = process.argv[2]
if (!checkout) throw new Error('Usage: node scripts/lock-runtime.mjs <swiftui-web checkout>')
const read = path => readFileSync(join(checkout, path), 'utf8')
const internal = /^SwiftUIWeb|^UIKitWeb|Fixture|Host$|^WebCoreData$/
const modules = {}
for (const [name, path] of [['SwiftUIWeb', ''], ['Shadows', 'Packages/Shadows'], ['UIKitWeb', 'Packages/UIKitWeb']]) {
  modules[name] = [...read(join(path, 'Package.swift')).matchAll(/\.library\(name: "(\w+)"/g)]
    .map(match => match[1]).filter(module => !internal.test(module)).sort()
}
const swift = read('.swift-version').trim()
const file = new URL('../runtime.lock.json', import.meta.url)
const old = JSON.parse(readFileSync(file, 'utf8'))
// The compiler downloads are checked by hand against swift.org's signatures, so they stay as they are.
if (old.swift !== swift) throw new Error(`swiftui-web moved to Swift ${swift}: update "toolchains" and "wasmSdk" in runtime.lock.json first`)
const lock = {
  swift,
  swiftuiWeb: {
    repository: 'https://github.com/iamcgn/swiftui-web',
    commit: execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  },
  wasmSdk: { url: old.wasmSdk.url, sha256: /WASM_SDK_CHECKSUM="(\w+)"/.exec(read('scripts/bootstrap.sh'))[1] },
  toolchains: old.toolchains,
  modules,
}
writeFileSync(file, JSON.stringify(lock, null, 2) + '\n')
