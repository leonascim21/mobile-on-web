import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { sync } from '../src/build.ts'
import { explain, problemsIn } from '../src/diagnostics.ts'
import { withDelegatesThatCanBeMade } from '../src/generate/delegates.ts'
import { bringConversions, bringCoreText, modulesFor } from '../src/generate/modules.ts'
import { importsOf, placeOf } from '../src/generate/modules.ts'
import { manifest, settingsFromPackage, settingsFromXcode, traitsFor, usesRounded } from '../src/generate/package.ts'
import { asOnPhone } from '../src/generate/source.ts'
import { overflowsIn, widen } from '../src/generate/wide.ts'
import { describe, inspect } from '../src/inspect.ts'

test('compiles the code an iPhone would', () => {
  const same = (source: string) => expect(asOnPhone(source)).toBe(source)
  expect(asOnPhone('#if os(iOS) && DEBUG // os(iOS)\n#elseif os(macOS)')).toBe('#if true && DEBUG // os(iOS)\n#elseif os(macOS)')
  expect(asOnPhone('#if !targetEnvironment(simulator)')).toBe('#if !true')
  expect(asOnPhone('#if canImport(Foundation) && !os(WASI)')).toBe('#if canImport(Foundation) && !false')
  expect(asOnPhone('internal import FoundationEssentials')).toBe('internal import Foundation')
  expect(asOnPhone('let f = Darwin.open(path) // Darwin.open')).toBe('let f = Foundation.open(path) // Darwin.open\nimport Foundation\n')
  expect(asOnPhone('import SwiftUI\nlet code = (error as NSError).code')).toBe('import SwiftUI\nlet code = (error as NSError).code\nimport Foundation\n')
  same('import Foundation\nlet code = (error as NSError).code')
  same('import UIKit // as NSError')
  same('import func Darwin.open\nlet f = Darwin.open(path)')
  expect(asOnPhone('#if compiler(>=6.4) && swift(>=6.4)\n#elseif compiler(<6.4.1)\n#elseif compiler(>=6.2)')).toBe('#if false && swift(>=6.4)\n#elseif true\n#elseif compiler(>=6.2)')
  expect(asOnPhone('@preconcurrency import CoreImage.CIFilterBuiltins\nimport struct CoreGraphics.CGRect // import A.B')).toBe('@preconcurrency import CoreImage\nimport struct CoreGraphics.CGRect // import A.B')
  expect(asOnPhone('let e = FoundationEssentials.URL("FoundationEssentials.URL")')).toBe('let e = Foundation.URL("FoundationEssentials.URL")')
  expect(asOnPhone('Double(s >> 11) / Double(1 << 53), UInt64( 3 << 31 )')).toBe('Double(s >> 11) / Double(Int64(1) << 53), UInt64( Int64(3) << 31 )')
  expect(asOnPhone('Double((1 << 53) - 1)')).toBe('Double((Int64(1) << 53) - 1)')
  same('Double(1 << 30) + f(1 << 40) // Double(1 << 53)')
  expect(asOnPhone('@IBDesignable class A {\n@objc (b) func c() {} }')).toBe('              class A {\n          func c() {} }')
  // What a storyboard fills in stays, for the compiler to refuse.
  same('@IBOutlet weak var a: UILabel!')
  expect(asOnPhone('a(#keyPath(Player.item.isReady), #keyPath(CALayer.isHidden), #keyPath(own), "#keyPath(A.b)")')).toBe('a("item.isReady", "hidden", "own", "#keyPath(A.b)")')
  same('#if os(WASI)')
  same('let text = """\n#if os(iOS)\n"""')
  same('if #available(iOS 26, *) { os(iOS) }')
})

