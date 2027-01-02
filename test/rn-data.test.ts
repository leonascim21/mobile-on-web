import * as node from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { partsAsked } from '../src/expo/build.ts'

// As the build writes it.
vi.mock('../shims/Expo/bundle.js', () => ({ files: { 'www/a b.db': 'app/bundle/files/www/a%20b.db', 'notes.csv': 'app/bundle/files/notes.csv' } }))
const native = vi.hoisted(() => ({} as Record<string, any>))
vi.mock('../shims/Expo/react-native/NativeModules', () => ({ provide: (modules: object) => { Object.assign(native, modules) } }))

const storage = new Map<string, string>(), asked: string[] = []
let crypt: any, zip: any, cookies: any, defaults: any, disk: any
beforeAll(async () => {
  // What these files expect of a browser when they start.
  vi.stubGlobal('window', { localStorage: { getItem: (name: string) => storage.get(name) ?? null, setItem: (name: string, value: string) => storage.set(name, value), removeItem: (name: string) => storage.delete(name) }, demoDisk: { name: 'disk', files: [] }, fetch, FormData })
  for (const name of ['HTMLImageElement', 'HTMLMediaElement', 'HTMLSourceElement', 'HTMLIFrameElement', 'SVGImageElement', 'MutationObserver']) vi.stubGlobal(name, class { observe() {} })
  vi.stubGlobal('XMLHttpRequest', class { responseText = ''; open(_: string, uri: string) { asked.push(uri) } overrideMimeType() {} send() { this.responseText = asked.at(-1)!.endsWith('.csv') ? 'né' : 'S\uf7ff' } })
  vi.stubGlobal('location', { href: 'https://example.com/demo/app.html' })
  vi.stubGlobal('document', {})
  vi.stubGlobal('addEventListener', () => {})
  const from = (name: string) => import(/* @vite-ignore */ new URL(`../shims/Expo/native/${name}.js`, import.meta.url).href)
  const [bytes, hash, cipher, rsa, keys, sign, certificate] = await Promise.all(['bytes', 'hash', 'cipher', 'rsa', 'keys', 'sign', 'certificate'].map(name => from(`crypto/${name}`)))
  crypt = { ...bytes, ...hash, ...cipher, ...rsa, ...keys, ...sign, ...certificate }
  ;[zip, cookies, defaults, disk] = await Promise.all(['zip', 'cookies', 'defaults', 'disk'].map(name => from(`system/${name}`)))
  // No test waits for a disk that isn't there.
  vi.stubGlobal('indexedDB', { open: () => ({}) })
})
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex'), text = (value: string) => new Uint8Array(Buffer.from(value))
const message = text('The quick brown fox – né')

