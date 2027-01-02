import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { describe as print, inspect, kindOf } from '../src/inspect.ts'
import { readAppTargets } from '../src/xcode/project.ts'

const fixture = new URL('../fixtures/TodoSwiftUI', import.meta.url).pathname
let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))
const copy = () => { cpSync(fixture, folder, { recursive: true }); return folder }

test('finds what the app target builds, exceptions included', () => {
  const { target, swiftFiles, packageTargets, imports, missing } = inspect(fixture)
  expect(target.name).toBe('Todo')
  // Unused.swift is left out of the app, and Shared.swift is borrowed from the widget's folder.
  expect(swiftFiles).toEqual([
    'Todo/TodoApp.swift', 'Todo/TodoScreen.swift', 'TodoKit/Sources/TodoKit/TodoList.swift', 'Widget/Shared.swift',
  ])
  expect(target.resources).toEqual(['Todo/Assets.xcassets', 'Todo/Localizable.xcstrings'])
  expect(packageTargets).toEqual([{ name: 'TodoKit', folder: 'TodoKit/Sources/TodoKit' }])
  expect(imports).toEqual(['Foundation', 'Observation', 'SwiftUI'])
  expect(missing).toEqual([])
})

test('keeps a folder reference whole, in both forms Xcode has', () => {
  cpSync(new URL('../fixtures/WebParts', import.meta.url).pathname, folder, { recursive: true })
  expect(inspect(folder).target.resources).toEqual(['Page', 'Parts/en.lproj', 'Parts/quotes.json'])
  const project = join(folder, 'Parts.xcodeproj/project.pbxproj')
  cpSync(join(folder, 'Page'), join(folder, 'Parts/More/Page'), { recursive: true })
  writeFileSync(project, readFileSync(project, 'utf8').replace('SynchronizedRootGroup; path', 'SynchronizedRootGroup; explicitFolders = (More/Page); path'))
  expect(inspect(folder).target.resources).toEqual(['Page', 'Parts/More/Page', 'Parts/en.lproj', 'Parts/quotes.json'])
})

test('reads Debug settings on top of the project’s', () => {
  expect(inspect(fixture).target.settings).toMatchObject({
    SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'DEBUG', SWIFT_VERSION: '6.0',
  })
})

test('points at what a browser doesn’t have', () => {
  writeFileSync(join(copy(), 'Todo/Extra.swift'), [
    '// import Commented', 'let text = "import Quoted"', '@preconcurrency import RoomPlan', 'import struct CarKey.CarKeyRemoteControl',
    'class Old: NSObject { @objc func tap() { NSClassFromString("A"); go(#selector(tap)) } }', 'let apiKey = "abcdef0123456789"', '// let apiKey = "abcdef0123456789"',
    '@objc func fine() { go(#selector(fine)) }',
  ].join('\n'))
  const report = inspect(folder)
  const at = (line: number) => ({ file: 'Todo/Extra.swift', line })
  expect(report.missing).toEqual([
    { module: 'CarKey', places: [at(4)] }, { module: 'RoomPlan', places: [at(3)] },
  ])
  expect(report.objectiveC).toEqual([at(5)])
  expect(report.secrets).toEqual([{ ...at(6), what: 'possible secret' }])
  expect(print(report)).toContain('RoomPlan\n    Todo/Extra.swift:3')
  expect(print(report)).not.toContain('abcdef')
})

test('doesn’t call what works simulated', () => {
  writeFileSync(join(copy(), 'Todo/Extra.swift'), 'import GameplayKit\nimport CoreBluetooth')
  const text = print(inspect(folder))
  expect(text).toMatch(/Has a browser version: .*GameplayKit/)
  expect(text).toMatch(/Simulated, because a browser can’t do it: CoreBluetooth$/m)
})

test('reads projects that list every file', () => {
  mkdirSync(join(folder, 'App.xcodeproj'))
  mkdirSync(join(folder, 'Code/Views'), { recursive: true })
  for (const file of ['Main.swift', 'Views/Home.swift', 'Views/Stray.swift', 'logo.png']) writeFileSync(join(folder, 'Code', file), '')
  writeFileSync(join(folder, 'App.xcodeproj/project.pbxproj'), `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T); };
    G = {isa = PBXGroup; children = (C); sourceTree = "<group>"; };
    C = {isa = PBXGroup; path = Code; children = (M, V, L); sourceTree = "<group>"; };
    V = {isa = PBXGroup; path = Views; children = (H, S); sourceTree = "<group>"; };
    M = {isa = PBXFileReference; path = Main.swift; sourceTree = "<group>"; };
    H = {isa = PBXFileReference; path = Home.swift; sourceTree = "<group>"; };
    S = {isa = PBXFileReference; path = Stray.swift; sourceTree = "<group>"; };
    L = {isa = PBXFileReference; path = Code/logo.png; sourceTree = SOURCE_ROOT; };
    T = {isa = PBXNativeTarget; name = App; buildPhases = (SP, RP); productType = "com.apple.product-type.application"; };
    SP = {isa = PBXSourcesBuildPhase; files = (B1, B2); };
    RP = {isa = PBXResourcesBuildPhase; files = (B3); };
    B1 = {isa = PBXBuildFile; fileRef = M; }; B2 = {isa = PBXBuildFile; fileRef = H; }; B3 = {isa = PBXBuildFile; fileRef = L; };
  }; rootObject = P; }`)
  expect(readAppTargets(join(folder, 'App.xcodeproj'))).toMatchObject([
    { name: 'App', sources: ['Code/Main.swift', 'Code/Views/Home.swift'], resources: ['Code/logo.png'] },
  ])
})

