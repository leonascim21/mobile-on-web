import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { describe as print, inspect } from '../src/inspect.ts'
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
  expect(target.resources).toEqual(['Todo/Assets.xcassets'])
  expect(packageTargets).toEqual([{ name: 'TodoKit', folder: 'TodoKit/Sources/TodoKit' }])
  expect(imports).toEqual(['Foundation', 'Observation', 'SwiftUI'])
  expect(missing).toEqual([])
})

test('reads Debug settings on top of the project’s', () => {
  expect(inspect(fixture).target.settings).toMatchObject({
    SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'DEBUG $(inherited)', SWIFT_VERSION: '6.0',
  })
})

test('points at what a browser doesn’t have', () => {
  writeFileSync(join(copy(), 'Todo/Extra.swift'), [
    '// import Commented', 'let text = "import Quoted"', '@preconcurrency import RoomPlan', 'import struct CarPlay.CPAlertAction',
    'class Old: NSObject { @objc func tap() { NSClassFromString("A"); go(#selector(tap)) } }', 'let apiKey = "abcdef0123456789"', '// let apiKey = "abcdef0123456789"',
    '@objc func fine() { go(#selector(fine)) }',
  ].join('\n'))
  const report = inspect(folder)
  const at = (line: number) => ({ file: 'Todo/Extra.swift', line })
  expect(report.missing).toEqual([
    { module: 'CarPlay', places: [at(4)] }, { module: 'RoomPlan', places: [at(3)] },
  ])
  expect(report.objectiveC).toEqual([at(5)])
  expect(report.secrets).toEqual([{ ...at(6), what: 'possible secret' }])
  expect(print(report)).toContain('RoomPlan\n    Todo/Extra.swift:3')
  expect(print(report)).not.toContain('abcdef')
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

test('explains projects it can’t use', () => {
  expect(() => inspect(folder)).toThrow('No Xcode project found')
  expect(() => inspect(fixture, 'Nope')).toThrow('No app target named Nope. There is: Todo')
  writeFileSync(join(folder, 'package.json'), '{ "dependencies": { "expo": "1" } }')
  expect(() => inspect(folder)).toThrow('Expo isn’t supported yet')
})

test('the built command works from another folder and leaves the project alone', () => {
  const hash = () => execFileSync('sh', ['-c', 'find . -type f -exec sha256sum {} + | sort'], { cwd: folder, encoding: 'utf8' })
  copy()
  const before = hash()
  const cli = new URL('../src/cli.ts', import.meta.url).pathname
  expect(execFileSync('node', [cli, 'inspect'], { cwd: folder, encoding: 'utf8' })).toContain('Todo: iOS app, 4 Swift files')
  expect(hash()).toBe(before)
  expect(readFileSync(join(folder, 'Todo/Unused.swift'), 'utf8')).toContain('not in the app')
})
