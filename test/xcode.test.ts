import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { checkCode } from '../src/build.ts'
import { compiledLines } from '../src/generate/conditions.ts'
import { modulesFor } from '../src/generate/modules.ts'
import { asOnPhone } from '../src/generate/source.ts'
import { describe as print, inspect } from '../src/inspect.ts'
import { infoFor } from '../src/xcode/info.ts'
import { expand } from '../src/xcode/settings.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => { vi.unstubAllEnvs(); rmSync(folder, { recursive: true }) })

const write = (path: string, text = '') => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
  return join(folder, path)
}
interface Parts { target?: string, settings?: string, group?: string, objects?: string, targets?: string, packages?: string[], products?: string[] }
/** A project whose app is the folder App, and what else a test needs. */
const project = ({ target = '', settings = '', group = '', objects = '', targets = '', packages = [], products = [] }: Parts = {}) => {
  write('App.xcodeproj/project.pbxproj', `{ objects = {
    P = {isa = PBXProject; developmentRegion = de; mainGroup = G; targets = (T, ${targets}); buildConfigurationList = CL; };
    G = {isa = PBXGroup; children = (S, ${group}); sourceTree = "<group>"; };
    S = {isa = PBXFileSystemSynchronizedRootGroup; path = App; exceptions = (X); sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = App; productType = "com.apple.product-type.application"; fileSystemSynchronizedGroups = (S); packageProductDependencies = (${products.map(name => `D${name}`)}); ${target} };
    CL = {isa = XCConfigurationList; buildConfigurations = (C); }; C = {isa = XCBuildConfiguration; name = Debug; buildSettings = {${settings}}; };
    ${packages.map((path, index) => `L${index} = {isa = XCLocalSwiftPackageReference; relativePath = ${path}; };`).join('\n')}
    ${products.map(name => `D${name} = {isa = XCSwiftPackageProductDependency; productName = ${name}; };`).join('\n')}
    ${objects}
  }; rootObject = P; }`)
  write('App/Main.swift', 'import SwiftUI\n')
}
const config = (overrides: Record<string, string | null> = {}) => ({ arguments: [], overrides: new Map(Object.entries(overrides)), requests: [] })

/** Stands in for the compiler: answers with a package's dump.json, and the folder's real path as SwiftPM does. */
const swift = () => {
  const path = write('swift', '#!/bin/sh\nwhile [ "$1" != --package-path ]; do shift; done\nsed "s#PARENT#$(dirname "$(cd "$2" && pwd -P)")#" "$2/Package@swift-dump.swift"\n')
  chmodSync(path, 0o755)
  return path
}
const packageAt = (name: string, manifest: string, dump: { targets: Record<string, object>, needs?: string, defaultLocalization?: string }) => {
  write(`${name}/Package.swift`, manifest)
  write(`${name}/Package@swift-dump.swift`, JSON.stringify({
    name, toolsVersion: { _version: '6.0.0' }, swiftLanguageVersions: null, defaultLocalization: dump.defaultLocalization ?? null,
    dependencies: dump.needs ? [{ fileSystem: [{ path: `PARENT/${dump.needs}` }] }] : [], products: [{ name, targets: [name] }],
    targets: Object.entries(dump.targets).map(([target, more]) => ({ name: target, type: 'regular', exclude: [], settings: [], resources: [], dependencies: [], ...more })),
  }))
}