describe('cryptography for packages', () => {
  it('hashes as published', async () => {
    expect(hex(crypt.hash('sha256', text('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(hex(crypt.hash('md5', text('abc')))).toBe('900150983cd24fb0d6963f7d28e17f72')
    // RFC 4231 and RFC 6070.
    expect(hex(crypt.hmac('sha256', text('Jefe'), text('what do ya want for nothing?')))).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843')
    expect(hex(crypt.deriveNow('sha1', text('password'), text('salt'), 2, 20))).toBe('ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957')
    expect(hex(await crypt.derive('sha1', text('password'), text('salt'), 4096, 20))).toBe('4b007901b765489abead49d926f721d065a429c1')
  })
  it('hashes as OpenSSL does, by all its names', () => {
    for (const name of crypt.hashNames.filter((one: string) => !one.startsWith('shake'))) expect(hex(crypt.hash(name, message)), name).toBe(node.createHash(name).update(message).digest('hex'))
  })
  it('locks as OpenSSL does, and opens that again', () => {
    const key = Buffer.alloc(32, 7), iv = Buffer.alloc(16, 9)
    for (const name of ['aes-128-cbc', 'aes-192-ctr', 'aes-256-ecb', 'aes-256-ofb', 'aes-128-cfb8', 'aes-256-gcm', 'chacha20-poly1305']) {
      const { keyLength, ivLength = 0, mode } = crypt.infoOf(name), hasTag = mode === 'gcm' || name.includes('poly'), start = iv.subarray(0, ivLength)
      const theirs = node.createCipheriv(name as 'aes-256-gcm', key.subarray(0, keyLength), ivLength ? start : null as never, hasTag ? { authTagLength: 16 } : undefined), ours = crypt.cipher(name, true, new Uint8Array(key.subarray(0, keyLength)), new Uint8Array(start), 16)
      const locked = theirs.update(message, undefined, 'hex') + theirs.final('hex')
      expect(hex(crypt.through(ours, message)), name).toBe(locked)
      const back = crypt.cipher(name, false, new Uint8Array(key.subarray(0, keyLength)), new Uint8Array(start), 16)
      if (hasTag) { expect(hex(ours.tag), name).toBe(theirs.getAuthTag().toString('hex')); back.tag = ours.tag }
      expect(hex(crypt.through(back, new Uint8Array(Buffer.from(locked, 'hex')))), name).toBe(hex(message))
    }
  })
  it('doesn’t open what was changed', () => {
    const key = new Uint8Array(32), iv = new Uint8Array(12), one = crypt.cipher('aes-256-gcm', true, key, iv, 16), locked = crypt.through(one, message), back = crypt.cipher('aes-256-gcm', false, key, iv, 16)
    locked[0] ^= 1
    back.tag = one.tag
    expect(() => crypt.through(back, locked)).toThrow()
  })
  it('signs with RSA, and reads and writes its keys', () => {
    const { privateKey, publicKey } = node.generateKeyPairSync('rsa', { modulusLength: 1024 }), pem = privateKey.export({ type: 'pkcs1', format: 'pem' }), key = crypt.readKey(pem)
    expect(crypt.writeKey(key, 'pkcs1', true)).toBe(pem)
    expect(crypt.writeKey(key, 'spki', true)).toBe(publicKey.export({ type: 'spki', format: 'pem' }))
    const signature = crypt.sign(key, 'sha256', crypt.hash('sha256', message))
    expect(hex(signature)).toBe(node.sign('sha256', message, privateKey).toString('hex'))
    expect(crypt.verify(key, 'sha256', crypt.hash('sha256', text('other')), signature)).toBe(false)
    expect(node.privateDecrypt(privateKey, crypt.encrypt(key, message, 'oaep', { name: 'sha1' })).equals(message)).toBe(true)
    expect(hex(crypt.decrypt(key, new Uint8Array(node.publicEncrypt({ key: publicKey, padding: node.constants.RSA_PKCS1_PADDING }, message)), 'pkcs1'))).toBe(hex(message))
  })
  it('signs with curves', () => {
    const ec = crypt.generateEc('prime256v1'), ed = node.generateKeyPairSync('ed25519')
    expect(node.verify('sha256', message, crypt.writeKey(ec, 'spki', true), crypt.sign(ec, 'sha256', crypt.hash('sha256', message)))).toBe(true)
    expect(hex(crypt.signWhole(crypt.readKey(ed.privateKey.export({ type: 'pkcs8', format: 'pem' })), message))).toBe(node.sign(null, message, ed.privateKey).toString('hex'))
  })
  it('opens a key with its password only', () => {
    const { privateKey } = node.generateKeyPairSync('ec', { namedCurve: 'secp384r1' }), locked = privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: 'open' })
    expect(crypt.writeKey(crypt.readKey(locked, text('open')), 'pkcs8', true)).toBe(privateKey.export({ type: 'pkcs8', format: 'pem' }))
    expect(() => crypt.readKey(locked, text('shut'))).toThrow()
  })
})

describe('certificates', () => {
  // Made for this test, for a key that nobody has any more.
  const pem = `-----BEGIN CERTIFICATE-----
MIIB6TCCAY+gAwIBAgIUeQVL1VxcqavcNhCdgT6Q7NN8b2EwCgYIKoZIzj0EAwIw
MjELMAkGA1UEBhMCQ0gxDTALBgNVBAoMBFRlc3QxFDASBgNVBAMMC2V4YW1wbGUu
Y29tMCAXDTI3MDEwMjA1MTUzOFoYDzIxMjYxMjA5MDUxNTM4WjAyMQswCQYDVQQG
EwJDSDENMAsGA1UECgwEVGVzdDEUMBIGA1UEAwwLZXhhbXBsZS5jb20wWTATBgcq
hkjOPQIBBggqhkjOPQMBBwNCAAR1llxCTVtiAo9nVy7MfUXY7HDWN0U3jwwYMoGS
CKxDh3YF9kcY5yvbGCwS2HT2qRX4zLpBHLWcZ+0kRDrTozZMo4GAMH4wHQYDVR0O
BBYEFNQ/3kp82amb9/8TiKzxPd1PVjDRMB8GA1UdIwQYMBaAFNQ/3kp82amb9/8T
iKzxPd1PVjDRMA8GA1UdEwEB/wQFMAMBAf8wKwYDVR0RBCQwIoILZXhhbXBsZS5j
b22CDSouZXhhbXBsZS5vcmeHBAoAAAEwCgYIKoZIzj0EAwIDSAAwRQIgEj6+cVOa
48oRxMjJUlBr2WtqsG3uwAcfGULHHJTKQC8CIQCZldjQyssvbvRIIuJ3j0XEtm7Q
dlXC49itueSK5nptPQ==
-----END CERTIFICATE-----
`
  it('reads one as Node does', () => {
    const ours = crypt.certificate(text(pem)), theirs = new node.X509Certificate(pem)
    expect([ours.subject, ours.issuer, ours.subjectAltName, ours.validFrom, ours.validTo, ours.serial, ours.print('sha256'), ours.isAuthority]).toEqual([theirs.subject, theirs.issuer, theirs.subjectAltName, theirs.validFrom, theirs.validTo, theirs.serialNumber, theirs.fingerprint256, theirs.ca])
  })
  it('knows who it is for, and who signed it', () => {
    const one = crypt.certificate(text(pem))
    expect(['example.com', 'a.example.org', 'a.b.example.org', 'other.com'].map(one.hostFor)).toEqual(['example.com', '*.example.org', undefined, undefined])
    expect([one.isSignedBy(one.key), one.isSignedBy(crypt.generateEc('prime256v1'))]).toEqual([true, false])
  })
})

describe('zip archives', () => {
  const files = [{ path: 'a.txt', bytes: text('hello '.repeat(200)) }, { path: 'sub/ä.txt', bytes: text('small') }, { path: 'empty/' }]
  const unpacked = (bytes: Uint8Array, password?: string) => Promise.all(zip.entriesIn(bytes).map(async (one: any) => [one.path, one.isFolder ? undefined : Buffer.from(await zip.unpack(bytes, one, password)).toString()]))
  const all = files.map(({ path, bytes }) => [path, bytes && Buffer.from(bytes).toString()])
  it('are smaller and come out the same', async () => {
    const made = await zip.pack(files)
    expect(made.length).toBeLessThan(600)
    expect(await unpacked(made)).toEqual(all)
  })
  it('open with the right password only, in both ways', async () => {
    for (const isAes of [false, true]) {
      const made = await zip.pack(files, { password: 'pässword', isAes })
      expect(zip.entriesIn(made).map((one: any) => one.isLocked)).toEqual([true, true, false])
      expect(await unpacked(made, 'pässword')).toEqual(all)
      await expect(unpacked(made, 'wrong')).rejects.toThrow()
      await expect(unpacked(made)).rejects.toThrow('a password is needed')
    }
  })
  it('have a checksum', () => expect(zip.checksum(text('123456789'))).toBe(0xcbf43926))
  it('says when it isn’t one', () => expect(() => zip.entriesIn(text('something else entirely'))).toThrow('not a zip archive'))
})

describe('what packages keep', () => {
  it('reads and sorts cookies by their address', () => {
    for (const one of cookies.parseCookies('lang=de; Path=/; Domain=.example.com; Secure', 'https://shop.example.com/cart')) cookies.putCookie(one)
    expect(cookies.cookiesFor('https://www.example.com/').map((one: any) => [one.name, one.value])).toEqual([['lang', 'de']])
    expect(cookies.cookiesFor('https://example.org/')).toEqual([])
    cookies.dropCookies(() => true)
    expect(cookies.everyCookie()).toEqual([])
  })
  it('keeps the values of each group by themselves', () => {
    const own = defaults.defaults(), group = defaults.defaults('group.one'), changed: string[] = [], stop = own.watch((isOther: (name: string) => boolean) => changed.push(...['name', 'size'].filter(isOther)))
    own.set({ name: 'Ana', size: 1 }); own.set({ size: null }); stop(); group.set({ name: 'Bo' })
    expect([own.values, group.values, changed]).toEqual([{ name: 'Ana' }, { name: 'Bo' }, ['name', 'size', 'size']])
    expect([true, 1.5, 'a', undefined].map(defaults.textOf)).toEqual(['1', '1.5', 'a', null])
  })
  it('gives the files of a server in the app', () => {
    const folder = disk.pathOf(`${disk.documents}www`)
    disk.disk.makeFolder(folder)
    disk.disk.write(`${folder}/index.html`, text('<p>'))
    disk.serve(8080, folder)
    expect(disk.pathOf('http://localhost:8080/?a=1')).toBe(`${folder}/index.html`)
    expect([disk.isFile('http://localhost:8080/x'), disk.isFile('http://localhost:80801/x'), disk.isFile('https://example.com:8080/')]).toEqual([true, false, false])
    disk.serve(8080)
    expect(disk.isFile('http://localhost:8080/')).toBe(false)
  })
  it('has what Xcode puts in the app on the disk, and loads it once something reads it', () => {
    const folder = disk.pathOf(disk.bundle), path = `${folder}/www/a b.db`, address = 'https://example.com/demo/app/bundle/files/www/a%20b.db'
    expect([disk.disk.list(folder), disk.disk.isFolder(`${folder}/www`), disk.disk.isFile(path), disk.isFile(path)]).toEqual([[`${folder}/notes.csv`, `${folder}/www`], true, true, true])
    expect([disk.lend(`${disk.bundle}www/a%20b.db`), asked]).toEqual([address, []])
    disk.disk.copy(path, `${disk.pathOf(disk.documents)}/b.db`)
    expect([...disk.disk.read(path), ...disk.disk.read(`${disk.pathOf(disk.documents)}/b.db`)]).toEqual([83, 255, 83, 255])
    expect(asked).toEqual([address])
  })
  it('reads a file that says it is in Unicode, which a browser takes the mark of', () => {
    expect(Buffer.from(disk.disk.read(`${disk.pathOf(disk.bundle)}/notes.csv`)).toString('hex')).toBe('efbbbf6ec3a9')
  })
})

describe('packages that run as on a phone', () => {
  const app = mkdtempSync(join(tmpdir(), 'mobile-on-web-data-')), inside = join(app, '.mobile-on-web'), shims = fileURLToPath(new URL('../shims/Expo', import.meta.url)), before = process.listeners('exit')
  afterAll(() => rmSync(app, { recursive: true }))

  it('can start with a file inside of them', () => {
    const code = ["import { Database } from '@nozbe/watermelondb'\nimport SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite'", "const one = require('some-package/lib/one'), { version } = require('some-package/package.json')", "import type { Type } from 'some-package/types'\nimport './own/file'"]
    expect([...partsAsked(code)]).toEqual([['@nozbe/watermelondb', ['@nozbe/watermelondb/adapters/sqlite']], ['some-package', ['some-package/lib/one']]])
  })
  it('bring their licence, also with one file only', async () => {
    const put = (file: string, text: string) => { mkdirSync(join(app, file, '..'), { recursive: true }); writeFileSync(join(app, file), text) }
    for (const name of ['metro.cjs', 'native.cjs', 'nativewind.cjs']) cpSync(join(shims, name), join(inside, name))
    cpSync(join(shims, 'react-native'), join(inside, 'shims/react-native'), { recursive: true })
    put('.mobile-on-web/settings.json', JSON.stringify({ app, tree: app, native: ['one-file'], standIns: [['one-file', 'on-top/one-file.js'], ['one-file/lib/part', 'on-top/part.js']], parts: [['one-file/part/index', 'ours.js']], replaced: [], fine: [], modules: [], watched: [] }))
    put('.mobile-on-web/shims/modules/on-top/one-file.js', "module.exports = require('real:one-file')")
    put('.mobile-on-web/shims/modules/on-top/part.js', "module.exports = require('real:one-file/lib/part')")
    put('node_modules/expo/metro-config.js', 'exports.getDefaultConfig = () => ({ resolver: {} })')
    const { resolver } = await createRequire(join(app, 'index.js'))('./.mobile-on-web/metro.cjs')(), end = process.listeners('exit').find(one => !before.includes(one))!
    const ask = (from: string, name: string) => resolver.resolveRequest({ originModulePath: join(app, from), sourceExts: ['js'], resolveRequest: (_: unknown, name: string) => ({ type: 'sourceFile', filePath: join(app, 'node_modules', name, 'index.js') }) }, name, 'web').filePath
    expect(ask('index.js', 'one-file')).toBe(join(inside, 'shims/modules/on-top/one-file.js'))
    expect(ask('.mobile-on-web/shims/modules/on-top/one-file.js', 'real:one-file')).toBe(join(app, 'node_modules/one-file/index.js'))
    process.off('exit', end)
    end(0)
    const used = JSON.parse(readFileSync(join(inside, 'used.json'), 'utf8'))
    expect(used.packages).toEqual([join(app, 'node_modules/one-file')])
    expect(used.standIns).toEqual(['one-file'])
    // A file of it that is ours also is when the app starts with that one, and its own files get each other as they are.
    expect(ask('index.js', 'one-file/lib/part')).toBe(join(inside, 'shims/modules/on-top/part.js'))
    expect(ask('.mobile-on-web/shims/modules/on-top/part.js', 'real:one-file/lib/part')).toBe(join(inside, 'shims/modules/ours.js'))
    expect(ask('node_modules/one-file/index.js', 'one-file/lib/other')).toBe(join(app, 'node_modules/one-file/lib/other/index.js'))
    expect(ask('node_modules/one-file/index.js', 'one-file/lib/part')).toBe(join(inside, 'shims/modules/ours.js'))
  })
})

describe('databases of packages', () => {
  it('say so to everyone who waits when the tables can’t be made', async () => {
    await import(/* @vite-ignore */ new URL('../shims/Expo/modules/watermelondb.js', import.meta.url).href)
    const { WMDatabaseBridge: bridge } = native
    expect(await bridge.initialize(1, 'broken', 1)).toEqual({ code: 'schema_needed' })
    const waits = expect(bridge.count(1, 'select 1 as count', [])).rejects.toThrow('No driver')
    await expect(bridge.setUpWithSchema(1, 'broken', 'create tabel x', 1)).rejects.toThrow('syntax')
    await waits
    // Another try can use the same tag.
    await bridge.initialize(1, 'broken', 1)
    const count = bridge.count(1, 'select count(*) as count from x', [])
    await bridge.setUpWithSchema(1, 'broken', 'create table x (id)', 1)
    expect(await count).toBe(0)
  })
})
