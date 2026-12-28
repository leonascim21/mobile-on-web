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
const lock = {
  swift: read('.swift-version').trim(),
  wasmSdkChecksum: /WASM_SDK_CHECKSUM="(\w+)"/.exec(read('scripts/bootstrap.sh'))[1],
  swiftuiWeb: {
    repository: 'https://github.com/iamcgn/swiftui-web',
    commit: execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  },
  modules,
}
writeFileSync(new URL('../runtime.lock.json', import.meta.url), JSON.stringify(lock, null, 2) + '\n')