test('lets the system make an app’s delegates', () => {
  const files = new Map([['App.swift', `// class A: UIResponder, UIApplicationDelegate {
@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {}
public final class Done: NSObject, UIApplicationDelegate {}
@main open class Other: NSObject, AppDelegateType {}
class Plain: NSObject {}
`], ['Scene.swift', `protocol AppDelegateType: UIApplicationDelegate {}
class SceneDelegate: UIResponder {
}
extension SceneDelegate: UIWindowSceneDelegate {}
class Base: UIResponder, UIWindowSceneDelegate {
  override init() { super.init() }
}
class Below: Base {}
class Bare: UIResponder, UISceneDelegate {}
class Lower: Bare {}
`]])
  withDelegatesThatCanBeMade(files)
  expect(files.get('App.swift')).toBe(`// class A: UIResponder, UIApplicationDelegate {
@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}
public final class Done: NSObject, UIApplicationDelegate {}
@main public final class Other: NSObject, AppDelegateType {}
class Plain: NSObject {}
`)
  expect(files.get('Scene.swift')).toBe(`protocol AppDelegateType: UIApplicationDelegate {}
final class SceneDelegate: UIResponder {
}
extension SceneDelegate: UIWindowSceneDelegate {}
class Base: UIResponder, UIWindowSceneDelegate {
  required init() { super.init() }
}
class Below: Base {}
class Bare: UIResponder, UISceneDelegate { required override init() { super.init() };}
class Lower: Bare {}
`)
})

test('hands UIKit methods without Objective-C', () => {
  expect(asOnPhone(`final class Pad: UIView {
  lazy var button = { b.addTarget(self, action: #selector(tapped), for: .touchUpInside) }()
  struct Inner { let a = 1 }
  func start() { if ready { link(selector: #selector(self.tick(_:))) } }
  @objc private func tapped() { say("#selector(tapped) @objc") } // @objc
  @objc(go:) func tick(_ l: CADisplayLink) {}
}
extension Outer.Hands { func b() { add(#selector(pan(_:with:)), #selector(UIResponder.resignFirstResponder)) } }`)).toBe(`final class Pad: UIView {
  lazy var button = { b.addTarget(self, action: Selector("tapped", Pad.tapped), for: .touchUpInside) }()
  struct Inner { let a = 1 }
  func start() { if ready { link(selector: Selector("tick:", Pad.tick(_:))) } }
        private func tapped() { say("#selector(tapped) @objc") } // @objc
             func tick(_ l: CADisplayLink) {}
}
extension Outer.Hands { func b() { add(Selector("pan:with:", Outer.Hands.pan(_:with:)), Selector("resignFirstResponder", UIResponder.resignFirstResponder)) } }`)
  // What needs the real thing is left for the compiler to point at.
  for (const source of ['@objc protocol A { @objc optional func b() }', 'let a = #selector(getter: B.c)']) expect(asOnPhone(source)).toBe(source)
})

test('works from a folder with a space in its name', async () => {
  const root = new URL('..', import.meta.url).pathname, folder = join(mkdtempSync(join(tmpdir(), 'mobile-on-web-')), 'my tools')
  for (const name of ['src', 'shims', 'patches', 'runtime.lock.json', 'package.json']) cpSync(join(root, name), join(folder, name), { recursive: true })
  const { modulesFor } = await import(/* @vite-ignore */ pathToFileURL(join(folder, 'src/generate/modules.ts')).href)
  const modules = await modulesFor(inspect(join(root, 'fixtures/WebParts')), new Map(), 'not needed')
  expect(modules.map((module: { name: string }) => module.name)).toEqual(['WebLibc', 'Parts'])
  rmSync(join(folder, '..'), { recursive: true })
})

test('reads imports, and not from comments or texts', () => {
  expect(importsOf(['// import A\nimport B\n@testable import C', 'let x = "\nimport D"\n', new Uint8Array()])).toEqual(['B', 'C', 'D'])
  expect(importsOf(['let x = """\nimport A\n"""\npublic import struct E.F'])).toEqual(['E'])
})

test('turns on extra framework parts only for apps that name them', () => {
  expect(traitsFor(['let a = 1'])).toEqual([])
  expect(traitsFor(['@FetchRequest var a', 'let price: Decimal'])).toEqual(['CoreData', 'DecimalFormatting'])
})

test('knows the rounded design from rounding', () => {
  for (const code of ['.font(.system(size: 17, design: .rounded))', 'view.fontDesign(.rounded)', 'descriptor.withDesign(.rounded)', 'Gauge(value: 1) {}']) expect(usesRounded(['', code]), code).toBe(true)
  expect(usesRounded(['let a = b.rounded(), c = b.rounded(.up)', '.textFieldStyle(.roundedBorder)', 'RoundedRectangle(cornerRadius: 1)'])).toBe(false)
})

