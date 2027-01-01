import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apple } from '../src/apple.ts'
import { checkCode, notThere, pinsIn, takenNames } from '../src/build.ts'
import { sqliteFor } from '../src/generate/c.ts'
import { type Gone, modulesFor } from '../src/generate/modules.ts'
import { manifest } from '../src/generate/package.ts'
import { parts, standIns, targetStandIns, traitsOf } from '../src/generate/packages.ts'
import { edited, withoutDescriptions, withoutTwins } from '../src/generate/edits.ts'
import { asOnMac, asOnPhone, asOnWeb } from '../src/generate/source.ts'
import { choosePins } from '../src/generate/web.ts'
import { describe, inspect } from '../src/inspect.ts'
import { notices, reportFor } from '../src/report.ts'
import { ours, working } from '../src/runtime.ts'
import { findResolved, identityOf, publicUrl, readPins } from '../src/xcode/pins.ts'
import { requirementOf } from '../src/xcode/project.ts'
import { double, model } from './mlmodel.ts'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  vi.stubEnv('MOBILE_ON_WEB_HOME', join(folder, 'home'))
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); rmSync(folder, { recursive: true }) })

const write = (path: string, text = '') => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
  return join(folder, path)
}
const git = (at: string, ...args: string[]) => execFileSync('git', ['-C', at, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim()

interface Kind { targets: Record<string, object>, products?: Record<string, string[]>, needs?: { url: string, traits?: (string | object)[], name?: string }[], traits?: object[], settings?: object }
const webUrl = (name: string) => join(folder, 'web', `${name}.git`)
/** A package on the "web": a folder with git in it. Returns its pin. */
const packageOnWeb = (name: string, files: Record<string, string>, { targets, products, needs = [], traits, settings }: Kind) => {
  const at = `web/${name}.git`
  for (const [path, text] of Object.entries(files)) write(`${at}/${path}`, text)
  write(`${at}/Package.swift`)
  write(`${at}/Package@swift-dump.swift`, JSON.stringify({
    name, toolsVersion: { _version: '5.9.0' }, swiftLanguageVersions: null, traits, ...settings,
    dependencies: needs.map(({ url, traits, name }) => ({ sourceControl: [{ identity: identityOf(url), location: { remote: [{ urlString: url }] }, traits: traits?.map(one => typeof one === 'string' ? { name: one } : one), nameForTargetDependencyResolutionOnly: name, requirement: { range: [{ lowerBound: '1.0.0', upperBound: '2.0.0' }] } }] })),
    products: Object.entries(products ?? { [name]: [name] }).map(([name, targets]) => ({ name, targets })),
    targets: Object.entries(targets).map(([name, more]) => ({ name, type: 'regular', exclude: [], settings: [], resources: [], dependencies: [], ...more })),
  }))
  git(join(folder, at), 'init', '--quiet')
  git(join(folder, at), 'add', '-A')
  git(join(folder, at), 'commit', '--quiet', '-m', 'One')
  return { identity: name.toLowerCase(), location: webUrl(name), state: { revision: git(join(folder, at), 'rev-parse', 'HEAD'), version: '1.2.3' } }
}
/** Stands in for SwiftPM: answers with a package's dump. */
const swift = () => {
  const path = write('swift', '#!/bin/sh\nwhile [ "$1" != --package-path ]; do shift; done\ncat "$2/Package@swift-dump.swift"\n')
  chmodSync(path, 0o755)
  return path
}
/** An app that uses products of packages on the web. */
const app = (products: Record<string, string>, pins?: object[], code = '', phases = '') => {
  write('App/App.xcodeproj/project.pbxproj', `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T); buildConfigurationList = CL; }; G = {isa = PBXGroup; children = (S); sourceTree = "<group>"; };
    S = {isa = PBXFileSystemSynchronizedRootGroup; path = App; sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = App; productType = "com.apple.product-type.application"; fileSystemSynchronizedGroups = (S); packageProductDependencies = (${Object.keys(products).map(name => `"D${name}"`)}); ${phases ? 'buildPhases = (F);' : ''} };
    ${phases}
    CL = {isa = XCConfigurationList; buildConfigurations = (C); }; C = {isa = XCBuildConfiguration; name = Debug; buildSettings = {}; };
    ${Object.entries(products).map(([product, name]) => `"D${product}" = {isa = XCSwiftPackageProductDependency; package = "R${name}"; productName = "${product}"; };`).join('\n')}
    ${[...new Set(Object.values(products))].map(name => `"R${name}" = {isa = XCRemoteSwiftPackageReference; repositoryURL = "${webUrl(name)}"; requirement = {kind = upToNextMajorVersion; minimumVersion = 1.0.0; }; };`).join('\n')}
  }; rootObject = P; }`)
  write('App/App/Main.swift', `import SwiftUI\n${code}`)
  if (pins) write('App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved', JSON.stringify({ version: 2, pins }))
  return inspect(join(folder, 'App'))
}
const collect = async (report: ReturnType<typeof inspect>, overrides: Record<string, string | null> = {}, gone: Gone = new Map()) => {
  const resolved = findResolved(report.xcodeproj, report.root)
  return modulesFor(report, new Map(Object.entries(overrides)), swift(), async () => resolved ? readPins(readFileSync(resolved, 'utf8')) : [], gone)
}
const config = { arguments: [], overrides: new Map(), requests: [], live: [] }

test('reads the versions Xcode wrote down, in all its forms', () => {
  const revision = 'a'.repeat(40), url = 'https://example.com/Some/Kit.git', pin = { identity: 'kit', url, revision, version: '1.0.0' }
  expect(readPins(JSON.stringify({ version: 1, object: { pins: [{ package: 'Kit', repositoryURL: url, state: { branch: null, revision, version: '1.0.0' } }] } }))).toEqual([pin])
  expect(readPins(JSON.stringify({ version: 3, pins: [{ identity: 'kit', kind: 'remoteSourceControl', location: url, state: { revision, version: '1.0.0' } }] }))).toEqual([pin])
  expect(readPins(JSON.stringify({ pins: [{ location: url, state: { revision, branch: 'main' } }, { location: url, state: { revision: '--upload-pack=x' } }] }))).toEqual([{ ...pin, version: 'main' }])
  expect(['git@example.com:Some/Kit.git', 'https://example.com/Some/Kit/', 'ssh://git@example.com/Kit'].map(identityOf)).toEqual(['kit', 'kit', 'kit'])
})

test('finds them in the workspace the project is opened with', () => {
  const xcodeproj = join(folder, 'ios/App.xcodeproj'), inside = 'xcshareddata/swiftpm/Package.resolved'
  write('ios/App.xcodeproj/project.pbxproj')
  expect(findResolved(xcodeproj, folder)).toBeUndefined()
  const own = write(`ios/App.xcodeproj/project.xcworkspace/${inside}`)
  write(`Other.xcworkspace/${inside}`)
  write('Other.xcworkspace/contents.xcworkspacedata', '<FileRef location = "group:Other.xcodeproj">')
  expect(findResolved(xcodeproj, folder)).toBe(own)
  const around = write(`All.xcworkspace/${inside}`)
  write('All.xcworkspace/contents.xcworkspacedata', '<FileRef location = "group:ios/App.xcodeproj">')
  expect(findResolved(xcodeproj, folder)).toBe(around)
  expect(findResolved(xcodeproj, join(folder, 'ios'))).toBe(own)
})

test('takes the versions a project asks for when nothing is written down', async () => {
  const all = [
    { kind: 'upToNextMajorVersion', minimumVersion: '1.0.0-beta.2' }, { kind: 'upToNextMinorVersion', minimumVersion: '1.0.0' }, { kind: 'exactVersion', version: '1.0.0' },
    { kind: 'versionRange', minimumVersion: '1.0.0', maximumVersion: '3.0.0' }, { kind: 'branch', branch: 'main' }, { kind: 'revision', revision: 'abc' },
  ].map(one => requirementOf(one as unknown as Record<string, string>))
  expect(all).toEqual(['from: "1.0.0-beta.2"', '.upToNextMinor(from: "1.0.0")', 'exact: "1.0.0"', '"1.0.0"..<"3.0.0"', 'branch: "main"', 'revision: "abc"'])
  const revision = 'b'.repeat(40), resolve = write('resolve', `#!/bin/sh\nwhile [ "$1" != --package-path ]; do shift; done\necho '{"pins":[{"location":"https://example.com/Kit","state":{"revision":"${revision}"}}]}' > "$2/Package.resolved"\n`)
  chmodSync(resolve, 0o755)
  const wanted = [{ url: 'https://example.com/Kit', requirement: 'from: "2.0.0"' }, { url: 'https://example.com/kit.git', requirement: 'from: "1.0.0"' }]
  const inside = [[], [{ url: 'https://example.com/Kit', requirement: 'exact: "2.1.0"' }]]
  expect(await choosePins(wanted, inside, join(folder, 'versions'), resolve)).toEqual([{ identity: 'kit', url: 'https://example.com/Kit', revision }])
  // SwiftPM refuses a package that is named twice.
  expect(readFileSync(join(folder, 'versions/Package.swift'), 'utf8').match(/\.package\(.*/g)).toEqual(['.package(url: "https://example.com/Kit", from: "2.0.0"),', '.package(path: "inside/list-1"),'])
  // A version has to suit the packages in the project as well.
  expect(readFileSync(join(folder, 'versions/inside/list-1/Package.swift'), 'utf8')).toContain('.package(url: "https://example.com/Kit", exact: "2.1.0"),')
})

test('builds a package at its commit, with what it needs from others', async () => {
  const core = packageOnWeb('Core', { 'Sources/Core/Core.swift': 'public let a = 1\n', 'Sources/Extra/Extra.swift': '', LICENSE: 'Free' },
    { targets: { Core: { settings: [{ tool: 'swift', kind: { enableUpcomingFeature: { _0: 'MemberImportVisibility' } } }] }, Extra: {} }, products: { Core: ['Core'], Extra: ['Extra'] }, traits: [{ name: 'default', enabledTraits: [] }, { name: 'Fast', enabledTraits: ['Faster'] }, { name: 'Faster', enabledTraits: [] }] })
  const kit = packageOnWeb('Kit', {
    'Sources/Kit/Kit.swift': 'import Core\nimport CarKey\n', 'Sources/Kit/Kit.docc/Snippet.swift': 'nothing', 'Sources/Kit/de.lproj/Kit.strings': '"a" = "b";', 'Sources/Kit/Look.metal': '', 'Tests/KitTests/T.swift': '',
  }, {
    needs: [{ url: webUrl('Core'), traits: ['Fast'], name: 'TheCore' }, { url: webUrl('Gone') }], settings: { defaultLocalization: 'de' },
    targets: {
      Kit: { resources: [{ path: 'de.lproj', rule: { process: {} } }], dependencies: [{ product: ['Core', 'TheCore', null, null] }, { product: ['Gone', 'Gone', null, { platformNames: ['linux'] }] }, { product: ['Gone', 'Gone', null, { traits: ['Never'] }] }] },
      KitTests: { type: 'test' },
    },
  })
  const report = app({ Kit: 'Kit', 'plugin:Lint': 'Kit' }, [kit, core], 'import Kit\n'), modules = await collect(report)
  expect(report.missing).toMatchObject([{ module: 'Kit', fromWeb: true }])
  expect(describe(report)).toContain('From packages, or not known: Kit')
  expect(modules.map(module => module.name)).toEqual(['WebLibc', 'Kit', 'Core', 'App'])
  const [, first, second, last] = modules
  expect([...first!.files.keys()]).toEqual(['_packages/kit/Sources/Kit/Kit.swift', '_packages/kit/Sources/Kit/de.lproj/Kit.strings'])
  expect(first).toMatchObject({ packageName: 'kit', uses: ['Core'], defaultLocalization: 'de', resources: ['.process("_packages/kit/Sources/Kit/de.lproj")'], from: { version: '1.2.3' } })
  expect(first!.lost![0]).toContain('Look.metal')
  expect(second!.settings).toEqual(['.swiftLanguageMode(.v5)', '.define("Fast")', '.define("Faster")'])
  expect(last!.uses).toEqual(['Kit'])
  const kept = () => readdirSync(join(folder, 'home/packages')).filter(name => !name.endsWith('.json')).sort()
  expect(kept()).toEqual([`core-${core.state.revision.slice(0, 12)}`, `kit-${kit.state.revision.slice(0, 12)}`])

  // Nothing is downloaded twice.
  rmSync(join(folder, 'web'), { recursive: true })
  const text = manifest(await collect(report), { frameworks: '/web', enabled: [], javaScriptKit: '1' })
  expect(text).toContain('packageAccess: false')
  expect(text).toContain('.unsafeFlags(["-package-name", "kit"])')

  expect(() => checkCode(report, config, modules)).toThrow('Packages the app uses need what has no browser version yet:\n  CarKey\n    _packages/kit/Sources/Kit/Kit.swift:2')
  const replaced = await collect(report, { '_packages/kit/Sources/Kit/Kit.swift': write('Kit.swift', 'import Core\n') })
  expect(() => checkCode(report, config, replaced)).not.toThrow()

  const words = reportFor({ name: 'App', report, config, simulated: [], bytes: 1, wasm: new Uint8Array(1), packages: [first!.from!], chosen: true, lost: [], fast: true })
  expect(words).toContain(`- [kit](${webUrl('Kit')}) 1.2.3`)
  expect(words).toContain('no `Package.resolved`')
})

test('builds C and macros', async () => {
  const kit = packageOnWeb('Kit', {
    'Sources/Kit/Kit.swift': '#if os(iOS)\n#endif\n', 'Sources/CKit/kit.c': '#include "other/inner.h"\nint a(void) { return socket(1, 2, 3); }', 'Sources/CKit/include/kit.h': '', 'Sources/CKit/deep/other/inner.h': '',
    'Sources/Macros/Macro.swift': 'import SwiftSyntax\nimport Shared\n', 'Sources/Shared/Shared.swift': '', 'Sources/Whole/Whole.m': '', 'Sources/CZip/zip.c': '#include <zlib.h>\n', 'Sources/CZip/include/zip.h': '',
  }, {
    needs: [{ url: 'https://github.com/swiftlang/swift-syntax.git' }],
    targets: {
      Kit: { dependencies: [{ byName: ['CKit', null] }, { target: ['Macros', null] }, { byName: ['Shared', null] }, { byName: ['Whole', null] }, { byName: ['CZip', null] }] },
      CKit: { settings: [{ tool: 'c', kind: { define: { _0: 'LEVEL=2' } } }, { tool: 'c', kind: { headerSearchPath: { _0: 'deep' } }, condition: { platformNames: ['ios'] } }, { tool: 'c', kind: { define: { _0: 'NOT' } }, condition: { platformNames: ['linux'] } }] },
      Macros: { type: 'macro', dependencies: [{ product: ['SwiftSyntax', 'swift-syntax', null, null] }, { byName: ['Shared', null] }] }, Shared: {}, Whole: {}, CZip: {},
    },
  })
  const gone: Gone = new Map(), modules = await collect(app({ Kit: 'Kit' }, [kit]), {}, gone), named = (name: string) => modules.find(module => module.name === name)!
  expect([...gone]).toEqual([['Whole', 'kit has it in Objective-C'], ['CZip', 'kit has it in C that needs zlib, which a browser doesn’t have']])
  expect(named('Kit')).toMatchObject({ platform: 'web', uses: ['CKit', 'Macros', 'Shared'] })
  expect(named('Shared').platform).toBe('computer')
  expect(named('Macros')).toMatchObject({ kind: 'macro', uses: ['swift-syntax/SwiftSyntax', 'Shared'] })
  expect(named('CKit').c).toMatchObject({ publicHeaders: '_packages/kit/Sources/CKit/include', settings: ['.define("LEVEL", to: "2")', '.headerSearchPath("_packages/kit/Sources/CKit/deep")'] })
  expect(named('CKit').c!.flags).toContain('-DSWIFTUIWEB_WASI_socket')
  const text = manifest(modules, { frameworks: '/web', enabled: [], javaScriptKit: '1' })
  for (const part of ['import CompilerPluginSupport', '.macro(\n            name: "Macros"', '.product(name: "SwiftSyntax", package: "swift-syntax")', 'publicHeadersPath: "_packages/kit/Sources/CKit/include"', 'condition: .when(platforms: [.wasi])']) expect(text).toContain(part)
})

test('says why a package can’t be there', async () => {
  const pin = packageOnWeb('Kit', {}, { targets: { Kit: { type: 'binary' } } }), gone: Gone = new Map()
  const report = app({ Kit: 'Kit' }, [pin], 'import Kit\n'), modules = await collect(report, {}, gone)
  expect(() => checkCode(report, config, modules, gone)).toThrow('Kit: kit only has it as a finished program for iPhones\n    App/Main.swift:2')
  await expect(collect(app({ Kit: 'Kit' }, []))).rejects.toThrow('has no version of kit')
  await expect(collect(app({ Other: 'Kit' }, [pin]))).rejects.toThrow('The app uses the package product Other, which isn’t in the package kit')
  const wrong = { ...pin, state: { revision: 'c'.repeat(40) } }
  await expect(collect(app({ Kit: 'Kit' }, [wrong]))).rejects.toThrow('kit couldn’t be downloaded')
  expect(readdirSync(join(folder, 'home/packages')).filter(name => !name.endsWith('.json'))).toHaveLength(1)
})

test('leaves a library to the browser’s own version of it', async () => {
  const modules = await collect(app({ SDWebImageSwiftUI: 'SDWebImageSwiftUI' }, [{ location: webUrl('SDWebImageSwiftUI'), state: { revision: 'd'.repeat(40) } }]))
  expect(modules.map(module => module.name)).toEqual(['WebLibc', 'App'])
})

test('has stand-ins for what an app reports to Firebase', async () => {
  // The address can't be reached, and doesn't have to be.
  const pins = [{ location: webUrl('firebase-ios-sdk'), state: { revision: 'd'.repeat(40) } }], products = { FirebaseAnalytics: 'firebase-ios-sdk', FirebaseCrashlytics: 'firebase-ios-sdk' }
  const names = async (code: string) => {
    const report = app(products, pins, code), modules = await collect(report)
    expect(() => checkCode(report, config, modules)).not.toThrow()
    return modules.filter(module => module.isPretended).map(module => module.name)
  }
  expect(await names('import FirebaseAnalytics\n')).toEqual(['FirebaseAnalytics', 'FirebaseCore', 'FirebaseCrashlytics'])
  expect(await names('import Firebase\n')).toEqual(['FirebaseAnalytics', 'FirebaseCore', 'FirebaseCrashlytics', 'Firebase', 'FirebaseMessaging', 'FirebaseRemoteConfig'])
})

test('has stand-ins for packages in Objective-C, but not for others with their names', async () => {
  const objectiveC = (name: string, target = name) => packageOnWeb(name, { [`Sources/${target}/A.m`]: '', [`Sources/${target}/include/A.h`]: '' }, { targets: { [target]: {} }, products: { [target]: [target] } })
  const built = async (products: Record<string, string>, pins: object[], code: string) => {
    const gone: Gone = new Map(), modules = await collect(app(products, pins, code), {}, gone)
    return { pretended: modules.filter(module => module.isPretended).map(module => module.name).sort(), uses: modules.at(-1)!.uses, gone: [...gone.keys()] }
  }
  expect(await built({ SVProgressHUD: 'SVProgressHUD' }, [objectiveC('SVProgressHUD')], 'import SVProgressHUD\n')).toEqual({ pretended: ['SVProgressHUD'], uses: ['SVProgressHUD'], gone: [] })
  // It has another name as a pod.
  expect(await built({ CoreActionSheetPicker: 'ActionSheetPicker-3.0' }, [objectiveC('ActionSheetPicker-3.0', 'CoreActionSheetPicker')], 'import CoreActionSheetPicker\n'))
    .toMatchObject({ pretended: ['ActionSheetPicker_3_0', 'CoreActionSheetPicker'], gone: [] })
  // A version of it in Swift is built itself.
  const inSwift = packageOnWeb('BEMCheckBox', { 'Sources/BEMCheckBox/A.swift': '' }, { targets: { BEMCheckBox: {} } })
  expect(await built({ BEMCheckBox: 'BEMCheckBox' }, [inSwift], 'import BEMCheckBox\n')).toEqual({ pretended: [], uses: ['BEMCheckBox'], gone: [] })
  const other = objectiveC('Toast-Kit', 'Reachability')
  expect(await built({ Reachability: 'Toast-Kit' }, [other], 'import Reachability\n')).toEqual({ pretended: [], uses: [], gone: ['Reachability'] })
  // One that isn't downloaded at all.
  const pins = [{ location: webUrl('CocoaLumberjack'), state: { revision: 'd'.repeat(40) } }]
  expect((await built({ CocoaLumberjackSwift: 'CocoaLumberjack' }, pins, 'import CocoaLumberjackSwift\n')).pretended).toEqual(['CocoaLumberjack', 'CocoaLumberjackSwift'])
})

test('has a folder for each stand-in', () => {
  for (const all of [...Object.values(standIns), ...Object.values(targetStandIns)]) for (const folder of Object.values(all)) expect(existsSync(join(parts, folder)), folder).toBe(true)
  for (const name of working) expect(ours.has(name) || existsSync(join(parts, name)), name).toBe(true)
  for (const name of ours) if (!name.startsWith('_')) expect(apple.has(name), name).toBe(true)
})

test('reads a manifest as a Mac does', () => {
  expect(asOnMac('#if os(Linux) || canImport(Darwin) // os(Linux)\nlet a = "#if os(macOS)"\n#elseif os(macOS) && !canImport(Glibc)\n#endif'))
    .toBe('#if false || true // os(Linux)\nlet a = "#if os(macOS)"\n#elseif true && !false\n#endif')
  const traits = [{ name: 'default', enabledTraits: ['A'] }, { name: 'A', enabledTraits: ['B'] }, { name: 'B', enabledTraits: ['A'] }, { name: 'C', enabledTraits: [] }]
  expect([...traitsOf({ traits })]).toEqual(['A', 'B'])
  expect([...traitsOf({ traits }, ['C', 'Unknown'])]).toEqual(['C'])
})

test('gives a package the browser’s SQLite for the system’s', () => {
  const files = [write('SQL/module.modulemap', 'module SQL [system] {\n  header "shim.h"\n  header "/usr/include/sqlite3.h"\n  link "sqlite3"\n  export *\n}\n'), write('SQL/shim.h', '#include <sqlite3.h>\n')]
  const made = sqliteFor(join(folder, 'SQL'), files)!
  expect(made.get('include/module.modulemap')).toBe('module SQL {\n  header "shim.h"\n  header "system-sqlite3.h"\n  export *\n}\n')
  expect(made.get('include/system-sqlite3.h')).toBe('#include <sqlite3.h>\n')
  expect(sqliteFor(join(folder, 'SQL'), [write('Z/module.modulemap', 'module Z { link "z" }')])).toBeUndefined()
})

test('answers for an iPhone what C library there is, and names types as the browser has them', () => {
  const line = '#if canImport(Darwin) || canImport(Glibc) && !canImport(wasi_pthread)'
  expect(asOnPhone(line)).toBe('#if true || false && !false')
  expect(asOnPhone('#if compiler(>=6.4.1) || compiler(<6.4) || compiler(>=6.2)')).toBe('#if false || true || compiler(>=6.2)')
  expect(asOnWeb(line)).toBe('#if false || canImport(Glibc) && !canImport(wasi_pthread)')
  expect(asOnPhone('func f(_ a: UnsafeMutablePointer<FILE>) -> Unmanaged<CFString> // Unmanaged<CFString>')).toBe('func f(_ a: OpaquePointer) -> Unmanaged<AnyObject> // Unmanaged<CFString>')
})

test('takes out what only Objective-C allows twice', () => {
  const source = `extension Pay {
    open override var debugDescription: String { "{" }
    class Inner: NSObject { override var description: String { "a" } }
}
class Own: NSObject { override var description: String { "b" } }`
  const lines = withoutDescriptions(source).split('\n')
  expect(lines[1]!.trim()).toBe('')
  expect(lines.toSpliced(1, 1)).toEqual(source.split('\n').toSpliced(1, 1))

  const files = new Map([['A.swift', 'extension Double: Kept {}\n'], ['B.swift', 'public extension CGFloat: Kept {\n  var a: Int { 1 }\n}\nextension CGFloat: Other {}\nextension CGFloat: Kept, Other {}\n']])
  withoutTwins(files)
  expect(files.get('B.swift')!.replace(/[ ]+$/gm, '')).toBe('\n\n\nextension CGFloat: Other {}\nextension CGFloat: Kept, Other {}\n')
  expect(files.get('A.swift')).toBe('extension Double: Kept {}\n')

  const members = new Map([['A.swift', `extension CGFloat {
  func scaled(by a: CGFloat) -> CGFloat {
    self * a
  }
  func own() -> CGFloat { self }
  static func scaled(by a: CGFloat) -> CGFloat { a }
}
extension Double {
  public func scaled(by a: Double) -> Double { self * a }
}
`]])
  withoutTwins(members)
  expect(members.get('A.swift')!.replace(/[ ]+$/gm, '')).toBe(`extension CGFloat {



  func own() -> CGFloat { self }
  static func scaled(by a: CGFloat) -> CGFloat { a }
}
extension Double {
  public func scaled(by a: Double) -> Double { self * a }
}
`)
})

test('changes a line of a well-known package, if it is there', () => {
  const file = '_packages/lottie-ios/Sources/MakeViewProviding.swift'
  expect(edited('lottie-ios', file, 'a(defaultValue: View.init,')).toContain('fatalError')
  expect(edited('lottie-ios', file, 'else')).toBe('else')
  expect(edited('other', file, 'a(defaultValue: View.init,')).toBe('a(defaultValue: View.init,')
  const google = (name: string, code: string) => edited('googlesignin-ios', `_packages/googlesignin-ios/GoogleSignInSwift/Sources/${name}.swift`, code)
  expect(google('GoogleSignInButton', `    ), let dataProvider = CGDataProvider(filename: fontURL.path),
          let newFont = CGFont(dataProvider) else {
            return false
          }
    return CTFontManagerRegisterGraphicsFont(newFont, nil)`)).toBe('    ) else { return false }\n    return CTFontManagerRegisterFontsForURL(fontURL as CFURL, .process, nil)')
  expect(google('GoogleSignInButtonStrings', 'f(key: wideButtonText, text: "No translation")')).toBe('f(key: wideButtonText, text: wideButtonText)')
})

test('has Eureka hear of every change to its rows', () => {
  const watched = edited('eureka', '_packages/eureka/Source/Core/Section.swift', '')
  for (const method of ['add', 'insert', 'removeObject', 'removeObjects', 'remove', 'removeLastObject', 'removeAllObjects', 'replaceObject', 'setArray']) expect(watched).toMatch(new RegExp(`override func ${method}\\(`))
})

test('gives a package that is called like one of Apple’s frameworks another name', async () => {
  const charts = packageOnWeb('Charts', { 'Sources/Charts/A.swift': 'public struct A {}\n', 'Sources/More/B.swift': 'import Charts\n' }, { targets: { Charts: {}, More: { dependencies: [{ byName: ['Charts', null] }] } }, products: { Charts: ['Charts'], More: ['More'] } })
  const modules = await collect(app({ Charts: 'Charts', More: 'Charts' }, [charts], 'import Charts\nimport More\n')), alias = '.unsafeFlags(["-module-alias", "Charts=PackageCharts"])'
  expect(modules.map(module => module.name)).toEqual(['WebLibc', 'PackageCharts', 'More', 'App'])
  for (const module of modules.slice(1)) expect(module.settings).toContain(alias)
  expect(modules.slice(2).map(({ imports, uses }) => ({ imports, uses }))).toEqual([{ imports: ['PackageCharts'], uses: ['PackageCharts'] }, { imports: expect.arrayContaining(['PackageCharts', 'More']), uses: ['PackageCharts', 'More'] }])
})

test('takes plain values for what an app calls objects', () => {
  expect(asOnPhone('set(["a": "x" as NSObject, "b": 1.5 as NSObject, "c": true as NSObject])')).toBe('set(["a": "x" as Any, "b": 1.5 as Any, "c": true as Any])')
  expect(asOnPhone('let all: [String : NSObject] = [:], one = view1 as NSObject')).toBe('let all: [String : Any] = [:], one = view1 as NSObject')
})

test('gives an app that is called like one of Apple’s frameworks another name', async () => {
  const project = app({}, undefined, 'import Contacts\nlet name = Contacts.Person.self\n')
  project.target.settings = { ...project.target.settings, PRODUCT_MODULE_NAME: 'Contacts' }
  const own = (await collect(project)).at(-1)!
  expect(own).toMatchObject({ name: 'AppContacts', isApp: true })
  expect(own.settings).toContain('.unsafeFlags(["-module-alias", "Contacts=AppContacts"])')
  expect(own.imports).not.toContain('Contacts')
})

test('keeps the token of a private package to itself', async () => {
  const token = 'https://ci:glpat-secret@example.com/acme/Kit.git'
  expect([token, 'ssh://git@example.com/Kit', 'git@example.com:acme/Kit.git', 'https://example.com/Kit?token=1', '/disk/a@b/Kit'].map(publicUrl))
    .toEqual(['https://example.com/acme/Kit.git', 'ssh://example.com/Kit', 'git@example.com:acme/Kit.git', 'https://example.com/Kit', '/disk/a@b/Kit'])
  const kit = { ...packageOnWeb('Kit', { 'Sources/Kit/A.swift': '' }, { targets: { Kit: {} } }), location: 'http://ci:glpat-secret@127.0.0.1:1/Kit.git' }
  const report = app({ Kit: 'Kit' }, [kit], 'import Kit\n')
  const error = await collect(report).catch((error: Error) => error.message)
  expect(error).toContain('couldn’t be downloaded from http://127.0.0.1:1/Kit.git')
  expect(error).not.toContain('glpat')
  const packages = [{ identity: 'kit', url: token, revision: 'a'.repeat(40), folder: write('kit/LICENSE', 'Free').slice(0, -8) }]
  expect(reportFor({ name: 'App', report, config, simulated: [], lost: [], bytes: 1, wasm: new Uint8Array(1), fast: true, packages })).toContain('[kit](https://example.com/acme/Kit.git)')
  for (const place of ['checkouts/swift-syntax/LICENSE.txt', 'checkouts/JavaScriptKit/LICENSE', 'frameworks/NOTICE', 'frameworks/LICENSE', 'wasi/LICENSE-MIT']) write(place)
  const text = notices(join(folder, 'frameworks'), join(folder, 'checkouts'), join(folder, 'wasi'), packages)
  expect(text).toContain('kit, a package the app uses (https://example.com/acme/Kit.git)')
  expect(text).not.toContain('glpat')
})

test('leaves the repository alone that a hook builds the demo for', async () => {
  const kit = packageOnWeb('Kit', { 'Sources/Kit/A.swift': '' }, { targets: { Kit: {} } }), report = app({ Kit: 'Kit' }, [kit], 'import Kit\n')
  const mine = join(folder, 'App')
  git(mine, 'init', '--quiet')
  git(mine, 'add', '-A')
  git(mine, 'commit', '--quiet', '-m', 'Mine')
  const before = git(mine, 'status', '--short', '--branch') + git(mine, 'rev-parse', 'HEAD')
  vi.stubEnv('GIT_DIR', join(mine, '.git'))
  vi.stubEnv('GIT_INDEX_FILE', join(mine, '.git/index'))
  const modules = await collect(report)
  vi.stubEnv('GIT_DIR', undefined)
  vi.stubEnv('GIT_INDEX_FILE', undefined)
  expect(modules.map(module => module.name)).toContain('Kit')
  expect(git(mine, 'status', '--short', '--branch') + git(mine, 'rev-parse', 'HEAD')).toBe(before)
})

test('takes nothing of this computer into a demo, and says what a package keeps elsewhere', async () => {
  write('private/id_rsa', 'KEY')
  const files = { 'Sources/Kit/A.swift': '', 'Sources/Kit/Data/real.json': '{}', 'Sources/Kit/Data/film.mov': 'version https://git-lfs.github.com/spec/v1\noid sha256:1\nsize 9\n' }
  mkdirSync(join(folder, 'web/Kit.git/Sources/Kit/Data'), { recursive: true })
  symlinkSync(join(folder, 'private'), join(folder, 'web/Kit.git/Sources/Kit/Data/keys'))
  symlinkSync('../../../../../private/id_rsa', join(folder, 'web/Kit.git/LICENSE'))
  symlinkSync('real.json', join(folder, 'web/Kit.git/Sources/Kit/Data/same.json'))
  const kit = packageOnWeb('Kit', files, { targets: { Kit: { resources: [{ path: 'Data', rule: { copy: {} } }] } } })
  const module = (await collect(app({ Kit: 'Kit' }, [kit], 'import Kit\n')))[1]!
  expect([...module.files.keys()].map(name => name.slice(26))).toEqual(['A.swift', 'Data/real.json', 'Data/same.json'])
  expect(module.lost).toEqual(['`_packages/kit/Sources/Kit/Data/film.mov` is missing: the package keeps it in Git LFS, which isn’t downloaded.'])
  expect(existsSync(join(module.from!.folder, 'LICENSE'))).toBe(false)
  const out = packageOnWeb('Out', { 'A.swift': '' }, { targets: { Out: { path: '../../private' } } })
  await expect(collect(app({ Out: 'Out' }, [out], 'import Out\n'))).rejects.toThrow('out says that the files of Out are outside the package, at ../../private')
})

test('takes a package’s translations and xibs, and says which of its files nothing can compile', async () => {
  const xib = '<document targetRuntime="iOS.CocoaTouch"><objects><view id="a" customClass="Card" customModuleProvider="target"/></objects></document>'
  const kit = packageOnWeb('Kit', {
    'Sources/Kit/A.swift': 'import UIKit\npublic final class Card: UIView {}\n', 'Sources/Kit/Texts/en.lproj/Kit.strings': '', 'Sources/Kit/Some.bundle/en.lproj/No.strings': '', 'Sources/Kit/Old.xib': '', 'Sources/Kit/Texts/Base.lproj/Card.xib': xib, 'Sources/Kit/Row.xib': xib, 'Sources/Kit/Broken.xcdatamodeld/One.xcdatamodel/contents': '',
    'Sources/Kit/Data/Model.xcdatamodeld/One.xcdatamodel/contents': '<?xml version="1.0"?><model type="com.apple.IDECoreDataModeler.DataModel"><entity name="Item" representedClassName=".Item" codeGenerationType="class"><attribute name="name" optional="YES" attributeType="String"/></entity></model>',
  }, { targets: { Kit: {} } })
  const module = (await collect(app({ Kit: 'Kit' }, [kit], 'import Kit\n')))[1]!, at = '_packages/kit/Sources/Kit/'
  const nib = '{"version":1,"setup":["Kit._InterfaceSetup_Kit"],"objects":[{"id":"a","is":"view","class":"Kit.Card"}]}'
  expect(String(module.files.get(`${at}Row.nib`))).toBe(nib)
  expect(String(module.files.get(`${at}Texts/Base.lproj/Card.nib`))).toBe(nib)
  expect(module.resources).toEqual([...[`${at}Old.xib`, `${at}Row.nib`, `${at}Texts/Base.lproj`, `${at}Texts/en.lproj`].map(path => `.process("${path}")`), '.copy("MobileOnWeb/CoreData/Model.momd")'])
  expect(module.lost).toEqual([expect.stringMatching(/^The data model `_packages\/kit\/Sources\/Kit\/Broken\.xcdatamodeld` is missing: One\.xcdatamodel\/contents/), `What is in \`${at}Old.xib\` is missing: line 1: not one element.`])
  // Its data model is code now, and the site only has what says whose it is.
  expect(module.files.get('MobileOnWeb/CoreData/Model.momd/One.mom')).toBe('Kit')
  expect(module.files.get('MobileOnWeb/CoreData/Model.swift')).toContain('nonisolated public class Item: NSManagedObject')
  expect([...module.files.keys()].filter(name => name.includes('xcdatamodel'))).toEqual([])
})

test('leaves out a package that is only for the Mac, and tells of one that code can do without', async () => {
  const pay = packageOnWeb('Pay', { 'Package.txt': '' }, { targets: { Pay: { type: 'binary' } } })
  const gone: Gone = new Map(), report = app({ Pay: 'Pay', HotKey: 'HotKey' }, [pay], '#if canImport(Pay)\nimport Pay\n#endif\n#if os(macOS)\nimport HotKey\n#endif\n',
    'F = {isa = PBXFrameworksBuildPhase; files = (B1, B2); }; B1 = {isa = PBXBuildFile; productRef = DPay; }; B2 = {isa = PBXBuildFile; platformFilters = (macos, ); productRef = DHotKey; };')
  expect(report.target.products).toEqual(['Pay'])
  checkCode(report, config, await collect(report, {}, gone), gone)
  expect(notThere(gone)).toEqual(['`Pay` isn’t in the demo: pay only has it as a finished program for iPhones. Code that asks for it with `#if canImport` is left out.'])
})

test('turns on in a package what any of the others asks for', async () => {
  const core = packageOnWeb('Core', { 'Sources/Core/A.swift': '' }, { targets: { Core: {} }, traits: ['Fast', 'Odd'].map(name => ({ name, enabledTraits: [] })) })
  const kit = packageOnWeb('Kit', { 'Sources/Kit/A.swift': '' }, {
    needs: [{ url: webUrl('Core'), traits: ['Fast', { name: 'Odd', condition: { traits: ['Never'] } }] }], traits: [{ name: 'Never', enabledTraits: [] }], targets: { Kit: { dependencies: [{ product: ['Core', 'Core', null, null] }] } },
  })
  const modules = await collect(app({ Core: 'Core', Kit: 'Kit' }, [core, kit], 'import Core\nimport Kit\n'))
  expect(modules.map(module => module.name)).toEqual(['WebLibc', 'Core', 'Kit', 'App'])
  expect(modules[1]!.settings).toEqual(['.swiftLanguageMode(.v5)', '.define("Fast")'])
})

test('finds a module with a dash in its name under what Swift calls it', async () => {
  const kit = packageOnWeb('Kit', { 'Sources/Swift-Kit/A.swift': '' }, { targets: { 'Swift-Kit': {} }, products: { Kit: ['Swift-Kit'] } })
  const report = app({ Kit: 'Kit' }, [kit], 'import Swift_Kit\n')
  expect(report.missing).toMatchObject([{ module: 'Swift_Kit' }])
  checkCode(report, config, await collect(report))
})

test('says which pictures of a package another one takes the place of', () => {
  const catalog = (place: string, sets: Record<string, string>) => Object.entries(sets).forEach(([name, text]) => write(`staged/${place}/Media.xcassets/${name}/Contents.json`, text))
  catalog('3-app', { 'close.imageset': 'a', 'same.colorset': 's', Icons: '{"properties":{"provides-namespace":true}}', 'Icons/star.imageset': '1' })
  catalog('1-web/Popup', { 'close.imageset': 'b', 'same.colorset': 's', 'star.imageset': '2', 'own.dataset': 'x' })
  catalog('1-web/Zoom', { 'own.dataset': 'y' })
  expect(takenNames(join(folder, 'staged'), [{ name: 'Popup' }, { name: 'Zoom' }])).toEqual(['close.imageset', 'own.dataset'].map(name => `\`${name}\` of Popup is missing: there is another one with that name.`))
})

test('names the file when the versions can’t be read', () => {
  expect(() => pinsIn(write('Package.resolved', '{\n<<<<<<< HEAD\n'))).toThrow(/Package\.resolved can’t be read: .*Open the project in Xcode once/s)
})

test('has a WebSocket package use the browser’s sockets', () => {
  const line = '        if #available(macOS 10.15, iOS 13.0, watchOS 6.0, tvOS 13.0, *), !useCustomEngine {'
  expect(edited('starscream', '/a/Sources/Starscream/WebSocket.swift', line)).toBe(line.replace(', !useCustomEngine', ''))
})

test('takes a package’s Core ML models, but leaves those it only copies', async () => {
  const area = model({ inputs: [[double, 'area']], outputs: [[double, 'price']] }).toString('latin1')
  const kit = packageOnWeb('Kit', {
    'Sources/Kit/A.swift': 'import CoreML\n', 'Sources/Kit/Models/House.mlmodel': area, 'Sources/Kit/Raw/Kept.mlmodel': area, 'Sources/Kit/Raw/Done.mlmodelc/metadata.json': '[]',
  }, { targets: { Kit: { resources: [{ path: 'Models', rule: { process: {} } }, { path: 'Raw', rule: { copy: {} } }] } } })
  const module = (await collect(app({ Kit: 'Kit' }, [kit], 'import Kit\n'))).find(one => one.name === 'Kit')!, at = '_packages/kit/Sources/Kit/'
  expect([...module.files.keys()].filter(name => !/\.swift$/.test(name)).sort()).toEqual(['MobileOnWeb/CoreML/House.mlmodelc/model.json', `${at}Raw/Done.mlmodelc/metadata.json`, `${at}Raw/Kept.mlmodel`])
  expect(module.files.get('MobileOnWeb/CoreML/House.swift')).toContain('Bundle.module')
  expect(module.resources).toEqual([`.copy("${at}Raw")`, '.copy("MobileOnWeb/CoreML/House.mlmodelc")'])
  expect(module.lost!.map(line => line.slice(0, 65))).toEqual([expect.stringContaining('House.mlmodel'), expect.stringContaining('Done.mlmodelc')])
})

test('refuses a package from the web with files outside of it', async () => {
  const settings = (path: string) => [{ tool: 'c', kind: { headerSearchPath: { _0: path } } }]
  for (const [index, more] of [{ publicHeadersPath: '../../../out' }, { settings: settings('../../../out') }, { settings: settings('/out') }, { resources: [{ path: '../../../out', rule: { copy: {} } }] }].entries()) {
    const name = `Kit${index}`, pin = packageOnWeb(name, { [`Sources/${name}/a.c`]: 'int a;' }, { targets: { [name]: more } })
    await expect(collect(app({ [name]: name }, [pin]))).rejects.toThrow(`kit${index} says that the files of ${name} are outside the package, at `)
  }
  const near = packageOnWeb('Near', { 'Sources/Near/a.c': 'int a;', 'include/a.h': 'extern int a;' }, { targets: { Near: { settings: settings('../../include') } } })
  await expect(collect(app({ Near: 'Near' }, [near]))).resolves.toBeDefined()
})
