import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { sync } from '../src/build.ts'
import { explain, problemsIn } from '../src/diagnostics.ts'
import { withCellsThatCanBeMade, withEmptyLayers, withObjectsOnMain, withoutTwins } from '../src/generate/edits.ts'
import { withDelegatesThatCanBeMade } from '../src/generate/delegates.ts'
import { withOverridesInClasses } from '../src/generate/extensions.ts'
import { withOptionalRequirements } from '../src/generate/optional.ts'
import { bringConversions, bringMore, modulesFor } from '../src/generate/modules.ts'
import { importsOf, placeOf } from '../src/generate/modules.ts'
import { bringTexts } from '../src/generate/texts.ts'
import { manifest, settingsFromPackage, settingsFromXcode, traitsFor, usesRounded } from '../src/generate/package.ts'
import { withErrors } from '../src/generate/errors.ts'
import { asOnPhone, withoutOutlets } from '../src/generate/source.ts'
import { overflowsIn, widen } from '../src/generate/wide.ts'
import { describe, inspect } from '../src/inspect.ts'

test('finds the NSError in a Swift error', () => {
  const same = (source: string) => expect(withErrors(source)).toBe(source)
  expect(withErrors('do { try a() } catch let error as NSError {\n  b(error)\n}')).toBe('do { try a() } catch let error { let error = error as NSError;\n  b(error)\n}')
  expect(withErrors('catch let e as NSError where e.code == 1\n  || e.code == 2 {')).toBe('catch let e where ({ (e: NSError) -> Bool in e.code == 1\n  || e.code == 2 }(e as NSError)) { let e = e as NSError;')
  expect(withErrors('catch let error as NSError {\n  let error = A(error)\n}')).toBe('catch let error { let error = error as NSError; do {\n  let error = A(error)\n} }')
  expect(withErrors('catch _ as NSError {}')).toBe('catch _ {}')
  expect(withErrors('if let e = error as? NSError {}\nlet code = (error as? NSError)?.code, all = a as! NSError')).toBe('if let e = error as? any Swift.Error as NSError? {}\nlet code = (error as? any Swift.Error as NSError?)?.code, all = a as! any Swift.Error as NSError')
  expect(withErrors('switch a {\ncase .failure(let e as NSError):\n  b(e)\ndefault: break\n}')).toBe('switch a {\ncase .failure(let e as any Swift.Error): let e = e as NSError;\n  b(e)\ndefault: break\n}')
  expect(withErrors('switch a {\ncase let .b(e as NSError) where e.code == 1: return 1\n}')).toBe('switch a {\ncase let .b(e as any Swift.Error) where ({ (e: NSError) -> Bool in e.code == 1 }(e as NSError)): let e = e as NSError; return 1\n}')
  // `nil` and what is no error at all aren't taken for one.
  expect(withErrors('switch (a, b) {\ncase (_, let e as NSError): c(e)\ncase (let d?, nil): c(d)\ndefault: break\n}')).toContain('case (_, let e as any Swift.Error): let e = e as NSError; c(e)')
  // Only one expression can be there.
  expect(withErrors('let code = switch a { case .b(let e as NSError): e.code; default: 0 }')).toBe('let code = switch a { case .b(let e as any Swift.Error): (e as NSError).code; default: 0 }')
  expect(withErrors('a.map { switch $0 { case .b(let e as NSError): f(e: e, c ? e : nil); default: nil } }')).toContain('f(e: (e as NSError), c ? (e as NSError) : nil)')
  expect(withErrors('a { b in switch b {\ncase .b(let e as NSError):\n  c(e)\n  d(e)\ndefault: break } }')).toContain(': let e = e as NSError;\n  c(e)\n  d(e)\n')
  // What was declared again has to have room, and where there is none, nothing is changed.
  for (const line of ['let (a, e) = (1, e.code)', 'let a = 1,\n  e = e.code', 'func e(_ a: Int) {}', 'guard case let .some(e) = b else { return }']) {
    expect(withErrors(`catch let e as NSError {\n  ${line}\n}`)).toBe(`catch let e { let e = e as NSError; do {\n  ${line}\n} }`)
    expect(withErrors(`switch a {\ncase .b(let e as NSError):\n  ${line}\n@unknown default: c()\n}`)).toBe(`switch a {\ncase .b(let e as any Swift.Error): let e = e as NSError; do {\n  ${line} }\n@unknown default: c()\n}`)
  }
  expect(withErrors('catch let e as NSError { let code = e.code }')).toBe('catch let e { let e = e as NSError; let code = e.code }')
  // What an `if` declares is for its own braces, and it can be the value. In a function without a result nothing is.
  expect(withErrors('func t(_ e: Error) -> Int { switch e { case let error as NSError: if let n = error.userInfo["n"] as? Int { n } else { error.code } } }'))
    .toBe('func t(_ e: Error) -> Int { switch e { case let error as any Swift.Error: if let n = (error as NSError).userInfo["n"] as? Int { n } else { (error as NSError).code } } }')
  expect(withErrors('var t: (Int, Int) {\n  switch e {\n  case let e as NSError:\n    if let n = e.n, n > 1 {\n      (n, 1)\n    } else {\n      (e.code, 2)\n    }\n  }\n}')).toContain('if let n = (e as NSError).n, n > 1 {\n      (n, 1)\n    } else {\n      ((e as NSError).code, 2)')
  expect(withErrors('func t(_ e: Error) { switch e { case let e as NSError: if let e = e.n { f(e) } else { g() } } }')).toContain(': let e = e as NSError; do { if let e = e.n { f(e) } else { g() } } }')
  expect(withErrors('func t() -> (Int, Int) { switch e { case let e as NSError: if let n = e.n { (n, 1) } else { (1, 2) } } }')).not.toContain('let e = e as')
  expect(withErrors('{ switch a { case .b(let e as NSError): if c { d(e) } } }')).toContain(': let e = e as NSError; if c { d(e) }')
  same('let code = switch a {\ncase let e as NSError: if let e = e.userInfo["n"] as? Int { e } else { e.code }\n}')
  same('let keys = switch a { case let e as NSError: e.userInfo.compactMap { e in e.key } }')
  // Each pattern of a `catch` has a condition of its own, which can have a closure in it.
  expect(withErrors('catch let e as NSError where e.code == 1, let e as NSError where f(e, 2) { g(e) }'))
    .toBe('catch let e where ({ (e: NSError) -> Bool in e.code == 1 }(e as NSError)), let e where ({ (e: NSError) -> Bool in f(e, 2) }(e as NSError)) { let e = e as NSError; g(e) }')
  expect(withErrors('catch let e as NSError where e.a == "x" && [1].contains { $0 == e.code } { g(e) }'))
    .toBe('catch let e where ({ (e: NSError) -> Bool in e.a == "x" && [1].contains { $0 == e.code } }(e as NSError)) { let e = e as NSError; g(e) }')
  expect(withErrors('catch let e as NSError where a.filter { $0 == e.code }.isEmpty { g(e) }')).toContain('.isEmpty }(e as NSError)) { let e = e as NSError; g(e) }')
  same('do {} catch let e as NSError where e.code == 1, A.b(let e as NSError) { g(e) }')
  // What falls through hands on its names with their types.
  same('switch a {\ncase .a(let e as NSError): fallthrough\ncase .b(let e): f(e.code)\n}')
  same('switch a {\ncase .a(let e): g(); fallthrough\ncase .b(let e as NSError): f(e.code)\n}')
  same('switch a {\ncase .a(let e as NSError): fallthrough\ncase .b(let e as NSError): fallthrough\ncase .c(let e): f(e.code)\n}')
  expect(withErrors('switch a {\ncase .a(let e as NSError): f(e); fallthrough\ncase .b(let e as NSError): f(e); fallthrough\ndefault: g()\n}').match(/let e = e as NSError;/g)).toHaveLength(2)
  // The other pattern can have an `NSError` in it already.
  same('switch a {\ncase .cert(let e as NSError), .native(let e): return e.code\n}')
  same('let a = error as NSError, b = error as NSError?, c = error as? NSError?')
  same('enum A: Error {\n  case b, c\n  init(_ d: Any) { if case let e as NSError = d { f(e) } }\n  static var name: String { "" }\n}')
  same('// catch let error as NSError {\nlet text = "x as? NSError"')
})