test('knows which lines a browser build compiles', () => {
  const lines = (source: string, flags: string[] = []) => compiledLines(asOnPhone(source).split('\n'), new Set(flags), name => name === 'Kit')
  /** What a condition comes to, and what is in the #else after it. */
  const branches = (condition: string, flags?: string[]) => { const all = lines(`#if ${condition}\nyes\n#else\nno\n#endif`, flags); return [all[1], all[3]] }
  const on = [true, false], off = [false, true], open = [undefined, undefined]
  for (const [condition, expected] of [
    ['os(iOS)', on], ['!os(WASI)', off], ['os(macOS)', off], ['os(macOS) || os(iOS)', on], ['!(os(macOS) || os(tvOS)) && DEBUG', on],
    ['targetEnvironment(simulator)', on], ['targetEnvironment(macCatalyst)', off], ['canImport(CarPlay)', off], ['canImport(UIKit)', on],
    ['canImport(Foundation) && !os(WASI)', on], ['canImport(Kit)', open], ['canImport(Charts)', open], ['canImport(JavaScriptKit)', open],
    ['DEMO', open], ['!DEMO', open], ['swift(>=6.0)', open], ['swift(>=6.0) && os(macOS)', off], ['swift(>=6.0) || os(iOS)', on],
    ['os(macOS) ||', open], ['os(macOS) ?', open], ['(os(macOS)', open], ['', open],
  ] as const) expect(branches(condition, ['DEBUG']), condition).toEqual(expected)
  expect(lines('#if os(macOS)\n|| os(iOS)\na\n#else\nb\n#endif')[4]).toBe(undefined)
  expect(lines('#if os(macOS)\r\na\r\n#elseif SOME\r\nb\r\n#else\r\nc\r\n#endif\r\nd')).toEqual([false, false, undefined, undefined, undefined, undefined, true, true])
  expect(lines('#if os(macOS)\n#if DEBUG\na\n#endif\nb\n#endif\nc', ['DEBUG'])).toEqual([false, false, false, false, false, true, true])
})

test('an import the browser build leaves out doesn’t stop it', () => {
  project()
  const guarded = (condition: string, module: string) => `#if ${condition}\nimport ${module}\n#endif`
  write('App/Extra.swift', [guarded('!os(WASI)', 'CoreBluetooth'), guarded('os(macOS)', 'AppKit'), guarded('canImport(CarPlay)', 'CarPlay'), guarded('DEMO', 'Sparkle')].join('\n'))
  expect(inspect(folder)).toMatchObject({ missing: [], imports: ['Sparkle', 'SwiftUI'] })
  expect(() => checkCode(inspect(folder), config())).not.toThrow()
  write('App/Extra.swift', guarded('os(iOS)', 'CarPlay'))
  expect(inspect(folder).missing).toEqual([{ module: 'CarPlay', places: [{ file: 'App/Extra.swift', line: 2 }] }])
})

test('follows a local package to the packages and targets it needs', async () => {
  project({ packages: ['Kit'], products: ['Kit'] })
  packageAt('Kit', `let package = Package(name: "Kit", products: [.library(name: "Kit", targets: ["Kit"])], dependencies: [.package(path: "../Core")], targets: [
    .target(name: "Kit", dependencies: [.target(name: "Inner"), .product(name: "Core", package: "Core")]), .target(name: "Inner", dependencies: ["Last"]), .target(name: "Last", exclude: ["Mac"])])`,
  { needs: 'Core', targets: { Kit: { dependencies: [{ target: ['Inner', null] }, { product: ['Core', 'core'] }] }, Inner: { dependencies: [{ byName: ['Last', null] }] }, Last: { exclude: ['Mac'] } } })
  packageAt('Core', 'let package = Package(name: "Core", products: [.library(name: "Core", targets: ["Core"])], targets: [.target(name: "Core")])', { targets: { Core: {} } })
  write('Kit/Sources/Kit/Kit.swift', 'import Core\nimport Inner\n')
  write('Kit/Sources/Inner/Inner.swift', 'import Last\n')
  write('Kit/Sources/Last/Last.swift')
  write('Kit/Sources/Last/Mac/Window.swift', 'import AppKit\n')
  write('Core/Sources/Core/Core.swift')
  const report = inspect(folder)
  expect(report.packageTargets.map(one => one.name)).toEqual(['Core', 'Inner', 'Kit', 'Last'])
  expect(report.missing).toEqual([])

  // On a Mac the temporary folder is behind a link.
  mkdirSync(join(folder, 'real/tmp'), { recursive: true })
  symlinkSync(join(folder, 'real/tmp'), join(folder, 'link'))
  vi.stubEnv('TMPDIR', join(folder, 'link'))
  expect((await modulesFor(report, new Map(), swift())).map(module => module.name)).toEqual(['WebLibc', 'Kit', 'Inner', 'Last', 'Core', 'App'])
})