test('puts settings together as Xcode does, .xcconfig files included', () => {
  mkdirSync(join(folder, 'App.xcodeproj'))
  mkdirSync(join(folder, 'Config'))
  writeFileSync(join(folder, 'Config/App.xcconfig'), [
    '#include "Shared.xcconfig"', '#include? "Secrets.xcconfig"', 'FLAGS = $(inherited) FILE // why', 'FLAGS[sdk=iphoneos*] = $(inherited) PHONE',
    'FLAGS[sdk=macosx*] = MAC', 'FLAGS[sdk=iphoneos*][config=Release] = SHIP', 'VERSION = 2',
  ].join('\n'))
  writeFileSync(join(folder, 'Config/Shared.xcconfig'), '#include "App.xcconfig"\r\nNAME = My App\r\nVERSION = 1\r\n')
  writeFileSync(join(folder, 'App.xcodeproj/project.pbxproj'), `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T); buildConfigurationList = PL; };
    G = {isa = PBXGroup; children = (C); sourceTree = "<group>"; };
    C = {isa = PBXFileReference; path = Config/App.xcconfig; sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = App; buildConfigurationList = TL; productType = "com.apple.product-type.application"; };
    PL = {isa = XCConfigurationList; buildConfigurations = (PD); }; TL = {isa = XCConfigurationList; buildConfigurations = (TR, TD); };
    PD = {isa = XCBuildConfiguration; name = Debug; buildSettings = {FLAGS = "DEBUG $(inherited)"; SDKROOT = iphoneos; }; };
    TR = {isa = XCBuildConfiguration; name = Release; buildSettings = {FLAGS = NO; }; };
    TD = {isa = XCBuildConfiguration; name = Debug; baseConfigurationReference = C; buildSettings = {"FLAGS[sdk=iphone*]" = "$(inherited) LAST"; FLAGS = ("$(inherited)", TARGET); }; };
  }; rootObject = P; }`)
  expect({ ...readAppTargets(join(folder, 'App.xcodeproj'))[0]!.settings }).toEqual({
    FLAGS: 'DEBUG FILE PHONE TARGET LAST', NAME: 'My App', VERSION: '2', SDKROOT: 'iphoneos', PROJECT_NAME: 'App', DEVELOPMENT_LANGUAGE: 'en', CONFIGURATION: 'Debug',
  })
})

test('explains projects it can’t use', () => {
  expect(() => inspect(folder)).toThrow('No Xcode project, Expo app or React Native app found')
  expect(() => inspect(fixture, 'Nope')).toThrow('No app target named Nope. There is: Todo')
  writeFileSync(join(folder, 'package.json'), '{ "dependencies": { "react-native": "1" } }')
  expect(kindOf(folder)).toBe('react-native')
})

test('the built command works from another folder and leaves the project alone', () => {
  const hash = () => execFileSync('sh', ['-c', 'find . -type f -exec sha256sum {} + | sort'], { cwd: folder, encoding: 'utf8' })
  copy()
  const before = hash()
  const cli = new URL('../src/cli.ts', import.meta.url).pathname
  expect(execFileSync('node', [cli, 'inspect'], { cwd: folder, encoding: 'utf8' })).toContain('Todo: iOS app, 4 Swift files')
  expect(hash()).toBe(before)
  writeFileSync(join(folder, 'mobile-on-web.json'), '{ "target": "Other" }')
  expect(() => execFileSync('node', [cli, 'inspect'], { cwd: folder, encoding: 'utf8', stdio: 'pipe' })).toThrow('No app target named Other')
  expect(readFileSync(join(folder, 'Todo/Unused.swift'), 'utf8')).toContain('not in the app')
})

test('finds tokens written into the code, not the place where one is put in', () => {
  cpSync(fixture, folder, { recursive: true })
  const part = 'eyJhbGciOiJub25lIn0'
  writeFileSync(join(folder, 'Todo/Extra.swift'), [`let a = "${part}.${part}.abcdefghijkl"`, 'let b = "Bearer abcdefghij0123456789"', 'let c = "Bearer \\(token)"', `let d = "${part}"`].join('\n'))
  expect(inspect(folder).secrets).toEqual([1, 2].map(line => ({ file: 'Todo/Extra.swift', line, what: 'access token' })))
})