test('carries over Xcode’s Swift settings', () => {
  expect(settingsFromXcode({
    SWIFT_VERSION: '6.0', SWIFT_APPROACHABLE_CONCURRENCY: 'YES', SWIFT_DEFAULT_ACTOR_ISOLATION: 'MainActor',
    SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'DEBUG $(inherited)', SWIFT_UPCOMING_FEATURE_EXISTENTIAL_ANY: 'YES', SWIFT_UPCOMING_FEATURE_MEMBER_IMPORT_VISIBILITY: 'YES',
  })).toEqual([
    '.swiftLanguageMode(.v6)', '.enableUpcomingFeature("InferIsolatedConformances")', '.enableUpcomingFeature("NonisolatedNonsendingByDefault")',
    '.enableUpcomingFeature("ExistentialAny")', '.defaultIsolation(MainActor.self)', '.define("DEBUG")',
  ])
  expect(settingsFromXcode({})).toEqual(['.swiftLanguageMode(.v5)'])
  expect(settingsFromXcode({ SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'DEBUG', OTHER_SWIFT_FLAGS: '-D DEMO "-DTWO" -DDEBUG -Xcc -DFOR_C -Xfrontend -Done-more' }).slice(1))
    .toEqual(['.define("DEBUG")', '.define("DEMO")', '.define("TWO")'])
})

test('carries over a package’s own settings for a debug iOS build', () => {
  const define = (name: string, condition?: object) => ({ tool: 'swift', kind: { define: { _0: name } }, condition })
  expect(settingsFromPackage([
    define('ALWAYS'), define('IOS', { platformNames: ['ios'] }), define('MAC', { platformNames: ['macos'] }), define('SHIP', { config: 'release' }),
    { tool: 'swift', kind: { unsafeFlags: { _0: ['-O'] } } },
  ], 6, null)).toEqual(['.swiftLanguageMode(.v6)', '.define("ALWAYS")', '.define("IOS")'])
  expect(settingsFromPackage([], 5, ['5', '6'])).toEqual(['.swiftLanguageMode(.v6)'])
})

test('brings a stand-in for a framework that needs what a browser hasn’t got', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')), names = ['CoreBluetooth', 'GameController', 'MessageUI', 'MetricKit', 'VisionKit']
  cpSync(new URL('../fixtures/WebParts', import.meta.url).pathname, folder, { recursive: true })
  writeFileSync(join(folder, 'Parts/Extra.swift'), '@preconcurrency import CoreBluetooth\nimport GameController\nimport MessageUI\nimport MetricKit\nimport VisionKit\n')
  const report = inspect(folder)
  expect(report.missing).toEqual([])
  expect(describe(report)).toContain(`Simulated, because a browser can’t do it: ${names.join(', ')}\n`)
  const modules = await modulesFor(report, new Map(), 'not needed')
  expect(modules.map(module => module.name)).toEqual([...names, 'WebLibc', 'Parts'])

  const text = manifest(modules, { frameworks: '/web', enabled: [], javaScriptKit: '1' })
  const target = (name: string) => text.slice(text.indexOf(`name: "${name}",\n            dependencies`)).split('\n        .')[0]!
  expect(target('VisionKit')).toContain('.product(name: "Vision", package: "Shadows"')
  expect(target('GameController')).toContain('.product(name: "CoreHaptics", package: "SwiftUIWeb")')
  expect(target('Parts')).toContain('"MessageUI"')
  for (const name of names) expect(target(name)).toContain('.swiftLanguageMode(.v6)')
  rmSync(folder, { recursive: true })
})