test('believes SwiftPM about a package that can’t be read as text', async () => {
  project({ packages: ['Kit'], products: ['Kit'] })
  packageAt('Kit', 'let package = Package(name: "Kit", products: ["Kit"].map { .library(name: $0, targets: [$0]) }, targets: ["Kit", "Core"].map { .target(name: $0) })',
    { defaultLocalization: 'de', targets: { Kit: { dependencies: [{ target: ['Core', null] }] }, Core: {} } })
  write('Kit/Sources/Kit/Kit.swift')
  write('Kit/Sources/Core/Core.swift')
  write('App/Main.swift', 'import Kit\nimport Core\nimport CarPlay\n')
  const report = inspect(folder)
  expect(report.unsure).toEqual(['Kit'])
  expect(report.missing.map(one => one.module)).toEqual(['CarPlay', 'Core'])
  expect(print(report)).toContain('a build finds out more:\n    Kit')
  const modules = await modulesFor(report, new Map(), swift())
  expect(modules.find(module => module.name === 'Kit')!.defaultLocalization).toBe('de')
  const missing = (some?: typeof modules) => { try { checkCode(report, config(), some); return '' } catch (error) { return (error as Error).message } }
  expect(missing()).toContain('Core')
  expect(missing(modules)).toBe('The app uses frameworks with no browser version yet:\n  CarPlay\n    App/Main.swift:3')
})

test('isn’t sure about a library whose targets aren’t written out', () => {
  project({ packages: ['Kit'], products: ['Kit'] })
  write('Kit/Package.swift', 'let package = Package(name: "Kit", products: [.library(name: "Kit", targets: ["Kit"])], targets: ["Kit"].map { .target(name: $0) })')
  write('Kit/Sources/Kit/Kit.swift')
  write('App/Main.swift', 'import Kit\n')
  expect(inspect(folder)).toMatchObject({ unsure: ['Kit'], missing: [] })
})

test('code in a local package that isn’t Swift can be left out', async () => {
  project({ packages: ['Kit'], products: ['Kit'] })
  packageAt('Kit', 'let package = Package(name: "Kit", products: [.library(name: "Kit", targets: ["Kit"])], targets: [.target(name: "Kit", resources: [.process("Look")])])',
    { targets: { Kit: { resources: [{ path: 'Look', rule: { process: {} } }] } } })
  write('Kit/Sources/Kit/Kit.swift')
  write('Kit/Sources/Kit/Look/Blur.metal')
  const compiler = swift(), fast = 'Kit/Sources/Kit/fast.c', shader = 'Kit/Sources/Kit/Shaders.metal'
  for (const file of [fast, shader]) {
    write(file)
    const report = inspect(folder)
    expect(report.otherLanguages).toEqual([file])
    expect(() => checkCode(report, config())).toThrow(file)
    await expect(modulesFor(report, new Map(), compiler)).rejects.toThrow(`${file} isn’t Swift`)
    const { overrides } = config({ [file]: null }), modules = await modulesFor(report, overrides, compiler)
    expect([...modules.find(module => module.name === 'Kit')!.files.keys()]).toEqual(['Kit/Sources/Kit/Kit.swift', 'Kit/Sources/Kit/Look/Blur.metal'])
    expect(() => checkCode(report, config({ [file]: null }), modules)).not.toThrow()
    rmSync(join(folder, file))
  }
  // Read as text, this manifest doesn't say that the shader is a resource.
  write('Kit/Package.swift', readFileSync(join(folder, 'Kit/Package.swift'), 'utf8').replace('resources: [.process("Look")]', 'resources: look'))
  const report = inspect(folder)
  expect(report.otherLanguages).toEqual(['Kit/Sources/Kit/Look/Blur.metal'])
  expect(() => checkCode(report, config())).toThrow('Blur.metal')
  const modules = await modulesFor(report, new Map(), compiler)
  expect(() => checkCode(report, config(), modules)).not.toThrow()
})

test('says that a framework target of the project is not Apple’s', () => {
  project({ targets: 'F', objects: 'F = {isa = PBXNativeTarget; name = "My Kit"; productType = "com.apple.product-type.framework"; };' })
  write('App/Main.swift', 'import My_Kit\nimport CarPlay\n')
  const report = inspect(folder)
  expect(report.missing).toEqual([
    { module: 'CarPlay', places: [{ file: 'App/Main.swift', line: 2 }] }, { module: 'My_Kit', places: [{ file: 'App/Main.swift', line: 1 }], inProject: true },
  ])
  const words = 'targets of this project can’t be built yet. Move their code into a local Swift package:\n  My_Kit\n    App/Main.swift:1'
  expect(print(report)).toContain(words)
  expect(() => checkCode(report, config())).toThrow(words)
})