test('compiles the code an iPhone would', () => {
  const same = (source: string) => expect(asOnPhone(source)).toBe(source)
  expect(asOnPhone('#if os(iOS) && DEBUG // os(iOS)\n#elseif os(macOS)')).toBe('#if true && DEBUG // os(iOS)\n#elseif os(macOS)')
  expect(asOnPhone('#if !targetEnvironment(simulator)')).toBe('#if !true')
  expect(asOnPhone('#if canImport(Foundation) && !os(WASI)')).toBe('#if canImport(Foundation) && !false')
  expect(asOnPhone('internal import FoundationEssentials')).toBe('internal import Foundation')
  expect(asOnPhone('let f = Darwin.open(path) // Darwin.open')).toBe('let f = Foundation.open(path) // Darwin.open\nimport Foundation\n')
  expect(asOnPhone('import SwiftUI\nlet code = (error as NSError).code')).toBe('import SwiftUI\nlet code = (error as NSError).code\nimport Foundation\n')
  same('import Foundation\nlet code = (error as NSError).code')
  // Messages have to be about the files that are there.
  expect(asOnPhone('#sourceLocation(\n  file: "/a/b).swift", line: 4)\nlet a = "#sourceLocation()" // #sourceLocation()\n#sourceLocation()\n')).toBe(`${' '.repeat(16)}\n${' '.repeat(31)}\nlet a = "#sourceLocation()" // #sourceLocation()\n${' '.repeat(17)}\n`)
  expect(asOnPhone('import UIKit\nlet now = Locale.current as NSLocale')).toBe('import UIKit\nlet now = Locale.current as NSLocale\nimport Foundation\n')
  same('import SwiftUI // as NSError')
  same('import func Darwin.open\nlet f = Darwin.open(path)')
  expect(asOnPhone('#if compiler(>=6.4) && swift(>=6.4)\n#elseif compiler(<6.4.1)\n#elseif compiler(>=6.2)')).toBe('#if false && swift(>=6.4)\n#elseif true\n#elseif compiler(>=6.2)')
  expect(asOnPhone('@preconcurrency import CoreImage.CIFilterBuiltins\nimport struct CoreGraphics.CGRect // import A.B')).toBe('@preconcurrency import CoreImage\nimport struct CoreGraphics.CGRect // import A.B')
  expect(asOnPhone('let e = FoundationEssentials.URL("FoundationEssentials.URL")')).toBe('let e = Foundation.URL("FoundationEssentials.URL")')
  expect(asOnPhone('Double(s >> 11) / Double(1 << 53), UInt64( 3 << 31 )')).toBe('Double(s >> 11) / Double(Int64(1) << 53), UInt64( Int64(3) << 31 )')
  expect(asOnPhone('Double((1 << 53) - 1)')).toBe('Double((Int64(1) << 53) - 1)')
  same('Double(1 << 30) + f(1 << 40) // Double(1 << 53)')
  expect(asOnPhone('@IBDesignable class A {\n@objc (b) func c() {} }')).toBe('              class A {\n          func c() {} }')
  // Outlets are for generate/interface.ts.
  same('@IBOutlet weak var a: UILabel!')
  expect(asOnPhone('a(#keyPath(Player.item.isReady), #keyPath(CALayer.isHidden), #keyPath(own), "#keyPath(A.b)")')).toBe('a("item.isReady", "hidden", "own", "#keyPath(A.b)")')
  same('#if os(WASI)')
  same('let text = """\n#if os(iOS)\n"""')
  same('if #available(iOS 26, *) { os(iOS) }')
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

test('lets a class’s extension override what it inherits', () => {
  const files = new Map([['A.swift', `class Base: UIViewController {
  override func viewDidLoad() { super.viewDidLoad(); setUp() }
}
final class Screen: Base {
  var a = 1
  // Its own.
  override func setUp() { a = 2 }
}
`], ['B.swift', `#if true
public extension Screen {
  override func prepare(for segue: UIStoryboardSegue, sender: Any?) {
    super.prepare(for: segue, sender: sender)
  }
  override var prefersStatusBarHidden: Bool { true }
  override class var name: String { get { "}" } set {} }
  func helper() {}
}
#endif
extension Base { func setUp() {}; func setUp(_ a: inout Int) async throws -> Int { a } }
#if DEBUG
extension Screen { override func viewDidAppear(_ animated: Bool) {} }
#endif
`]])
  withOverridesInClasses(files)
  expect(files.get('A.swift')).toBe(`class Base: UIViewController {
  override func viewDidLoad() { super.viewDidLoad(); setUp() }
func setUp() { _Base_setUp() } }
final class Screen: Base {
  var a = 1
  // Its own.
  override func setUp() { a = 2 }
public override func prepare(for segue: UIStoryboardSegue, sender: Any?) { _Screen_prepare(for: segue, sender: sender) }; public override var prefersStatusBarHidden: Bool { _Screen_prefersStatusBarHidden }; public override class var name: String { get { Self._Screen_name } set { Self._Screen_name = newValue } } }
`)
  expect(files.get('B.swift')).toBe(`#if true
public extension Screen {
  func _Screen_prepare(for segue: UIStoryboardSegue, sender: Any?) {
    super.prepare(for: segue, sender: sender)
  }
  var _Screen_prefersStatusBarHidden: Bool { true }
  class var _Screen_name: String { get { "}" } set {} }
  func helper() {}
}
#endif
extension Base { func _Base_setUp() {}; func setUp(_ a: inout Int) async throws -> Int { a } }
#if DEBUG
extension Screen { override func viewDidAppear(_ animated: Bool) {} }
#endif
`)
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

test('leaves protocols for classes as they are, and takes Interface Builder’s words out', () => {
  expect(asOnPhone('@objc protocol A: class {}\n@objc protocol B : C {}\n@objc protocol D {}')).toBe('      protocol A: class {}\n      protocol B : AnyObject, C {}\n      protocol D : AnyObject {}')
  expect(asOnPhone(withoutOutlets('@IBOutlet weak var a: UILabel!\n@objc (b) func c() {}'))).toBe('          weak var a: UILabel!\n          func c() {}')
  const files = new Map([['A.swift', `@objc protocol A: class {
  @objc optional func a() // {
}
class Item { override var b: Int { 1 } }
extension Item {
  @NSManaged public var b: Set<Int>
  @NSManaged public var c: Int?
}
`]]), before = files.get('A.swift')!
  withOverridesInClasses(files)
  expect(files.get('A.swift')).toBe(before)
  withOptionalRequirements([files])
  expect(files.get('A.swift')).toContain(`protocol A: class {\n   func a() // {\n }; extension A { func a() {  } }`)
})

test('moves overrides into a class that another system has too', () => {
  const files = new Map<string, string>([['A.swift', `#if os(iOS) || os(tvOS)
open class Board: UIView {
}
extension Board {
  open func rows() -> Int { 0 }
}
#endif
#if os(OSX)
open class Board: NSView {
}
extension Board {
  open func rows() -> Int { 1 }
}
#endif
class Chart: Board {
  override func rows() -> Int { 2 }
}
`]])
  withOverridesInClasses(files)
  expect(files.get('A.swift')).toContain('open class Board: UIView {\nopen func rows() -> Int { _Board_rows() } }\nextension Board {\n  public func _Board_rows() -> Int { 0 }')
  expect(files.get('A.swift')).toContain('open class Board: NSView {\n}\nextension Board {\n  open func rows() -> Int { 1 }')
})

test('gives protocols optional requirements without Objective-C', () => {
  const files = new Map<string, string>([['A.swift', `@objc public protocol Rows: AnyObject {
  func count() -> Int
  /// It ran.
  @objc optional func ran(_ row: Int, then: @escaping (Bool) -> Void)
  @objc optional func name(of row: Int) -> String?
  @objc optional var title: String? { get }
}
@objc protocol Kept { @objc optional func size() -> Int }
`], ['B.swift', 'rows?.ran?(1) { _ in }; let a = rows?.name?(of: 1); ran?(2); "x.ran?(1)"']])
  withOptionalRequirements([files])
  expect(files.get('A.swift')).toBe(`public protocol Rows: AnyObject {
  func count() -> Int
  /// It ran.
   func ran(_ row: Int, then: @escaping (Bool) -> Void)
   func name(of row: Int) -> String?
   var title: String? { get }
 }; extension Rows { public func ran(_ row: Int, then: @escaping (Bool) -> Void) {  }; public func name(of row: Int) -> String? { nil }; public var title: String? { nil } }
@objc protocol Kept { @objc optional func size() -> Int }
`)
  expect(files.get('B.swift')).toBe('rows?.ran(1) { _ in }; let a = rows?.name(of: 1); ran?(2); "x.ran?(1)"')
})

/** The files after a rule that is for a whole module. */
const after = (rule: (files: Map<string, string | Uint8Array>) => void, ...texts: string[]) => {
  const files = new Map<string, string | Uint8Array>(texts.map((text, index) => [`${index}.swift`, text]))
  rule(files)
  return [...files.values()]
}

test('gives a moved method names for the parameters it has no use for', () => {
  const [text] = after(withOverridesInClasses, `class Screen: UIViewController {
}
extension Screen { override func pick(_: [Int], from _: Any?, _ _: Int, in: Int, by a: inout Int) { say(1) } }`)
  expect(text).toBe(`class Screen: UIViewController {
override func pick(_ _p0: [Int], from _p1: Any?, _ _p2: Int, in _p3: Int, by a: inout Int) { _Screen_pick(_p0, from: _p1, _p2, in: _p3, by: &a) } }
extension Screen { func _Screen_pick(_: [Int], from _: Any?, _ _: Int, in: Int, by a: inout Int) { say(1) } }`)
  const inClass = (member: string, before = '') => /\{\n([^\n]*) \}\n/.exec(after(withOverridesInClasses, `class Screen: Base {\n}\n${before}extension Screen { ${member} }`)[0] as string)?.[1]
  // `f(await)` would wait for something.
  expect(inClass('override func ask(await: Int, each: Int) async throws(Lost) -> Int { 1 }')).toBe('override func ask(await _p0: Int, each: Int) async throws(Lost) -> Int { try await _Screen_ask(await: _p0, each: each) }')
  // Swift wants attributes in front of `public`.
  expect(inClass('@discardableResult override func ask(_: Int) -> Int { 1 }', 'public ')).toBe('@discardableResult public override func ask(_ _p0: Int) -> Int { _Screen_ask(_p0) }')
})

test('moves only the overrides that are compiled', () => {
  const source = `class Screen: UIViewController {
}
extension Screen {
#if os(macOS)
  override func mouseDown(with event: NSEvent) {}
#endif
#if targetEnvironment(macCatalyst)
  override var isOpen: Bool { true }
#else
  override var isOpen: Bool { false }
#endif
#if DEBUG
  override func shake() {}
#endif
}`
  expect(after(withOverridesInClasses, source)).toEqual([source
    .replace('{\n}', '{\noverride var isOpen: Bool { _Screen_isOpen } }').replace('override var isOpen: Bool { false }', 'var _Screen_isOpen: Bool { false }')])
  // Which compiler there is, is known.
  const moved = (condition: string) => after(withOverridesInClasses, `class Screen: Base {\n}\nextension Screen {\n#if ${condition}\n  override func load() {}\n#endif\n}`).join().includes('_Screen_load')
  for (const yes of ['compiler(>=5.9)', 'compiler(>=6)', 'compiler(>=6.2) && os(iOS)', 'swift(>=5.10)']) expect(moved(yes)).toBe(true)
  for (const no of ['compiler(>=6.4)', 'swift(>=6.0)', 'compiler(<6)', 'swift(<5)']) expect(moved(no)).toBe(false)
})

test('keeps the texts in a moved method’s declaration', () => {
  const below = 'class Below: Base { override func load(_ from: String, title: String) {}; override func show(_ text: String) {} }'
  const [text, , other] = after(withOverridesInClasses, `class Base: UIView {
}
extension Base {
  func load(_ from: String = "https://a.b/\\(name("c//d"))", // The place.
            title: String = "e  f" /* Its name. */) {}
}`, below, 'extension Base { func show(_ text: String = """\n  a\n  """) {} }')
  expect(text).toContain('{\nfunc load(_ from: String = "https://a.b/\\(name("c//d"))", title: String = "e  f" ) { _Base_load(from, title: title) } }')
  expect(after(withOverridesInClasses, `class Base: UIView {\n}\nextension Base { func load(_ a: Int = 1 << 3, b: Bool = 1<2, c: Map<Int, Int> = [:]) {} }
class Below: Base { override func load(_ a: Int, b: Bool, c: Map<Int, Int>) {} }`)[0]).toContain('{\nfunc load(_ a: Int = 1 << 3, b: Bool = 1<2, c: Map<Int, Int> = [:]) { _Base_load(a, b: b, c: c) } }')
  // One that needs its lines stays where it is.
  expect(other).toContain('func show(')
  expect(text).not.toContain('show')
})

test('moves members into a class without any', () => {
  const extension = '\nextension Screen { override func load() {} }'
  expect(after(withOverridesInClasses, `class Screen: UIViewController {}${extension}`)[0]).toMatch(/^class Screen: UIViewController \{override func load\(\) \{ _Screen_load\(\) \} \}\n/)
  expect(after(withOverridesInClasses, `class Screen: UIViewController { /* None. */ }${extension}`)[0]).toMatch(/^class Screen: UIViewController \{ \/\* None\. \*\/ override func load/)
  expect(after(withOverridesInClasses, `class Screen: UIViewController { var a = 1 }${extension}`)[0]).toMatch(/^class Screen: UIViewController \{ var a = 1 ; override func load/)
})

test('calls what Apple’s delegates can leave out, and leaves an app’s own closures alone', () => {
  const calls = (...texts: string[]) => after(files => withOptionalRequirements([files]), ...texts)[0]
  expect(calls('a?.scrollViewDidScroll?(b); (c as? D)?.urlSession?(e, task: f); a?.tableView?(b, heightForRowAt: c) ?? 44; "a.textView?(b, c: 1)"'))
    .toBe('a?.scrollViewDidScroll(b); (c as? D)?.urlSession(e, task: f); a?.tableView(b, heightForRowAt: c) ?? 44; "a.textView?(b, c: 1)"')
  for (const own of ['self.textFieldAction?(self, .changed)', 'self.textFieldText?()', 'f.action?(1)', 'f.session?(1, 2)', 'tableView?(2)']) expect(calls(own)).toBe(own)
  // Which of the two it is can't be told from one value without a label.
  const call = 'self.scrollViewDidScroll?(a)', labelled = 'a?.scrollViewDidEndDragging?(b, willDecelerate: true)'
  expect(calls(call, 'struct Rows { var scrollViewDidScroll: ((UIScrollView) -> Void)? }')).toBe(call)
  expect(calls(call, 'struct Rows { private var scrollViewDidScroll: ((UIScrollView) -> Void)? }')).toBe('self.scrollViewDidScroll(a)')
  expect(calls(labelled, 'struct Rows { var scrollViewDidEndDragging: ((UIScrollView) -> Void)? }')).toBe(labelled.replace('?(', '('))
  // What an `if let` takes apart can still be nothing.
  expect(calls('if let ok = self.rows[0].textView?(a, shouldChangeTextIn: b) {}; guard b, let ok = c?.textView?(a, shouldChangeTextIn: b) else {}'))
    .toBe('if let ok = Optional(self.rows[0])?.textView(a, shouldChangeTextIn: b) {}; guard b, let ok = c?.textView(a, shouldChangeTextIn: b) else {}')
  expect(calls('if let ok = a.rows[0]\n  .textView?(b, shouldChangeTextIn: c) {}')).toBe('if let ok = Optional(a.rows[0]\n  )?.textView(b, shouldChangeTextIn: c) {}')
  // These ask whether there is such a method.
  for (const asks of ['if a.scrollViewDidScroll?(b) == nil {}', 'if let _ = a?.textView?(b, shouldChangeTextIn: c) {}', 'if (a?.scrollViewDidScroll?(b)) != nil {}', 'if nil != a?.scrollViewDidScroll?(b) {}']) expect(calls(asks)).toBe(asks)
  expect(calls('if say(a?.scrollViewDidScroll?(b)) != nil {}')).toBe('if say(a?.scrollViewDidScroll(b)) != nil {}')
  expect(calls('if let a = super.textView?(b, shouldChangeTextIn: c) {}; super.scrollViewDidScroll?(b)')).toBe('if let a = super.textView?(b, shouldChangeTextIn: c) {}; super.scrollViewDidScroll(b)')
  // A type of the app's own can take labels as well.
  const action = 'self.action?(with: 1)', own = 'struct Action { func callAsFunction(with a: Int) {} }\nstruct Row { var action: Action? }'
  expect(calls(action, own)).toBe(action)
  expect(calls(action, own.replace('var action', 'var other'))).toBe('self.action(with: 1)')
  expect(calls('self.action?(1, with: 1)', own.replace('with a: Int', '_ a: Int, with b: Int'))).toBe('self.action?(1, with: 1)')
  // One that only stands in the same file can't.
  expect(calls(action, own.replace('action: Action?', 'action: Row?'))).toBe('self.action(with: 1)')
})

test('calls only what a protocol could leave out, where that can be told', () => {
  const picker = (access: string) => `@objc ${access}protocol PickerDelegate {
  @objc optional func didSelect(_ x: Int)
  @objc optional func move(_ x: Int, to y: Int, then: () -> Void)
  @objc optional func title() -> String?
  @objc optional var name: String? { get }
}
`
  const calls = (text: string, access = '', ...others: string[]) => {
    const modules = [picker(access), text, ...others].map((text, index) => new Map<string, string | Uint8Array>([[`${index}.swift`, text]]))
    if (!access) modules[0]!.set('1.swift', text)
    withOptionalRequirements(modules)
    return modules[access ? 1 : 0]!.get('1.swift')
  }
  expect(calls('d?.didSelect?(1); d?.move?(1, to: 2, then: e); d?.move?(1, to: 2) { }; d.title?()?.count; d?.name??.count')).toBe('d?.didSelect(1); d?.move(1, to: 2, then: e); d?.move(1, to: 2) { }; d.title()?.count; d?.name?.count')
  // What has the same name and isn't the protocol's.
  const row = 'struct Row { var didSelect: ((Int) -> Void)?; var title: String?; func go() { self.didSelect?(3); print(self.title?.count ?? 0) } }'
  expect(calls(row)).toBe(row)
  // A closure is no number, so that one can only be the protocol's.
  expect(calls('struct Row { var didSelect = false; let other: Int }; d?.didSelect?(1)')).toContain('d?.didSelect(1)')
  for (const other of ['a.didSelect?(1, 2)', 'a.title?.count', 'a.name?.count', 'a.move?(1)', 'if a.didSelect?(1) != nil {}']) expect(calls(other)).toBe(other)
  // Another module sees both only if they are public.
  expect(calls('d?.didSelect?(1)', 'public ')).toBe('d?.didSelect(1)')
  expect(calls('d?.didSelect?(1)', 'public ', 'struct Row { var didSelect: ((Int) -> Void)? }')).toBe('d?.didSelect(1)')
  expect(calls('d?.didSelect?(1)', 'public ', 'public struct Row { public var didSelect: ((Int) -> Void)? }')).toBe('d?.didSelect?(1)')
  const modules = [picker(''), 'd?.didSelect?(1)'].map(text => new Map<string, string | Uint8Array>([['A.swift', text]]))
  withOptionalRequirements(modules)
  expect(modules[1]!.get('A.swift')).toBe('d?.didSelect?(1)')
})

test('keeps the one of two twins that does the work', () => {
  const twins = (text: string) => (after(withoutTwins, text)[0] as string).replace(/ +/g, ' ')
  expect(twins('extension CGFloat { func half() -> CGFloat { self / 2 } }\nextension Double { func half() -> Double { self / 2 } }')).toBe('extension CGFloat { }\nextension Double { func half() -> Double { self / 2 } }')
  // Handed on to what is the same type in a browser, it would call itself for ever.
  expect(twins('extension NSDate { func short() -> String { "a" } }\nextension Date { func short() -> String { (self as NSDate).short() } }')).toBe('extension NSDate { func short() -> String { "a" } }\nextension Date { }')
  expect(twins('extension CGFloat { init(of a: A) { self = 1 } }\nextension Double { init(of a: A) { self = Double(CGFloat(of: a)) } }')).toBe('extension CGFloat { init(of a: A) { self = 1 } }\nextension Double { }')
  expect(twins('extension CGFloat { init(_ a: A) { self = CGFloat(a.b) } }\nextension Double { init(_ a: A) { self = Double(CGFloat(a.b)) } }')).toContain('extension CGFloat { }')
  expect(twins('extension Double { var cg: CGFloat { CGFloat(self) }\n var twice: Double { Double(cg.twice) } }\nextension CGFloat { var twice: CGFloat { self * 2 } }')).toContain('extension CGFloat { var twice: CGFloat { self * 2 } }')
  expect(twins('extension NSDate: Short { func short() -> String { "a" } }\nextension Date: Short { func short() -> String { (self as NSDate).short() } }')).toBe('extension NSDate { func short() -> String { "a" } }\nextension Date: Short { }')
  expect(twins('extension CGFloat { static prefix func √ (a: CGFloat) -> CGFloat { a } }\nextension Double { static prefix func √ (a: Double) -> Double { Double(√CGFloat(a)) } }')).toBe('extension CGFloat { static prefix func √ (a: CGFloat) -> CGFloat { a } }\nextension Double { }')
  // Which of these is compiled, only the compiler knows.
  const either = 'extension NSDate { var a: Int { 1 } }\n#if A\nextension Date { var a: Int { (self as NSDate).a } }\n#else\nextension Date { var a: Int { 2 } }\n#endif'
  expect(twins(either)).toBe(either)
  // If each asks the other, it can't be decided.
  const both = 'extension CGFloat { var a: Int { Double(self).a } }\nextension Double { var a: Int { CGFloat(self).a } }'
  expect(twins(both)).toBe(both)
})

test('requires a layer’s own init() without arguments, also a convenient one', () => {
  const layer = 'class Fade: CAGradientLayer {\n  init(colors: [CGColor]) { super.init() }\n  convenience override init() { self.init(colors: []) }\n}\n'
  expect(after(files => withEmptyLayers([files]), layer)).toEqual([layer.replace('convenience override', 'convenience required')])
  // It makes something else.
  const path = 'class Line: CAShapeLayer {\n  let way = UIBezierPath.init()\n}\n'
  expect(after(files => withEmptyLayers([files]), path)).toEqual([path])
  // The layer above can be a package's.
  const sources = ['open class Base: CAGradientLayer {\n  public override init() { super.init() }\n}\n', 'final class Card: Base {\n  override init() { super.init() }\n}\n']
    .map(text => new Map<string, string | Uint8Array>([['A.swift', text]]))
  withEmptyLayers(sources)
  expect(sources.map(files => files.get('A.swift'))).toEqual([expect.stringContaining('  public required init()'), 'final class Card: Base {\n  required init() { super.init() }\n}\n'])
})

test('has tables make cells from their classes, also those of a package’s', () => {
  const cells = (...modules: string[]) => {
    const sources = modules.map(text => new Map<string, string | Uint8Array>([['A.swift', text]]))
    withCellsThatCanBeMade(sources)
    return sources.map(files => files.get('A.swift'))
  }
  const own = 'class Row: UITableViewCell {\n  override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) { super.init(style: .value1, reuseIdentifier: reuseIdentifier) }\n}\n'
  expect(cells(own)).toEqual([own.replace('override', 'required')])
  const head = 'final class Head: UITableViewHeaderFooterView {\n  public override init(reuseIdentifier: String?) { super.init(reuseIdentifier: nil) }\n}\n'
  expect(cells(head)).toEqual([head.replace('override', 'required')])
  const item = 'class Item: NSManagedObject {\n  override init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) { super.init(entity: entity, insertInto: context) }\n}\n'
  expect(cells(item)).toEqual([item.replace('override', 'required')])
  // The class above can be a package's, and one of the module's own comes first.
  const base = 'open class Base<Item>: UIKit.UICollectionViewCell {}\npublic class Card: UIView {}\n', tile = 'class Tile: Base<Int> {\n  override init(frame: CGRect) { super.init(frame: frame) }\n}\n'
  expect(cells(base, tile)).toEqual([base, tile.replace('override', 'required')])
  const view = 'class Base: UIView {}\nclass Tile: Base {\n  override init(frame: CGRect) { super.init(frame: frame) }\n}\n'
  expect(cells(base, view)).toEqual([base, view])
  // One that no table can make on an iPhone either says so here.
  expect(cells('public class Fixed: UITableViewCell {\n  let id: Int\n  init(id: Int) { self.id = id; super.init(style: .default, reuseIdentifier: nil) }\n}\n')[0])
    .toContain('UITableViewCell { @_disfavoredOverload public required init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) { fatalError("Fixed has no init(style:reuseIdentifier:)") };\n  let id')
  // A required one has to be seen as far as its class, and an open class is seen everywhere.
  expect(cells('class Item: NSManagedObject {\n  private override init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) {}\n}\n'))
    .toEqual(['class Item: NSManagedObject {\n  required init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) {}\n}\n'])
  expect(cells('open class Tile: UICollectionViewCell {\n  override init(frame: CGRect) {}\n}\n')).toEqual(['open class Tile: UICollectionViewCell {\n  public required init(frame: CGRect) {}\n}\n'])
  // Only an open class can be built on in another module.
  const event = 'class Taps: Subscription {\n  init(view: UIView) {}\n}\n'
  expect(cells('public final class Subscription: NSManagedObject {}\n', event)[1]).toBe(event)
  expect(cells('typealias Card = UICollectionViewCell & Reusable\n' + tile.replace('Base<Int>', 'Card'))[0]).toContain('  required init(frame: CGRect)')
  // A cell in a cell, and one that has other types for the same names.
  expect(cells('class Grid: UITableViewCell {\n  class Tile<T: Box<Int>>: UICollectionViewCell {\n    init(id: Int) {}\n  }\n  override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {}\n}\n'))
    .toEqual(['class Grid: UITableViewCell {\n  class Tile<T: Box<Int>>: UICollectionViewCell { @_disfavoredOverload required init(frame: CGRect) { fatalError("Tile has no init(frame:)") };\n    init(id: Int) {}\n  }\n  required init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {}\n}\n'])
  expect(cells('class Row: UITableViewCell {\n  init(style: Look, reuseIdentifier: String?) {}\n}\n')[0]).toContain('required init(style: UITableViewCell.CellStyle')
  // What a line above ends in is no word of the next one's.
  expect(cells(own.replace('{\n', '{\n  let priority: UILayoutPriority = .required\n\n'))[0]).toContain('= .required\n\n  required init(style')
  expect(cells(own.replace('{\n', '{\n  let kind: Kind = .private\n'))[0]).toContain('= .private\n  required init(style')
  // Core Data has two.
  expect(cells('class Note: NSManagedObject {\n  convenience init(context: NSManagedObjectContext) {}\n}\n')).toEqual(['class Note: NSManagedObject {\n  convenience required init(context: NSManagedObjectContext) {}\n}\n'])
  const plain = 'class Plain: UITableViewCell {\n  let name = UILabel()\n  convenience init(name: String) { self.init() }\n}\n'
  expect(cells(plain)).toEqual([plain])
})

test('writes what Core Data fills in on an iPhone', () => {
  const inRow = (code: string) => asOnPhone(`class Row: NSManagedObject {\n${code}\n}`).split('\n').slice(1, -1).join('\n')
  const own = (name: string) => `{ get { _managed("${name}") } set { _setManaged(newValue, "${name}") } }`
  for (const [code, name] of [
    ['public var a: Int64', 'a'], ['open var a: [String: Any]?', 'a'], ['private(set) var a: Set<Row>', 'a'], ['dynamic var a: Date!', 'a'], ['override var a: Row?', 'a'], ['var `in`: [NSNumber: [String: String]]?', 'in'],
    ['var a: Outer.Inner<[Int], (Int) -> Void>?', 'a'],
  ] as const) expect(inRow(`  @NSManaged ${code} // why\n  var other = 1`)).toBe(`  nonisolated ${code} ${own(name)} // why\n  var other = 1`)
  // Another name for Objective-C is the one in the model, on either side.
  expect(inRow('  @NSManaged @objc(amount) private var _amount: NSNumber?')).toBe(`  nonisolated               private var _amount: NSNumber? ${own('amount')}`)
  expect(inRow('  @objc(amount) @NSManaged private var _amount: NSNumber?')).toBe(`                nonisolated private var _amount: NSNumber? ${own('amount')}`)
  expect(inRow('  @NSManaged\n  public\n  var a: Int\n  @NSManaged weak var b: Row?')).toBe(`  nonisolated\n  public\n  var a: Int ${own('a')}\n  nonisolated      var b: Row? ${own('b')}`)
  const methods = [
    ['@objc(addTagsObject:) @NSManaged public func addToTags(_ value: Tag)', '_genAdd(value, "tags")'], ['@NSManaged func removeFromTags(_ values: Set<Tag>)', '_genRemove(values, "tags")'],
    ['@NSManaged func addTags(_ values: NSSet)', '_genAdd(values, "tags")'], ['@objc(removeObjectFromTagsAtIndex:) @NSManaged func removeFromTags(at idx: Int)', '_genRemove(at: idx, "tags")'],
    ['@objc(insertObject:inTagsAtIndex:) @NSManaged func insertIntoTags(_ value: Tag, at idx: Int)', '_genInsert(value, at: idx, "tags")'], ['@objc(insertTags:atIndexes:) @NSManaged func insertIntoTags(_ values: [Tag], at indexes: NSIndexSet)', '_genInsert(values, at: indexes as IndexSet, "tags")'],
    ['@objc(replaceObjectInTagsAtIndex:withObject:) @NSManaged func replaceTags(at idx: Int, with value: Tag)', '_genReplace(at: idx, with: value, "tags")'],
  ]
  for (const [code, call] of methods) expect(inRow(`  ${code}`)).toContain(call)
  const all = `class Row: NSManagedObject {\n${methods.map(([code]) => code).join('\n')}\n@NSManaged var a: Int\n}`, once = asOnPhone(all)
  expect(once.split('\n').length).toBe(all.split('\n').length)
  expect(asOnPhone(once)).toBe(once)
  expect(once).not.toContain('@NSManaged')
})

test('keeps a class of objects on the main actor, where Core Data calls it', () => {
  const rows = `import CoreData
class Row: NSManagedObject {
  @NSManaged var a: Int
  override func awakeFromInsert() {
    super.awakeFromInsert()
  }
  public override func validateForInsert() throws { try super.validateForInsert() }
  override class func entity() -> NSEntityDescription { b }
  override nonisolated func willSave() {}
  func other() {}
}
nonisolated class Free: NSManagedObject {}
open class Two: Row { required init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) { super.init(entity: entity, insertInto: context) } }
`
  const files = new Map([['Row.swift', rows]]), apart = new Map([['Row.swift', rows]])
  withObjectsOnMain([files, apart], [true, false])
  expect(apart.get('Row.swift')).toBe(rows)
  expect(files.get('Row.swift')).toBe(`import CoreData
class Row: NSManagedObject { nonisolated required init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) { super.init(entity: entity, insertInto: context) };
  @NSManaged var a: Int
  nonisolated override func awakeFromInsert() { MainActor.assumeIsolated { () -> Void in
    super.awakeFromInsert()
  } }
  nonisolated public override func validateForInsert() throws { try MainActor.assumeIsolated { () -> Void in try super.validateForInsert() } }
  nonisolated override class func entity() -> NSEntityDescription { b }
  override nonisolated func willSave() {}
  func other() {}
}
nonisolated class Free: NSManagedObject {}
open class Two: Row { nonisolated required init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?) { super.init(entity: entity, insertInto: context) } }
`)
  const one = new Map([['Row.swift', '@MainActor final class Row: NSManagedObject {}\n@MainActor class Stack: NSPersistentContainer {}']])
  withObjectsOnMain([one], [false])
  expect(one.get('Row.swift')).toMatch(/\{ nonisolated required init\(entity:.*\n@MainActor class Stack/)
  const other = new Map([['Colors.swift', 'final class Colors: ValueTransformer { override class func allowsReverseTransformation() -> Bool { true } }']])
  withObjectsOnMain([other], [true])
  expect(other.get('Colors.swift')).toBe('final nonisolated class Colors: ValueTransformer { override class func allowsReverseTransformation() -> Bool { true } }')
})

test('writes names and layers’ own properties without Objective-C', () => {
  expect(asOnPhone('a(#keyPath(Player.item.isReady), #keyPath(CALayer.isHidden), #keyPath(own), "#keyPath(A.b)")')).toBe('a("item.isReady", "hidden", "own", "#keyPath(A.b)")')
  expect(asOnPhone('@objc\npublic protocol A: NSObjectProtocol { func b() }')).toBe('     \npublic protocol A: AnyObject, NSObjectProtocol { func b() }')
  expect(asOnPhone('a(b.price as Decimal, c as Decimal?, 5 as Decimal); if case let d as Decimal = e {}; f(1) as Decimal')).toBe('a(b.price._decimal, c._decimal, 5 as Decimal); if case let d as Decimal = e {}; f(1)._decimal')
  expect(asOnPhone("      withBehavior: Self.rounding(of: (a))) as Decimal")).toBe("      withBehavior: Self.rounding(of: (a)))._decimal")
  expect(asOnPhone('a(b.fetchRequest() as! NSFetchRequest<NSFetchRequestResult>); c(d as? NSFetchRequest<Row>); e as NSFetchRequest<Row>')).toBe('a(b.fetchRequest()._as(NSFetchRequestResult.self)); c(d._as(Row.self) as NSFetchRequest<Row>?); e as NSFetchRequest<Row>')
  expect(asOnPhone('_ a: fpos_t')).toBe('_ a: Int64')
  expect(asOnPhone('if #available(iOS 27.0, *), a {} else if #available(iOS 26.4, macOS 27, *) {}; guard #unavailable(iOS 9999) else {}')).toBe('if false, a {} else if #available(iOS 26.4, macOS 27, *) {}; guard true else {}')
  expect(asOnPhone('let a = type(of: b).description()')).toBe('let a = String(reflecting: type(of: b))')
  expect(asOnPhone('final class Ring: CALayer {\n  @NSManaged public var end: CGFloat\n}\nclass Row: NSManagedObject {\n  @NSManaged var a: Int\n}')).toBe(`final class Ring: CALayer {
  public var end: CGFloat { get { _ownValue("end") } set { _setOwnValue(newValue, "end") } }
}
class Row: NSManagedObject {
  nonisolated var a: Int { get { _managed("a") } set { _setManaged(newValue, "a") } }
}`)

  const files = new Map([['Ring.swift', 'class Ring: Base {\n  let a: Int\n  init(a: Int) { self.a = a; super.init() }\n}\n'], ['Base.swift', 'class Base: CAShapeLayer {\n  override init() { super.init() }\n}\nclass Dot: Base {\n  func b() { C.init(a) }\n}\nclass View: UIView { init(a: Int) {} }\n']])
  const base = files.get('Base.swift')
  withEmptyLayers([files])
  // The class makes the layer that is drawn, so what makes one from nothing is required.
  expect(files.get('Base.swift')).toBe(base!.replace('override init()', 'required init()'))
  expect(files.get('Ring.swift')).toMatch(/^class Ring: Base \{ @_disfavoredOverload required init\(\) \{ fatalError\(.*\n  let a: Int\n/)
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
    define('ALWAYS'), define('SQLITE_ENABLE_SNAPSHOT'), define('IOS', { platformNames: ['ios'] }), define('MAC', { platformNames: ['macos'] }), define('SHIP', { config: 'release' }),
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
  const root = '/home/me/.mobile-on-web/builds/App-1/package/Sources', written = new Set(['App/App/Home.swift', 'Kit/_up/Kit/Sources/Kit/A.swift', 'App/App/Post.swift'])
  const output = [
    `${root}/App/${placeOf('/p/App/Home.swift', '/p')}:12:5: \u001b[1;31merror: \u001b[1;39mtype 'X' has no member 'y'\u001b[0;0m`,
    `${root}/App/App/Home.swift:12:5: error: type 'X' has no member 'y'`,
    `${root}/Kit/${placeOf('/Kit/Sources/Kit/A.swift', '/p')}:3:1: error: no such module 'Z'`,
    `${root}/App/App/Home.swift:2:1: warning: never mind`,
  ].join('\n')
  expect(problemsIn(output, written)).toEqual([
    { file: '../Kit/Sources/Kit/A.swift', line: 3, column: 1, message: 'no such module \'Z\'' },
    { file: 'App/Home.swift', line: 12, column: 5, message: 'type \'X\' has no member \'y\'' },
  ])
  expect(explain(output, written)).toContain('  App/Home.swift:12:5')
  // Code can name any place, and say anything to a terminal.
  expect(problemsIn(`${root}/Kit/../../../own/Mine.swift:4:1: error: a\u001b]0;b\u0007\u001b[2Jc`, written)).toEqual([{ file: `${root}/Kit/../../../own/Mine.swift`, line: 4, column: 1, message: 'a]0;b[2Jc' }])
  const at = '/b/package/Sources/App/App/Post.swift'
  expect(problemsIn(`Stack dump:\n4.\tWhile type-checking extension of Post (at ${at}:5:1)\n5.\tWhile type-checking expression at [${at}:6:24 - line:44:72] RangeText="Post("\n`, written)).toEqual([
    { file: 'App/Post.swift', line: 6, column: 24, message: expect.stringContaining('compiler crashes') },
  ])
  expect(explain('wasm-ld: error: a.o: undefined symbol: flock\n', written)).toContain('C functions a browser doesn’t have: flock')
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
  expect(problemsIn(`${at}:3:9: error: integer literal '2654435761' overflows when stored into 'Int'`, new Set(['Demo/Demo/Dice.swift']))).toEqual([
    { file: 'Demo/Dice.swift', line: 3, column: 9, message: "integer literal '2654435761' overflows when stored into 'Int': in a browser an Int has 32 bits, not 64. Int64 holds this" },
  ])
})

test('brings Core Text to the modules that use it', () => {
  const module = (text: string) => ({ name: 'Demo', imports: ['UIKit'], resources: [], settings: [], files: new Map<string, string | Uint8Array>([['A.swift', text]]) })
  const uses = module('import UIKit\nlet font = CTFontCreateWithName("Menlo" as CFString, 12, nil)\n')
  bringMore(uses)
  expect(uses.imports).toEqual(['CoreText', 'UIKit'])
  expect(uses.files.get('MobileOnWeb/CoreText.swift')).toBe('@_exported import CoreText\n')
  const mentions = module('import UIKit\n// CTFont is not needed\nstruct CTA {}\n')
  bringMore(mentions)
  expect(mentions.imports).toEqual(['UIKit'])
})

test('writes the names for a module’s own texts that Xcode writes, where they are asked for', () => {
  const made = (text: string, resources: string[] = [], catalogs: { path: string, bytes: Uint8Array }[] = []) => {
    const module = { name: 'Kit', imports: [], resources, settings: ['.define("DEBUG")'], files: new Map<string, string | Uint8Array>([['A.swift', text]]) }
    bringTexts(module, catalogs)
    bringTexts(module, catalogs)
    return module.files.get('MobileOnWeb/Texts.swift')
  }
  const process = ['.process("Resources")']
  const forBundle = 'import Foundation\n\nextension Bundle {\n    nonisolated static var module: Bundle { .main }\n}\n'
  const forResources = 'import Foundation\n\nextension LocalizedStringResource.BundleDescription {\n    nonisolated static var module: Self { .atURL(Bundle.module.bundleURL) }\n}\n'
  expect(made('let a = Bundle.module')).toBe(forBundle)
  expect(made('let a = Text("a", bundle: .module)')).toBe(forBundle)
  expect(made('let a = LocalizedStringResource("a", bundle: .module)', process)).toBe(forResources)
  expect(made('let a = Text("a") // Bundle.module', process)).toBeUndefined()
  expect(made('let module = "Bundle.module"; let b = MyBundle.module')).toBeUndefined()
  // An app's own that is only for Xcode isn't compiled here.
  const own = 'extension Foundation.Bundle {\n  static let other = { 1 }()\n  public static let module = Bundle.main\n}\n'
  expect(made(`${own}let a = Bundle.module`)).toBeUndefined()
  expect(made(`#if !SWIFT_PACKAGE\n${own}#endif\nlet a = Bundle.module`)).toBe(forBundle)
  expect(made('extension LocalizedStringResource.BundleDescription { fileprivate static var module: Self { .main } }\nlet a = f(.module)', process)).toBeUndefined()
  const catalog = { path: 'Resources/Localizable.xcstrings', bytes: Buffer.from(JSON.stringify({ sourceLanguage: 'en', strings: { hello: { extractionState: 'manual' } } })) }
  expect(made('let a = Text(.hello)', process, [catalog])).toBe('import Foundation\n\nextension LocalizedStringResource {\n    nonisolated static var hello: LocalizedStringResource { LocalizedStringResource("hello", defaultValue: "hello", table: "Localizable", bundle: .atURL(Bundle.module.bundleURL)) }\n}\n')
})

test('does a calculation in 64 bits where the compiler says a number is too big for an Int', () => {
  const at = '/builds/A/package/Sources/Demo/Demo/Dice.swift'
  expect(overflowsIn([
    `${at}:3:9: error: integer literal '2654435761' overflows when stored into 'Int'`,
    `\u001b[1m${at}:4:33: error: arithmetic operation '31536000 * 1000' (on type 'Int') results in an overflow\u001b[0m`,
    `${at}:5:1: error: cannot find 'x' in scope`,
    ...['/builds/A/package/Sources/Demo/../../../Mine.swift', '/builds/A/package/Sources/Demo/Demo/Other.swift', '/Mine.swift'].map(other => `${other}:1:1: error: integer literal '2654435761' overflows when stored into 'Int'`),
  ].join('\n'), new Set(['Demo/Demo/Dice.swift']))).toEqual(new Map([['Demo/Demo/Dice.swift', [{ line: 3, column: 9, type: 'Int' }, { line: 4, column: 33, type: 'Int' }]]]))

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
