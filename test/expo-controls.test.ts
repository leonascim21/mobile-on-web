import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { directionOf } from '../src/expo/direction.ts'
import { embeddedFonts, fontRules } from '../src/expo/fonts.ts'
// @ts-expect-error Plain JavaScript of a demo.
import { kindOf, make, pageOf, parse } from '../shims/Expo/react-native/links.js'
// @ts-expect-error
import { speed, stretch } from '../shims/Expo/react-native/motion.js'

test('an address goes where it would on a phone', () => {
  const own = ['Gallery']
  expect(['https://a.b', 'itms-apps://apps.apple.com/app/id1', 'gallery://x', 'GALLERY:', 'tel:1', 'whatsapp://send', '/photos', 'javascript:alert(1)'].map(url => kindOf(url, own))).toEqual(['web', 'web', 'own', 'own', 'phone', undefined, undefined, undefined])
  expect(pageOf('itms-apps://apps.apple.com/app/id1')).toBe('https://apps.apple.com/app/id1')
})

test('addresses of an app are made and read as on a phone', () => {
  expect(make('gallery', 'photos/3', { queryParams: { big: true, none: undefined } })).toBe('gallery://photos/3?big=true')
  expect(make('gallery', '/photos')).toBe('gallery://photos')
  expect(make('gallery', 'photos', { isTripleSlashed: true })).toBe('gallery:///photos')
  expect(make('gallery', '/')).toBe('gallery:///')
  expect(parse('gallery://photos/3?big=1&name=a%20b#top')).toEqual({ scheme: 'gallery', hostname: 'photos', path: '3', queryParams: { big: '1', name: 'a b' } })
  expect(parse('gallery://')).toEqual({ scheme: 'gallery', hostname: null, path: null, queryParams: {} })
  expect(parse('https://me@example.com:8080/a/b')).toEqual({ scheme: 'https', hostname: 'example.com', path: 'a/b', queryParams: {} })
  expect(parse('photos/3')).toEqual({ scheme: null, hostname: null, path: 'photos/3', queryParams: {} })
})

test('a pull gives way less and less', () => {
  expect(stretch(0)).toBe(0)
  expect(stretch(-10)).toBe(0)
  expect(stretch(100, 800)).toBeCloseTo(51.5, 1)
  expect(stretch(100000, 800)).toBeLessThan(800)
})

test('the speed of a movement is that of its end', () => {
  expect(speed([{ at: 0, y: 0 }, { at: 500, y: 0 }, { at: 550, y: 50 }], 560)).toBe(1)
  expect(speed([{ at: 0, y: 0 }, { at: 50, y: 50 }], 400)).toBe(0)
  expect(speed([], 0)).toBe(0)
})

test('has the fonts that are in an app without any code for them', () => {
  const root = mkdtempSync(join(tmpdir(), 'fonts-')), font = (names: Record<number, string>, weight: number) => {
    const texts = Object.entries(names).map(([id, text]) => ({ id: Number(id), bytes: Buffer.from(text, 'utf16le').swap16() })), head = Buffer.alloc(44), name = Buffer.alloc(6 + texts.length * 12), about = Buffer.alloc(78)
    head.writeUInt32BE(0x00010000, 0); head.writeUInt16BE(2, 4)
    head.write('OS/2', 12, 'latin1'); head.writeUInt32BE(44, 20); head.write('name', 28, 'latin1'); head.writeUInt32BE(44 + 78, 36)
    about.writeUInt16BE(weight, 4)
    name.writeUInt16BE(texts.length, 2); name.writeUInt16BE(name.length, 4)
    let offset = 0
    for (const [index, { id, bytes }] of texts.entries()) { for (const [at, value] of [3, 1, 0x409, id, bytes.length, offset].entries()) name.writeUInt16BE(value, 6 + index * 12 + at * 2); offset += bytes.length }
    return Buffer.concat([head, about, name, ...texts.map(one => one.bytes)])
  }
  mkdirSync(join(root, 'assets/more'), { recursive: true }); mkdirSync(join(root, 'ios/App'), { recursive: true })
  writeFileSync(join(root, 'assets/a.ttf'), font({ 1: 'Sun', 6: 'Sun-Regular' }, 400))
  writeFileSync(join(root, 'assets/more/b.ttf'), font({ 1: 'Sun Bold', 16: 'Sun', 6: 'Sun-Bold' }, 700))
  writeFileSync(join(root, 'assets/more/notes.txt'), 'Not a font')
  writeFileSync(join(root, 'assets/c.otf'), font({ 1: 'Moon', 6: 'Moon' }, 400))
  writeFileSync(join(root, 'ios/App/Info.plist'), '<plist><dict><key>UIAppFonts</key>\n<array><string>c.otf</string><string>Gone.ttf</string></array></dict></plist>')
  const { own, icons } = embeddedFonts(root, [], {}, {}, ['expo-router', ['expo-font', { fonts: ['./assets/a.ttf'], ios: { fonts: ['assets/more'] } }]])
  expect(own.map(({ family, name, weight }) => [family, name, weight[0]])).toEqual([['Sun', 'Sun-Regular', 400], ['Sun', 'Sun-Bold', 700], ['Moon', 'Moon', 400]])
  expect(icons).toEqual([])
  const rules = fontRules(own, one => `${one.name}.ttf`).split('\n')
  expect(rules).toContain('@font-face { font-family: "Sun"; src: url("Sun-Bold.ttf"); font-weight: 700 }')
  // The name of one font, and its family for who asks for more weight.
  expect(rules).toContain('@font-face { font-family: "Sun-Regular"; src: url("Sun-Bold.ttf"); font-weight: 700 }')
  expect(rules).toContain('@font-face { font-family: "Sun-Bold"; src: url("Sun-Bold.ttf"); font-weight: 1 1000 }')
  rmSync(root, { recursive: true })
})

test('only an app that says so can start on the right', () => {
  const root = mkdtempSync(join(tmpdir(), 'direction-')), project = { root, whole: root, manifest: {}, isInstalled: true }
  writeFileSync(join(root, 'App.js'), 'export default I18nManager.isRTL')
  expect(directionOf(project, {}, [])).toEqual({ canTurn: false, isForced: false, languages: [] })
  expect(directionOf(project, { ios: { infoPlist: { CFBundleLocalizations: ['en', 'ar-EG'] } } }, [])).toEqual({ canTurn: true, isForced: false, languages: ['ar'] })
  expect(directionOf(project, {}, ['expo-font', ['expo-localization', { supportedLocales: { ios: ['he', 'en'] } }]]).languages).toEqual(['he'])
  expect(directionOf(project, {}, [['expo-localization', { forcesRTL: true }]]).isForced).toBe(true)
  expect(directionOf(project, { extra: { supportsRTL: true } }, []).languages).toContain('fa')
  writeFileSync(join(root, 'App.js'), 'I18nManager.forceRTL(true)')
  expect(directionOf(project, {}, []).canTurn).toBe(true)
  rmSync(root, { recursive: true })
})
