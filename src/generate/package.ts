import { runtime } from '../runtime.ts'
import type { CParts } from './c.ts'

export interface Module {
  name: string
  isApp?: boolean
  /** Modules it uses, its own package's and Apple's alike. */
  imports: string[]
  /** Swift settings, written as in Package.swift. */
  settings: string[]
  /** Resource rules, written as in Package.swift. */
  resources: string[]
  /** What of its files the compiler has nothing to do with. */
  exclude?: string[]
  defaultLocalization?: string
  /** Swift if it says nothing. A macro is a program the compiler runs. */
  kind?: 'swift' | 'c' | 'macro'
  /** Modules its package says it is made with, apart from what it imports. One of swift-syntax is `swift-syntax/<product>`. */
  uses?: string[]
  /** The package it is from, for what only that package's own modules may use. */
  packageName?: string
  /**
   * Which system its `#if` lines are answered for: the iPhone if it says nothing, the browser, or the computer that
   * compiles, for a part of a macro.
   */
  platform?: 'web' | 'computer'
  c?: CParts
}

const quote = (text: string) => JSON.stringify(text).replaceAll('\\/', '/')

/** Extra parts of the browser frameworks that are left out unless an app names something in them (swiftui-web's Tools/Traits). */
const traits: Record<string, { pattern: RegExp, packages: string[] }> = {
  CoreData: {
    pattern: /@(?:Sectioned)?FetchRequest\b|\b(?:FetchedResults|SectionedFetchResults|NSFetchRequest|NSPredicate|NSCompoundPredicate|NSComparisonPredicate|NSSortDescriptor|NSManagedObject(?:Context|ID|Model)?|NSPersistentContainer|NSPersistentCloudKitContainer|NSEntityDescription|managedObjectContext)\b|^\s*(?:@\w+\s+)*import\s+CoreData\b/m,
    packages: ['SwiftUIWeb', 'Shadows'],
  },
  DecimalFormatting: { pattern: /\bDecimal\b/, packages: ['Shadows', 'SwiftUIWeb'] },
  FoundationFormats: {
    pattern: /\b(?:NSCountedSet|NSMutableArray|NSMutableSet|NSEnumerator|DateComponentsFormatter|ByteCountFormatter|MeasurementFormatter|MeasurementFormatUnitUsage|NSCalendar|ListFormatStyle|currencyCode|currencySymbol|NSKeyedArchiver|NSKeyedUnarchiver|NSKeyedArchiveRootObjectKey|\w*ValueTransformer(?:Name)?|NSSecureUnarchiveFromDataTransformer)\b|\.list\(type:|\.measurement\(width:|\.units\(allowed:|\.time\(pattern:|\bLocale\.(?:Language|LanguageCode|Region|Script)\b|containerURL\(forSecurityApplicationGroupIdentifier:/,
    packages: ['SwiftUIWeb', 'UIKitWeb'],
  },
  ImageWriting: { pattern: /\bk?CGImageDestination\w*/, packages: ['SwiftUIWeb'] },
}

export const traitsFor = (blankedSources: Iterable<string>): string[] => {
  const all = [...blankedSources]
  return Object.keys(traits).filter(name => all.some(source => traits[name]!.pattern.test(source)))
}

/** Whether an app can have text in the rounded design, which has a font of its own. Its name is the only way to ask for it, but round gauges have it by themselves. */
export const usesRounded = (blankedSources: string[]): boolean =>
  blankedSources.some(source => /\.rounded\b(?!\s*\()|\bGauge\b/.test(source))

/** What nearly every Swift file can see on an iPhone without asking for it by name. */
export const always = ['SwiftUI', 'UIKit', 'Foundation', 'Combine', 'os', 'OSLog', 'Dispatch']
const owner = new Map(Object.entries(runtime.modules).flatMap(([name, modules]) => modules.map(module => [module, name] as const)))
const folders: Record<string, string> = { SwiftUIWeb: '', Shadows: '/Packages/Shadows', UIKitWeb: '/Packages/UIKitWeb' }

/** The Package.swift that builds an app and its modules against the browser frameworks. */
export function manifest(modules: Module[], { frameworks, enabled, javaScriptKit }: { frameworks: string, enabled: string[], javaScriptKit: string }): string {
  const own = new Set(modules.map(module => module.name))
  const product = (name: string) => {
    const from = owner.get(name) ?? 'SwiftUIWeb'
    // These share names with modules of the web SDK or the Mac that runs the macros.
    return `.product(name: ${quote(name)}, package: ${quote(from)}${from === 'Shadows' ? ', condition: .when(platforms: [.wasi])' : ''})`
  }
  const syntaxProducts = (module: Module) => (module.uses ?? []).filter(name => name.startsWith('swift-syntax/'))
    .map(name => `.product(name: ${quote(name.slice(13))}, package: "swift-syntax")`)
  const target = (module: Module) => {
    const { kind = 'swift', c } = module, isC = kind === 'c' || module.name === 'WebLibc'
    // Only what is compiled for the browser has the browser's frameworks.
    const isShared = module.platform === 'computer', onlyWeb = (text: string) => (isShared && !text.includes('condition:') ? text.replace(/\)$/, ', condition: .when(platforms: [.wasi]))') : text)
    const uses = (module.uses ?? []).filter(name => own.has(name) || owner.has(name))
    const used = [...new Set([...isC || kind === 'macro' ? [] : [...always, ...module.imports], ...uses])].filter(name => name !== module.name)
    const dependencies = [
      ...used.filter(name => own.has(name)).map(quote),
      ...used.filter(name => !own.has(name) && owner.has(name)).map(product).map(onlyWeb),
      ...syntaxProducts(module),
      ...(module.isApp ? [quote('WebLibc'), product('SwiftUIWebCanvas')] : []),
    ]
    const parts = [`name: ${quote(module.name)}`]
    if (dependencies.length) parts.push(`dependencies: [\n                ${dependencies.join(',\n                ')},\n            ]`)
    if (module.exclude?.length) parts.push(`exclude: [${module.exclude.map(quote).join(', ')}]`)
    if (module.resources.length) parts.push(`resources: [${module.resources.join(', ')}]`)
    if (c?.publicHeaders) parts.push(`publicHeadersPath: ${quote(c.publicHeaders)}`)
    if (module.packageName) parts.push('packageAccess: false')
    const flags = (some: string[]) => (some.length ? [`.unsafeFlags([${some.map(quote).join(', ')}])`] : [])
    if (c && (c.settings.length || c.flags.length)) parts.push(`cSettings: [${[...c.settings, ...flags(c.flags)].join(', ')}]`)
    if (c && (c.settings.length || c.flags.length || c.cxxFlags.length)) parts.push(`cxxSettings: [${[...c.settings, ...flags([...c.flags, ...c.cxxFlags])].join(', ')}]`)
    const settings = [...module.settings, ...(module.packageName && !isC ? flags(['-package-name', module.packageName]) : [])]
    if (settings.length && !isC) parts.push(`swiftSettings: [${settings.join(', ')}]`)
    if (c?.libraries.length) parts.push(`linkerSettings: [${c.libraries.map(name => `.linkedLibrary(${quote(name)}, .when(platforms: [.wasi]))`).join(', ')}]`)
    // The default stack of 64 KB is too small for deep view trees.
    if (module.isApp) parts.push('linkerSettings: [.unsafeFlags(["-Xlinker", "-z", "-Xlinker", "stack-size=8388608"], .when(platforms: [.wasi]))]')
    return `        .${module.isApp ? 'executableTarget' : kind === 'macro' ? 'macro' : 'target'}(\n            ${parts.join(',\n            ')}\n        ),`
  }
  const app = modules.find(module => module.isApp)!
  const dependencies = Object.entries(folders).map(([name, folder]) => {
    const wanted = enabled.filter(trait => traits[trait]!.packages.includes(name))
    return `        .package(name: ${quote(name)}, path: ${quote(frameworks + folder)}${wanted.length ? `, traits: [${wanted.map(quote).join(', ')}]` : ''}),`
  })
  return `// swift-tools-version: 6.2
// Generated by mobile-on-web. Changes are overwritten.
import PackageDescription
${modules.some(module => module.kind === 'macro') ? 'import CompilerPluginSupport\n' : ''}
let package = Package(
    name: "Demo",
    defaultLocalization: ${quote(modules.find(module => module.defaultLocalization)?.defaultLocalization ?? 'en')},
    platforms: [.macOS(.v14)],
    products: [.executable(name: ${quote(app.name)}, targets: [${quote(app.name)}])],
    dependencies: [
${dependencies.join('\n')}
        // Turns the compiled app into a web page's files (\`swift package js\`).
        .package(url: "https://github.com/swiftwasm/JavaScriptKit.git", exact: ${quote(javaScriptKit)}),
${modules.some(module => syntaxProducts(module).length) ? '        .package(url: "https://github.com/swiftlang/swift-syntax.git", from: "601.0.1"),\n' : ''}    ],
    targets: [
${modules.map(target).join('\n')}
    ]
)
`
}

/** Xcode's build settings as Package.swift ones. */
export function settingsFromXcode(settings: Record<string, string>): string[] {
  const on = (name: string) => settings[name] === 'YES'
  const version = Number.parseInt(settings.SWIFT_VERSION ?? '5')
  const out = [`.swiftLanguageMode(.v${version >= 6 ? 6 : 5})`]
  const features = new Set<string>()
  if (on('SWIFT_APPROACHABLE_CONCURRENCY')) {
    if (version < 6) for (const name of ['DisableOutwardActorInference', 'GlobalActorIsolatedTypesUsability', 'InferSendableFromCaptures']) features.add(name)
    features.add('InferIsolatedConformances').add('NonisolatedNonsendingByDefault')
  }
  for (const name of Object.keys(settings).sort()) {
    const feature = /^SWIFT_UPCOMING_FEATURE_(\w+)$/.exec(name)?.[1]
    // Xcode writes MEMBER_IMPORT_VISIBILITY, the compiler MemberImportVisibility.
    if (feature && on(name)) features.add(feature.split('_').map(word => word[0] + word.slice(1).toLowerCase()).join(''))
  }
  // Asks for imports of modules that Apple's frameworks split differently.
  features.delete('MemberImportVisibility')
  out.push(...[...features].map(name => `.enableUpcomingFeature(${quote(name)})`))
  if (settings.SWIFT_DEFAULT_ACTOR_ISOLATION === 'MainActor') out.push('.defaultIsolation(MainActor.self)')
  return [...out, ...conditionsOf(settings).map(name => `.define(${quote(name)})`)]
}

/** The names an app's `#if` can ask for, from the setting for them and from `-D` flags. */
export function conditionsOf(settings: Record<string, string>): string[] {
  const names = (settings.SWIFT_ACTIVE_COMPILATION_CONDITIONS ?? '').split(/\s+/).filter(word => /^\w+$/.test(word))
  // One after -Xcc is for C.
  const flags = (settings.OTHER_SWIFT_FLAGS ?? '').replace(/["']/g, '').matchAll(/(?<!\S)(?<!-Xcc\s+)-D\s*(\w+)(?!\S)/g)
  return [...new Set([...names, ...[...flags].map(match => match[1]!)])]
}

/** Whether something with this condition is part of a debug build for the iPhone. */
export const applies = (condition: DumpedCondition | null | undefined, traits: Set<string>): boolean =>
  (condition?.config ?? 'debug') === 'debug'
  && (!condition?.platformNames?.length || condition.platformNames.includes('ios'))
  && (!condition?.traits?.length || condition.traits.some(name => traits.has(name)))

/** One entry of the settings `swift package dump-package` prints for a target. */
export interface DumpedSetting {
  tool: string
  kind: Record<string, { _0?: unknown }>
  condition?: DumpedCondition
}
export interface DumpedCondition { config?: string, platformNames?: string[], traits?: string[] }

/** A local package's own settings, those that apply to a debug build for iOS. */
export function settingsFromPackage(settings: DumpedSetting[], toolsVersion: number, languages: string[] | null, traits: Set<string> = new Set()): string[] {
  const version = Math.max(...(languages ?? [String(toolsVersion)]).map(text => Number.parseInt(text)))
  const mode = [`.swiftLanguageMode(.v${version >= 6 ? 6 : 5})`]
  const rest = [...traits].sort().map(name => `.define(${quote(name)})`)
  for (const { tool, kind, condition } of settings) {
    if (tool !== 'swift' || !applies(condition, traits)) continue
    const [name, value] = Object.entries(kind)[0] ?? []
    const text = typeof value?._0 === 'string' ? value._0 : ''
    // The browser's SQLite has no snapshots of a database's log, and GRDB can do without them.
    if (name === 'define' && text === 'SQLITE_ENABLE_SNAPSHOT') continue
    if (name === 'define' && /^\w+$/.test(text)) rest.push(`.define(${quote(text)})`)
    // The one for member imports asks for modules that Apple's frameworks split differently.
    else if ((name === 'enableUpcomingFeature' || name === 'enableExperimentalFeature') && text !== 'MemberImportVisibility') rest.push(`.${name}(${quote(text)})`)
    else if (name === 'defaultIsolation' && text === 'MainActor') rest.push('.defaultIsolation(MainActor.self)')
    else if (name === 'swiftLanguageMode') mode[0] = `.swiftLanguageMode(.v${Number.parseInt(text) >= 6 ? 6 : 5})`
  }
  return [...mode, ...rest]
}