test('leaves out files that are only for another platform', () => {
  for (const file of ['App/Mac.swift', 'App/Both.swift', 'App/Mac/Menu.swift', 'Old.swift', 'New.swift', 'Phone.swift']) write(file)
  project({
    target: 'buildPhases = (B);', group: 'O, N, H',
    objects: `X = {isa = PBXFileSystemSynchronizedBuildFileExceptionSet; target = T; platformFiltersByRelativePath = {Mac.swift = (macos, ); Mac = (macos, ); Both.swift = (ios, macos, ); }; };
      B = {isa = PBXSourcesBuildPhase; files = (BO, BN, BH); };
      BO = {isa = PBXBuildFile; fileRef = O; platformFilter = maccatalyst; }; BN = {isa = PBXBuildFile; fileRef = N; platformFilters = (macos, tvos, ); }; BH = {isa = PBXBuildFile; fileRef = H; platformFilter = ios; };
      ${['Old', 'New', 'Phone'].map(name => `${{ Old: 'O', New: 'N', Phone: 'H' }[name]} = {isa = PBXFileReference; path = ${name}.swift; sourceTree = "<group>"; };`).join(' ')}`,
  })
  expect(inspect(folder).target.sources).toEqual(['App/Both.swift', 'App/Main.swift', 'Phone.swift'])
})

test('has the app’s own property lists and texts, and names a data model in a project that lists its files', () => {
  for (const file of ['App/Countries.plist', 'App/Terms.md', 'App/Info.plist', 'App/Config/App-Info.plist', 'App/App.entitlements', 'Data.xcdatamodeld/Data.xcdatamodel/contents']) write(file)
  project({
    settings: 'INFOPLIST_FILE = "$(SRCROOT)/App/Config/App-Info.plist"; ', target: 'buildPhases = (B);', group: 'V',
    objects: `B = {isa = PBXSourcesBuildPhase; files = (BV); }; BV = {isa = PBXBuildFile; fileRef = V; };
      V = {isa = XCVersionGroup; children = (W); path = Data.xcdatamodeld; sourceTree = "<group>"; }; W = {isa = PBXFileReference; path = Data.xcdatamodel; sourceTree = "<group>"; };`,
  })
  const report = inspect(folder)
  expect(report.target.resources).toEqual(['App/Countries.plist', 'App/Terms.md', 'Data.xcdatamodeld'])
  expect(report.notCompiled).toEqual(['Data.xcdatamodeld'])
  expect(report.target.infoFile).toBe('App/Config/App-Info.plist')
})

test('has every language of a file that Xcode lists as one', () => {
  for (const file of ['App/de.lproj/Localizable.strings', 'App/en.lproj/Localizable.strings', 'App/fr.lproj/Localizable.strings', 'App/mul.lproj/Main.xcstrings']) write(file)
  project({
    target: 'buildPhases = (B);', group: 'V',
    objects: `B = {isa = PBXResourcesBuildPhase; files = (BV); }; BV = {isa = PBXBuildFile; fileRef = V; }; V = {isa = PBXVariantGroup; name = Localizable.strings; children = (D, E, M); path = App; sourceTree = "<group>"; };
      D = {isa = PBXFileReference; name = de; path = de.lproj/Localizable.strings; sourceTree = "<group>"; }; E = {isa = PBXFileReference; name = en; path = en.lproj/Localizable.strings; sourceTree = "<group>"; };
      M = {isa = PBXFileReference; name = mul; path = mul.lproj/Main.xcstrings; sourceTree = "<group>"; };`,
  })
  expect(inspect(folder).target.resources.filter(path => /strings$/.test(path))).toEqual(expect.arrayContaining(['App/de.lproj/Localizable.strings', 'App/en.lproj/Localizable.strings', 'App/mul.lproj/Main.xcstrings']))
})

test('fills in settings that name others', async () => {
  const settings = { A: '$(B)/${C}', B: '1', C: '$(D_$(B))', D_1: 'x', LOOP: '$(LOOP)', NAME: 'My App.2' }
  expect(expand('$(A) $(GONE) $(LOOP) $(NAME:c99extidentifier) $(NAME:rfc1034identifier) $(NAME:other) https:/$()/a', settings))
    .toBe('1/x $(GONE) $(LOOP) My_App_2 My-App.2 $(NAME:other) https://a')
  project({ settings: 'PRODUCT_NAME = "$(BRAND) App"; BRAND = My; EXTRA = STAGING; SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG $(EXTRA) $(GONE)"; OTHER_SWIFT_FLAGS = ("$(inherited)", "-D", DEMO);' })
  const app = (await modulesFor(inspect(folder), new Map(), 'not needed')).at(-1)!
  expect(app.name).toBe('My_App')
  expect(app.settings).toEqual(['.swiftLanguageMode(.v5)', '.define("DEBUG")', '.define("STAGING")', '.define("DEMO")'])
})

