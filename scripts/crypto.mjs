// Writes shims/Expo/native/crypto/noble/, what hashes, ciphers and curves are worked out with where a browser has no answer at once:
// node scripts/crypto.mjs <folders of @noble/hashes, @noble/ciphers and @noble/curves>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { rolldown } from 'rolldown'

const folders = process.argv.slice(2).map(folder => resolve(folder)), [hashes, ciphers, curves] = folders, to = new URL('../shims/Expo/native/crypto/noble/', import.meta.url)
const parts = {
  hashes: `export { md5, sha1, ripemd160 } from '${hashes}/esm/legacy.js'
export { sha224, sha256, sha384, sha512, sha512_224, sha512_256 } from '${hashes}/esm/sha2.js'
export { sha3_224, sha3_256, sha3_384, sha3_512, shake128, shake256 } from '${hashes}/esm/sha3.js'
export { cshake128, cshake256, k12, kmac128, kmac128xof, kmac256, kmac256xof, m14, turboshake128, turboshake256 } from '${hashes}/esm/sha3-addons.js'
export { blake2b, blake2s } from '${hashes}/esm/blake2.js'
export { blake3 } from '${hashes}/esm/blake3.js'
export { hmac } from '${hashes}/esm/hmac.js'
export { expand, extract } from '${hashes}/esm/hkdf.js'
export { pbkdf2, pbkdf2Async } from '${hashes}/esm/pbkdf2.js'
export { scrypt, scryptAsync } from '${hashes}/esm/scrypt.js'
export { argon2d, argon2i, argon2id } from '${hashes}/esm/argon2.js'`,
  ciphers: `export { ecb, unsafe } from '${ciphers}/esm/aes.js'
export { chacha20, chacha20poly1305, xchacha20poly1305 } from '${ciphers}/esm/chacha.js'
export { xsalsa20, xsalsa20poly1305 } from '${ciphers}/esm/salsa.js'
export { ghash } from '${ciphers}/esm/_polyval.js'
export { poly1305 } from '${ciphers}/esm/_poly1305.js'`,
  curves: `export { p256, p384, p521 } from '${curves}/esm/nist.js'
export { secp256k1 } from '${curves}/esm/secp256k1.js'
export { ed25519, x25519 } from '${curves}/esm/ed25519.js'
export { ed448, x448 } from '${curves}/esm/ed448.js'`,
}
mkdirSync(to, { recursive: true })
for (const [name, code] of Object.entries(parts)) {
  const bundle = await rolldown({
    input: 'start', platform: 'browser', external: './hashes', treeshake: { moduleSideEffects: false },
    plugins: [{
      name: 'start',
      resolveId(id, from) {
        if (id === 'start') return '\0start'
        // The curves need no copy of their own of the hashes.
        if (name === 'curves' && /^@noble\/hashes\/sha[23]/.test(id)) return { id: './hashes', external: true }
        const [, part, file] = /^@noble\/(hashes|ciphers|curves)\/(.+?)(?:\.js)?$/.exec(id) ?? []
        return part ? join({ hashes, ciphers, curves }[part], 'esm', `${file}.js`) : null
      },
      load: id => (id === '\0start' ? code : null),
    }],
  })
  const { output: [{ code: made }] } = await bundle.generate({ format: 'esm', minify: true, comments: false })
  const packages = name === 'curves' ? [curves, hashes] : [{ hashes, ciphers }[name]], versions = packages.map(folder => { const { name, version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')); return `${name} ${version}` })
  writeFileSync(new URL(`${name}.js`, to), `// ${versions.join(' and ')} (MIT, Paul Miller), made smaller. Made by scripts/crypto.mjs.\n${made}`)
}
