import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, sep } from 'node:path'
import { codeOf, languageOf, sameLanguage } from '../texts.ts'

/** What the app's code can ask for by its name on an iPhone: what Xcode puts in the app itself. */
export interface Bundle {
  /** Pictures of asset catalogs, and what each is in the dark if that is another one. */
  pictures: Record<string, [light: string, dark?: string]>
  colors: Record<string, [light: string, dark: string]>
  /** Loose files, by their path in the app. */
  files: Record<string, string>
  /** Pictures that no browser shows, by their names. */
  unseen: string[]
}

interface Variant { filename?: string, idiom?: string, scale?: string, appearances?: { appearance?: string, value?: string }[], color?: { 'color-space'?: string, components?: Record<string, string> } }

const read = (folder: string): { images?: Variant[], colors?: Variant[], properties?: Record<string, unknown> } => {
  try { return JSON.parse(readFileSync(join(folder, 'Contents.json'), 'utf8')) } catch { return {} }
}
const isDark = (one: Variant) => !!one.appearances?.some(({ appearance, value }) => appearance === 'luminosity' && value === 'dark')
/** Those for an iPhone, with the ones for its screen first. */
const forPhone = (all: Variant[] = []) => all.filter(one => [undefined, 'universal', 'iphone'].includes(one.idiom)).sort((a, b) => Number(b.idiom === 'iphone') - Number(a.idiom === 'iphone') || Number.parseFloat(b.scale ?? '9') - Number.parseFloat(a.scale ?? '9'))

/** A colour of a catalog as CSS has it. Its parts are shares of one, or numbers up to 255. */
function colorOf({ color }: Variant): string | undefined {
  const parts = color?.components
  if (!parts) return
  const part = (text = '0') => (/^0x/i.test(text) ? Number.parseInt(text, 16) : text.includes('.') ? Number(text) * 255 : Number(text))
  const [red, green, blue] = ('white' in parts ? [parts.white, parts.white, parts.white] : [parts.red, parts.green, parts.blue]).map(one => Math.round(Math.min(255, Math.max(0, part(one)))))
  return [red, green, blue].some(Number.isNaN) ? undefined : `rgba(${red}, ${green}, ${blue}, ${Number(parts.alpha ?? 1)})`
}

const names = (folder: string) => readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
/** What a browser shows as a picture. */
const isPicture = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif)$/i
/** What only Xcode or iOS itself reads, and what React Native's own build puts there. */
const isForSystem = /\.(?:plist|xcprivacy|entitlements|xcconfig|storyboardc?|xib|nib|strings|stringsdict|xcstrings|xcassets|lproj|jsbundle|map|modulemap|mobileprovision|p8|p12|pem|cer|icon|xcdatamodeld?|mlmodelc?|mlpackage|metallib|ttf|otf)$|^\.|^Podfile|^_xcode/i

/** `resources` are the files and folders that the app's target takes along, and `languages` those it is shown in, the first before the others. */
export function bundleOf(resources: string[], languages = ['Base', 'en']): Bundle {
  const found: Bundle = { pictures: {}, colors: {}, files: {}, unseen: [] }
  const catalog = (folder: string, before: string) => {
    for (const entry of names(folder)) {
      if (!entry.isDirectory()) continue
      const path = join(folder, entry.name), kind = extname(entry.name), name = before + basename(entry.name, kind)
      if (kind === '.imageset') {
        const images = forPhone(read(path).images).filter(one => one.filename && existsSync(join(path, one.filename)) && one.appearances?.every(({ value }) => value !== 'tinted') !== false)
        const shown = images.filter(one => isPicture.test(one.filename!)), light = shown.find(one => !isDark(one)) ?? shown[0], dark = shown.find(isDark)
        if (light) found.pictures[name] ??= dark && dark !== light ? [join(path, light.filename!), join(path, dark.filename!)] : [join(path, light.filename!)]
        else if (images.length) found.unseen.push(name)
      } else if (kind === '.colorset') {
        const colors = forPhone(read(path).colors), light = colors.find(one => !isDark(one)), dark = colors.find(isDark) ?? light, [one, other] = [light, dark].map(one => one && colorOf(one))
        if (one && other) found.colors[name] ??= [one, other]
      } else if (!kind || !/\.(?:appiconset|launchimage|dataset|symbolset|brandassets|stickersiconset)$/.test(kind)) catalog(path, read(path).properties?.['provides-namespace'] ? `${name}/` : before)
    }
  }
  const add = (path: string, place: string) => {
    if (isForSystem.test(basename(path))) return
    if (!statSync(path).isDirectory()) found.files[place] ??= path
    else for (const entry of names(path)) add(join(path, entry.name), `${place}/${entry.name}`)
  }
  // Of a file that there is in several languages the app has the one in its own.
  const rank = (path: string) => { const of = languageOf(`${path}/`), at = languages.findIndex(one => sameLanguage(codeOf(one), of)); return !of ? -1 : at < 0 ? languages.length : at }
  for (const path of resources.toSorted((a, b) => rank(a) - rank(b))) {
    if (!existsSync(path)) continue
    if (path.endsWith('.xcassets')) catalog(path, '')
    // A file of one language is in the app under its own name.
    else if (path.endsWith('.lproj')) { for (const { name } of names(path)) add(join(path, name), name) } else add(path, basename(path))
  }
  found.unseen.sort()
  return found
}

/** Puts them in the demo, and writes the module that knows where. */
export function placeBundle({ pictures, files }: Bundle, app: string) {
  const all = Object.values(pictures).flat() as string[]
  const copy = (from: string, place: string) => { mkdirSync(dirname(join(app, place)), { recursive: true }); cpSync(from, join(app, place), { dereference: true }) }
  for (const [index, from] of all.entries()) copy(from, placeOf(index, from))
  for (const [place, from] of Object.entries(files)) copy(from, `bundle/files/${place.split('/').join(sep)}`)
}
const placeOf = (index: number, from: string) => `bundle/pictures/${index + 1}${extname(from).toLowerCase()}`

/** The module with their addresses in the demo. */
export function bundleModule({ pictures, colors, files }: Bundle): string {
  let index = 0
  const placed = Object.fromEntries(Object.entries(pictures).map(([name, both]) => [name, both.map(from => `app/${placeOf(index++, from!)}`)]))
  return `export const pictures = ${JSON.stringify(placed)}\nexport const colors = ${JSON.stringify(colors)}\nexport const files = ${JSON.stringify(Object.fromEntries(Object.keys(files).map(place => [place, `app/bundle/files/${place.split('/').map(encodeURIComponent).join('/')}`])))}\n`
}