test('writes a package that links what the code imports', () => {
  const module = { settings: [], resources: [] }
  const text = manifest([
    { ...module, name: 'Kit', imports: ['Foundation'] },
    { ...module, name: 'App', isApp: true, imports: ['Charts', 'Kit', 'Observation'], settings: ['.define("DEBUG")'] },
  ], { frameworks: '/web', enabled: ['CoreData'], javaScriptKit: '1.2.3' })
  expect(text).toContain('.package(name: "SwiftUIWeb", path: "/web", traits: ["CoreData"])')
  expect(text).toContain('.package(name: "UIKitWeb", path: "/web/Packages/UIKitWeb"),')
  expect(text).toContain('exact: "1.2.3"')
  // SwiftPM refuses translated resources without it.
  expect(text).toContain('name: "Demo",\n    defaultLocalization: "en",')
  expect(manifest([{ ...module, name: 'App', isApp: true, imports: [], defaultLocalization: 'de' }], { frameworks: '/web', enabled: [], javaScriptKit: '1' })).toContain('defaultLocalization: "de"')
  const app = text.slice(text.indexOf('.executableTarget('))
  expect(app).toContain('.product(name: "Charts", package: "SwiftUIWeb")')
  expect(app).toContain('"Kit"')
  expect(app).not.toContain('Observation')
  expect(app).toContain('swiftSettings: [.define("DEBUG")]')
})

test('says where in the app the compiler found a problem', () => {
  const root = '/home/me/.mobile-on-web/builds/App-1/package/Sources'
  const output = [
    `${root}/App/${placeOf('/p/App/Home.swift', '/p')}:12:5: \u001b[1;31merror: \u001b[1;39mtype 'X' has no member 'y'\u001b[0;0m`,
    `${root}/App/App/Home.swift:12:5: error: type 'X' has no member 'y'`,
    `${root}/Kit/${placeOf('/Kit/Sources/Kit/A.swift', '/p')}:3:1: error: no such module 'Z'`,
    `${root}/App/App/Home.swift:2:1: warning: never mind`,
  ].join('\n')
  expect(problemsIn(output)).toEqual([
    { file: '../Kit/Sources/Kit/A.swift', line: 3, column: 1, message: 'no such module \'Z\'' },
    { file: 'App/Home.swift', line: 12, column: 5, message: 'type \'X\' has no member \'y\'' },
  ])
  expect(explain(output)).toContain('App/Home.swift:12:5')
  const at = '/b/package/Sources/App/App/Post.swift'
  expect(problemsIn(`Stack dump:\n4.\tWhile type-checking extension of Post (at ${at}:5:1)\n5.\tWhile type-checking expression at [${at}:6:24 - line:44:72] RangeText="Post("\n`)).toEqual([
    { file: 'App/Post.swift', line: 6, column: 24, message: expect.stringContaining('compiler crashes') },
  ])
  expect(explain('wasm-ld: error: a.o: undefined symbol: flock\n')).toContain('C functions a browser doesn’t have: flock')
})

test('leaves unchanged files alone, so they aren’t compiled again', () => {
  const folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  sync(folder, new Map([['a/same.swift', 'one'], ['a/gone.swift', 'two'], ['b.swift', 'three']]))
  utimesSync(join(folder, 'a/same.swift'), 1, 1)
  sync(folder, new Map([['a/same.swift', 'one'], ['b.swift', 'four']]))
  expect(statSync(join(folder, 'a/same.swift')).mtimeMs).toBe(1000)
  expect(existsSync(join(folder, 'a/gone.swift'))).toBe(false)
  expect(readFileSync(join(folder, 'b.swift'), 'utf8')).toBe('four')
  rmSync(folder, { recursive: true })
})

test('says why a large number doesn’t fit', () => {
  const at = '/builds/A/package/Sources/Demo/Demo/Dice.swift'
  expect(problemsIn(`${at}:3:9: error: integer literal '2654435761' overflows when stored into 'Int'`)).toEqual([
    { file: 'Demo/Dice.swift', line: 3, column: 9, message: "integer literal '2654435761' overflows when stored into 'Int': in a browser an Int has 32 bits, not 64. Int64 holds this" },
  ])
})

test('brings Core Text to the modules that use it', () => {
  const module = (text: string) => ({ name: 'Demo', imports: ['UIKit'], resources: [], settings: [], files: new Map<string, string | Uint8Array>([['A.swift', text]]) })
  const uses = module('import UIKit\nlet font = CTFontCreateWithName("Menlo" as CFString, 12, nil)\n')
  bringCoreText(uses)
  expect(uses.imports).toEqual(['CoreText', 'UIKit'])
  expect(uses.files.get('MobileOnWeb/CoreText.swift')).toBe('@_exported import CoreText\n')
  const mentions = module('import UIKit\n// CTFont is not needed\nstruct CTA {}\n')
  bringCoreText(mentions)
  expect(mentions.imports).toEqual(['UIKit'])
})