const plist = (inside: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n${inside}\n</dict>\n</plist>\n`

test('gives an app what is in its Info.plist', async () => {
  write('App/Info.plist', plist(`<key>API_BASE_URL</key><string>https://$(HOST)/v1</string>
    <key>Gone</key><string>$(GONE)</string> <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>Retries</key><integer>3</integer> <key>Scale</key><real>1.5</real> <key>Beta</key><true/> <key>Off</key><false/>
    <key>Hosts</key><array><string>$(HOST)</string><integer>2</integer><date>2026-01-01T00:00:00Z</date></array>
    <key>Nested</key><dict><key>Name</key><string>$(PRODUCT_NAME) é</string><key>Raw</key><data>AAAA</data></dict>
    <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
    <key>CFBundleDisplayName</key><string>Old</string> <key>UIApplicationSceneManifest</key><dict/> <key>UILaunchStoryboardName</key><string>Launch</string>`))
  const settings = 'INFOPLIST_FILE = "$(PROJECT_NAME)/Info.plist"; HOST = api.example.com; PRODUCT_BUNDLE_IDENTIFIER = "com.example.$(TARGET_NAME)"; MARKETING_VERSION = 1.2; INFOPLIST_KEY_CFBundleDisplayName = "My App"; INFOPLIST_KEY_LSSupportsOpeningDocumentsInPlace = YES; INFOPLIST_KEY_UILaunchScreen_Generation = YES;'
  project({ settings: `${settings} GENERATE_INFOPLIST_FILE = YES;` })
  const read = async () => { const { base, target } = inspect(folder); return infoFor(base, target) }
  const { info, problem } = await read()
  expect(problem).toBeUndefined()
  expect(info).toEqual({
    API_BASE_URL: 'https://api.example.com/v1', Gone: '', CFBundleIdentifier: 'com.example.App', Retries: 3, Scale: 1.5, Beta: true, Off: false,
    CFBundleDevelopmentRegion: 'de', Hosts: ['api.example.com', 2], Nested: { Name: 'App é' }, CFBundleDisplayName: 'My App', LSSupportsOpeningDocumentsInPlace: true, CFBundleName: 'App', CFBundleShortVersionString: '1.2',
    // Which class the app's scene has.
    UIApplicationSceneManifest: {},
  })
  // Without that setting Xcode leaves the file as it is.
  project({ settings })
  expect((await read()).info).toMatchObject({ CFBundleDisplayName: 'Old', Retries: 3 })

  const usual = { CFBundleIdentifier: 'com.example.App', CFBundleName: 'App', CFBundleShortVersionString: '1.2' }
  write('App/Info.plist', 'not a list')
  expect(await read()).toEqual({ info: usual, problem: expect.stringContaining('`App/Info.plist` couldn’t be read') })
  write('App/Info.plist', plist(''))
  vi.stubEnv('PATH', folder)
  expect(await read()).toEqual({ info: usual, problem: expect.stringContaining('`App/Info.plist` couldn’t be read') })
})

test('points at secrets in property lists', () => {
  write('App/Info.plist', plist('<key>ApiKey</key>\n<string>$(KEY)</string>\n<key>Title</key>\n<string>Nothing to hide here</string>\n<key>OtherSecret</key>\n<string>$(NOT_IN_THE_PROJECT)</string>'))
  write('App/Keys.plist', plist('<key>All</key><array>\n<string>AKIAABCDEFGHIJKLMNOP</string></array>'))
  project({ settings: 'INFOPLIST_FILE = App/Info.plist; KEY = abcdef0123456789;' })
  const report = inspect(folder)
  expect(report.secrets).toEqual([{ file: 'App/Info.plist', line: 5, what: 'possible secret' }, { file: 'App/Keys.plist', line: 5, what: 'API key' }])
  expect(print(report)).not.toContain('abcdef')
})
