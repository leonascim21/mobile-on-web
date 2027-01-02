import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import type { AppConfig } from './build.ts'
import { isSkipped, type Manifest } from './project.ts'

export interface Font { file: string, family: string, /** PostScript's, which each font of a family has its own of. */ name: string, /** From and to, for one that has all of them. */ weight: [number, number], isItalic: boolean }

/** What an iPhone calls a font. Nothing if this isn't a font as iOS takes them. */
function readFont(file: string): Font | undefined {
  const data = readFileSync(file)
  try {
    if (![0x00010000, 0x4f54544f, 0x74727565].includes(data.readUInt32BE(0))) return
    const tables = new Map(Array.from({ length: data.readUInt16BE(4) }, (_, index) => 12 + index * 16).map(at => [data.toString('latin1', at, at + 4), data.readUInt32BE(at + 8)]))
    const from = tables.get('name')!, texts = from + data.readUInt16BE(from + 4), names = new Map<number, string>()
    for (let index = 0; index < data.readUInt16BE(from + 2); index++) {
      const at = from + 6 + index * 12, [platform, , language, id, length, offset] = [0, 2, 4, 6, 8, 10].map(more => data.readUInt16BE(at + more)) as [number, number, number, number, number, number]
      const bytes = data.subarray(texts + offset, texts + offset + length)
      if (platform === 3 ? language !== 0x409 && names.has(id) : names.has(id)) continue
      names.set(id, platform === 1 ? bytes.toString('latin1') : Buffer.from(bytes).swap16().toString('utf16le'))
    }
    const family = names.get(16) ?? names.get(1), name = names.get(6), about = tables.get('OS/2')
    if (!family || !name) return
    const single = about === undefined ? 400 : data.readUInt16BE(about + 4), axes = tables.get('fvar')
    const weight = axes === undefined ? undefined : Array.from({ length: data.readUInt16BE(axes + 8) }, (_, index) => axes + data.readUInt16BE(axes + 4) + index * data.readUInt16BE(axes + 10)).find(at => data.toString('latin1', at, at + 4) === 'wght')
    return { file, family, name, isItalic: about !== undefined && (data.readUInt16BE(about + 62) & 1) === 1, weight: weight === undefined ? [single, single] : [data.readInt32BE(weight + 4) / 65536, data.readInt32BE(weight + 12) / 65536] }
  } catch { /* Cut off, or not a font after all. */ }
}

const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter(one => typeof one === 'string') : [])
const isFont = (file: string) => /\.(?:ttf|otf)$/i.test(file)
const within = (folder: string) => (existsSync(folder) ? readdirSync(folder).map(name => join(folder, name)) : [])

/** The fonts that are part of the app on an iPhone, without any code that loads them: `own` are the app's, `icons` those of packages. `more` are files or folders that other settings name. */
export function embeddedFonts(root: string, modules: string[], manifest: Manifest, exp: AppConfig, plugins: unknown[], more: string[] = []): { own: Font[], icons: Font[] } {
  const find = (place: string) => {
    if (existsSync(resolve(root, place))) return resolve(root, place)
    try { return createRequire(join(root, 'package.json')).resolve(place) } catch { return modules.map(folder => join(folder, place.replace(/^(?:\.\/)?node_modules\//, ''))).find(existsSync) }
  }
  const [, given] = plugins.find(one => Array.isArray(one) && one[0] === 'expo-font') as [string, { fonts?: unknown, ios?: { fonts?: unknown } } | undefined] ?? []
  const own = [...list(given?.fonts), ...list(given?.ios?.fonts), ...more].map(find).filter(file => file !== undefined).flatMap(file => (statSync(file).isDirectory() ? within(file) : [file]))

  // An app with a native project of its own names them there, and has them anywhere.
  const named = new Set([...list((exp.ios?.infoPlist as Record<string, unknown> | undefined)?.UIAppFonts), ...within(join(root, 'ios')).map(folder => join(folder, 'Info.plist')).filter(existsSync)
    .flatMap(file => [.../<key>UIAppFonts<\/key>\s*<array>([^]*?)<\/array>/.exec(readFileSync(file, 'utf8'))?.[1]?.matchAll(/<string>([^<]+)<\/string>/g) ?? []].map(([, name]) => name!))].map(name => basename(name)))
  const look = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) { if (!isSkipped(path, { root, whole: root }) || path === join(root, 'ios')) look(path) } else if (named.has(entry.name)) { named.delete(entry.name); own.push(path) }
    }
  }
  if (named.size) look(root)

  // Expo takes its own icons for the older package.
  const icons = Object.keys({ ...manifest.dependencies }).filter(name => name.startsWith('@react-native-vector-icons/') || (name === 'react-native-vector-icons' && !modules.some(folder => existsSync(join(folder, '@expo/vector-icons'))))).flatMap(name => ['Fonts', 'fonts'].flatMap(folder => modules.flatMap(place => within(join(place, name, folder)))))
  const read = (files: string[]) => [...new Set(files)].filter(isFont).map(readFont).filter(font => font !== undefined)
  return { own: read(own), icons: read(icons) }
}

/** The rules for these. An app names a font or a family, and iOS then goes by the weight within that family. */
export function fontRules(fonts: Font[], addressOf: (font: Font) => string): string {
  const rule = (name: string, font: Font, weight = [...new Set(font.weight)].join(' '), isItalic = font.isItalic) => `@font-face { font-family: ${JSON.stringify(name).replaceAll('<', '\\3c ')}; src: url("${addressOf(font)}"); font-weight: ${weight}${isItalic ? '; font-style: italic' : ''} }`
  const families = new Set(fonts.map(font => font.family))
  return [...new Set([
    ...fonts.map(font => rule(font.family, font)),
    ...fonts.filter(font => !families.has(font.name)).flatMap(font => (font.weight[0] <= 400 && font.weight[1] >= 400 && !font.isItalic ? fonts.filter(one => one.family === font.family).map(one => rule(font.name, one)) : [rule(font.name, font, '1 1000', false)])),
  ])].join('\n')
}