test('does a calculation in 64 bits where the compiler says a number is too big for an Int', () => {
  const at = '/builds/A/package/Sources/Demo/Demo/Dice.swift'
  expect(overflowsIn([
    `${at}:3:9: error: integer literal '2654435761' overflows when stored into 'Int'`,
    `\u001b[1m${at}:4:33: error: arithmetic operation '31536000 * 1000' (on type 'Int') results in an overflow\u001b[0m`,
    `${at}:5:1: error: cannot find 'x' in scope`,
  ].join('\n'))).toEqual(new Map([['Demo/Demo/Dice.swift', [{ line: 3, column: 9, type: 'Int' }, { line: 4, column: 33, type: 'Int' }]]]))

  /** Widens the code around the first place of `mark`, as the compiler would point at it. */
  const wide = (code: string, mark: string, type = 'Int') => {
    const before = code.slice(0, code.indexOf(mark)).split('\n')
    return widen(code, [{ line: before.length, column: Buffer.byteLength(before.at(-1)!) + 1, type }])
  }
  const same = (code: string, mark: string, text: string) => expect(wide(code, mark)).toEqual({ text, cut: [] })
  same('UInt64(truncatingIfNeeded: seed &* 2654435761 &+ 97)', '2654', 'UInt64(truncatingIfNeeded: Int64(seed) &* 2654435761 &+ 97)')
  same('"é"; Double((n &* 2654435761) % 1000) / 1000', '2654', '"é"; Double((Int64(n) &* 2654435761) % 1000) / 1000')
  same('return (a.b(c)[2] &* 2654435761) % 100', '2654', 'return Int(clamping: (Int64(a.b(c)[2]) &* 2654435761) % 100)')
  same('x = (a + b * 2) &* 2654435761 >> 4\nfoo()', '2654', 'x = Int(truncatingIfNeeded: (Int64(a) + Int64(b) * 2) &* 2654435761 >> 4)\nfoo()')
  same('if seed > 3_000_000_000 { return 1 }', '3_', 'if Int64(seed) > Int64(3_000_000_000) { return 1 }')
  same('guard 3_000_000_000 < a.count * 2, b else { }', '3_', 'guard Int64(3_000_000_000) < Int64(a.count) * 2, b else { }')

  // What stays an Int can't be that big: a limit is as high as it can be, a hash keeps its low bits.
  expect(wide('let year = 60 * 60 * 24 * 365 * 1000\nlet b = 1', '* 1000')).toEqual({ text: 'let year = Int(clamping: Int64(60) * 60 * 24 * 365 * 1000)\nlet b = 1', cut: [1] })
  expect(wide('let least = -3_000_000_000', '-3')).toEqual({ text: 'let least = Int(clamping: Int64(-3_000_000_000))', cut: [1] })
  expect(wide('items.map { $0 &* 2654435761 }.first', '2654')).toEqual({ text: 'items.map { Int(truncatingIfNeeded: Int64($0) &* 2654435761) }.first', cut: [1] })
  expect(wide('let most = 5_000_000_000', '5_', 'UInt')).toEqual({ text: 'let most = UInt(clamping: UInt64(5_000_000_000))', cut: [1] })
  // An enum's case needs a plain number, so that one is for the compiler to refuse.
  expect(wide('case big = 3000000000', '3000')).toBeUndefined()
})

test('gives a module conversions to Int that don’t crash on big numbers, if it converts any', () => {
  const module = (text: string) => ({ name: 'Demo', imports: [], resources: [], settings: [], files: new Map<string, string | Uint8Array>([['A.swift', text]]) })
  const converts = module('let ms = Int(date.timeIntervalSince1970 * 1000)')
  bringConversions(converts)
  expect(converts.imports).toEqual(['Foundation'])
  expect(converts.files.get('MobileOnWeb/Int.swift')).toContain('extension Int')
  for (const text of ['let a: Int = 1 // Int(2)', 'let b = UInt(2)', 'let c = Int8(2)']) {
    const other = module(text)
    bringConversions(other)
    expect(other.files.size).toBe(1)
  }
})
