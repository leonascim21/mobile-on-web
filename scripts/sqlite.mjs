// Writes shims/Expo/native/sqlite/wasm.js, the SQLite that Expo's databases run on here:
// node scripts/sqlite.mjs <folder of @sqlite.org/sqlite-wasm>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const from = process.argv[2], { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'))
const wasm = readFileSync(join(from, 'dist/sqlite3.wasm')).toString('base64')
writeFileSync(new URL('../shims/Expo/native/sqlite/wasm.js', import.meta.url), `// SQLite (public domain) as WebAssembly, from @sqlite.org/sqlite-wasm ${version}. Made by scripts/sqlite.mjs.\nexport default '${wasm}'\n`)
