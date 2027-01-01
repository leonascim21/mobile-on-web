import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { addLoosePictures, checkCode, notThere, simulatedFor, sync, withoutNamesOut } from '../src/build.ts'
import { edited } from '../src/generate/edits.ts'
import { type Gone, modulesFor } from '../src/generate/modules.ts'
import { manifest } from '../src/generate/package.ts'
import { asPod, filesOfPod, matching, moduleNameOfSpec, partsOf, type Podspec, reasonIn, settingsOfPod } from '../src/generate/pods.ts'
import { withDelegateProxies } from '../src/generate/proxies.ts'
import { commitOf, fetchArchive, fetchPackage, httpsOf, said, unpack } from '../src/generate/web.ts'
import { home } from '../src/home.ts'
import { asJson, describe, inspect } from '../src/inspect.ts'
import { notices, reportFor } from '../src/report.ts'
import { textsOf } from '../src/texts.ts'
import { findPodfile, moduleOfPod, readLock } from '../src/xcode/podfile.ts'
import { double, model } from './mlmodel.ts'

let folder: string
beforeEach(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), 'mobile-on-web-')))
  vi.stubEnv('MOBILE_ON_WEB_HOME', join(folder, 'home'))
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); rmSync(folder, { recursive: true }) })

const write = (path: string, text = '') => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
  return join(folder, path)
}
const git = (at: string, ...args: string[]) => execFileSync('git', ['-C', at, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { encoding: 'utf8' }).trim()
/** Files on the "web": a folder with git in it. Returns its address and commit. */
const onWeb = (name: string, files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) write(`web/${name}.git/${path}`, text)
  const at = join(folder, 'web', `${name}.git`)
  if (!existsSync(join(at, '.git'))) git(at, 'init', '--quiet')
  git(at, 'add', '-A')
  git(at, 'commit', '--quiet', '-m', 'One')
  return { url: at, commit: git(at, 'rev-parse', 'HEAD') }
}

/** A Podfile.lock as `pod install` writes it. */
const lockOf = (pods: Record<string, string[]>, sources: Record<string, Record<string, string>> = {}, checkouts: Record<string, Record<string, string>> = {}, more = '') => {
  const map = (all: Record<string, Record<string, string>>) => Object.entries(all).map(([name, values]) => `  ${name}:\n${Object.entries(values).map(([key, value]) => `    :${key}: ${value}\n`).join('')}`).join('')
  return `PODS:\n${Object.entries(pods).map(([name, needs]) => `  - ${/[+:]/.test(name) ? `"${name}"` : name}${needs.length ? `:\n${needs.map(need => `    - ${need}\n`).join('')}` : '\n'}`).join('')}
DEPENDENCIES:\n  - Something\n\nEXTERNAL SOURCES:\n${map(sources)}\nCHECKOUT OPTIONS:\n${map(checkouts)}\n${more}COCOAPODS: 1.16.2\n`
}
/** Podspecs the way the public list has them, as if they had been downloaded. */
const listed = (spec: Podspec) => write(`home/packages/podspecs/${spec.name}-${spec.version}.podspec.json`, JSON.stringify(spec))
const app = (code: string, lock?: string, more = '') => {
  write('App/App.xcodeproj/project.pbxproj', `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T); buildConfigurationList = CL; }; G = {isa = PBXGroup; children = (S); sourceTree = "<group>"; };
    S = {isa = PBXFileSystemSynchronizedRootGroup; path = App; sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = App; productType = "com.apple.product-type.application"; fileSystemSynchronizedGroups = (S); };
    CL = {isa = XCConfigurationList; buildConfigurations = (C); }; C = {isa = XCBuildConfiguration; name = Debug; buildSettings = {SWIFT_VERSION = 6.0; ${more}}; };
  }; rootObject = P; }`)
  write('App/App/Main.swift', code)
  write('App/Podfile', 'raise "never run"')
  if (lock) write('App/Podfile.lock', lock)
  return inspect(join(folder, 'App'))
}
const collect = async (report: ReturnType<typeof inspect>, overrides: Record<string, string | null> = {}, gone: Gone = new Map()) => {
  const modules = await modulesFor(report, new Map(Object.entries(overrides)), 'swift', async () => [], gone)
  return { modules, gone, named: (name: string) => modules.find(module => module.name === name) }
}

test('reads a Podfile.lock', () => {
  const pods = readLock(`PODS:
  - Kit/Core (1.2.0)
  - Kit/Rx (1.2.0):
    - Kit/Core
    - RxSwift (~> 6.0)
  - "NSObject+Rx (5.2.2)":
    - RxSwift (~> 6.2)
  - Own (0.1)
  - RxSwift (6.5.0)
  - Fork (2.0)

DEPENDENCIES:
  - Own (from \`../Own\`)

SPEC REPOS:
  https://github.com/CocoaPods/Specs.git:
    - RxSwift
  trunk:
    - "NSObject+Rx"
  https://example.com/Specs.git:
    - Kit

EXTERNAL SOURCES:
  Fork:
    :branch: main
    :git: https://example.com/fork.git
  Own:
    :path: "../Own"

CHECKOUT OPTIONS:
  Fork:
    :commit: ${'a'.repeat(40)}
    :git: https://example.com/fork.git

SPEC CHECKSUMS:
  Kit: abc
  "NSObject+Rx": def

PODFILE CHECKSUM: 0

COCOAPODS: 1.16.2
`)
  expect([...pods.values()]).toEqual([
    { name: 'Kit', version: '1.2.0', specs: ['Kit/Core', 'Kit/Rx'], needs: ['RxSwift'], list: 'https://example.com/Specs.git', checksum: 'abc' },
    { name: 'NSObject+Rx', version: '5.2.2', specs: ['NSObject+Rx'], needs: ['RxSwift'], checksum: 'def' },
    { name: 'Own', version: '0.1', specs: ['Own'], needs: [], source: { path: '../Own' } },
    { name: 'RxSwift', version: '6.5.0', specs: ['RxSwift'], needs: [] },
    { name: 'Fork', version: '2.0', specs: ['Fork'], needs: [], source: { branch: 'main', git: 'https://example.com/fork.git' }, checkout: { commit: 'a'.repeat(40), git: 'https://example.com/fork.git' } },
  ])
  expect(() => readLock('PODS:\n<<<<<<< HEAD\n')).toThrow('pod install')
  expect(['NSObject+Rx', 'Toast-Swift', '1PasswordExtension', 'FontAwesome.swift'].map(moduleOfPod)).toEqual(['NSObject_Rx', 'Toast_Swift', '_1PasswordExtension', 'FontAwesome_swift'])
})

test('finds the Podfile of a project, and whether the Pods folder goes with it', () => {
  const xcodeproj = join(folder, 'ios/App.xcodeproj')
  mkdirSync(xcodeproj, { recursive: true })
  expect(findPodfile(xcodeproj, folder)).toBeUndefined()
  write('Podfile')
  expect(findPodfile(xcodeproj, folder)).toEqual({ folder, isInstalled: false })
  expect(findPodfile(xcodeproj, join(folder, 'ios'))).toBeUndefined()
  write('Podfile.lock', lockOf({ 'Kit (1.0)': [] }))
  expect(findPodfile(xcodeproj, folder)).toMatchObject({ isInstalled: false })
  write('Pods/Manifest.lock', lockOf({ 'Kit (1.0)': [] }))
  expect(findPodfile(xcodeproj, folder)).toMatchObject({ isInstalled: true })
})

test('reads patterns as CocoaPods does', () => {
  const files = ['A.swift', 'Src/B.swift', 'Src/B.h', 'Src/B.m', 'Src/Deep/C.swift', 'Src/.hidden.swift', 'Src/x+y.swift', 'Src/notes.txt', 'Res/a.xib'], folders = ['Src', 'Src/Deep', 'Res', 'Res/P.xcassets']
  const find = (pattern: string, ...more: [string?, boolean?]) => matching([pattern], { files, folders }, ...more).sort()
  expect(find('Src/**/*.swift')).toEqual(['Src/B.swift', 'Src/Deep/C.swift', 'Src/x+y.swift'])
  expect(find('**/*.{h,m}')).toEqual(['Src/B.h', 'Src/B.m'])
  expect(find('Src/*.{swift}')).toEqual(['Src/B.swift', 'Src/x+y.swift'])
  expect(find('src/b.*')).toEqual(['Src/B.h', 'Src/B.m', 'Src/B.swift'])
  expect(find('Src/[BC].[hm]')).toEqual(['Src/B.h', 'Src/B.m'])
  expect(find('Src/?.swift')).toEqual(['Src/B.swift'])
  expect(find('Src/{Deep,Other}/**/*')).toEqual(['Src/Deep/C.swift'])
  expect(find('Src/x+y.swift')).toEqual(['Src/x+y.swift'])
  expect(find('Src', '*{.h,.swift}')).toEqual(['Src/B.h', 'Src/B.swift', 'Src/x+y.swift'])
  expect(find('Src')).toEqual([])
  expect(find('Res/*', undefined, true)).toEqual(['Res/P.xcassets', 'Res/a.xib'])
})

test('takes the parts of a pod that are used', () => {
  const spec = { name: 'Kit', subspecs: [{ name: 'Core', source_files: 'Core/*.swift' }, { name: 'Mac', platforms: { osx: '10.0' } }, { name: 'Deep', subspecs: [{ name: 'Er' }] }] }
  expect(partsOf(['Kit/Core', 'Kit/Mac', 'Kit/Deep/Er', 'Kit/Tests'], spec).map(part => part.map(one => one.name))).toEqual([['Kit', 'Core'], ['Kit', 'Deep', 'Er']])
  expect(partsOf(['Kit'], { name: 'Kit', platforms: { ios: '12.0' } })).toHaveLength(1)
  expect([moduleNameOfSpec({}, 'A-B'), moduleNameOfSpec({ header_dir: 'C-D' }, 'A'), moduleNameOfSpec({ module_name: 'E' }, 'A')]).toEqual(['A_B', 'C_D', 'E'])
})

test('says what a podspec alone rules out', () => {
  const reason = (spec: Podspec) => reasonIn([[spec]])
  expect(reason({ vendored_frameworks: 'Kit.xcframework' })).toBe('only has it as a finished program for iPhones')
  expect(reason({ source_files: 'include/*.h', ios: { vendored_libraries: 'lib.a' } })).toBe('only has it as a finished program for iPhones')
  expect(reason({ source_files: ['Kit/**/*.{h,m}'] })).toBe('has it in Objective-C')
  expect(reason({})).toBe('has no code of its own')
  expect([{ source_files: 'Kit' }, { source_files: 'Kit/*.{h,m,swift}' }, { source_files: 'Kit/**/*', vendored_frameworks: 'A.framework' }].map(reason)).toEqual([undefined, undefined, undefined])
})

test('gives a pod the settings Xcode would', () => {
  const settings = (spec: Podspec, version?: string) => settingsOfPod([[spec]], version)
  expect(settings({ swift_versions: ['5.0', '6.0'] })).toEqual(['.swiftLanguageMode(.v5)', '.define("COCOAPODS")'])
  expect(settings({ swift_versions: '6.0' })).toContain('.swiftLanguageMode(.v6)')
  expect(settings({}, '6.0')).toContain('.swiftLanguageMode(.v6)')
  expect(settings({ swift_version: '5', pod_target_xcconfig: { SWIFT_ACTIVE_COMPILATION_CONDITIONS: '$(inherited) ONE', OTHER_SWIFT_FLAGS: '-D TWO' }, ios: { pod_target_xcconfig: { SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'THREE' } } }))
    .toEqual(expect.arrayContaining(['.define("ONE")', '.define("TWO")', '.define("THREE")']))
  expect(asPod('#if SWIFT_PACKAGE && !A\nlet a = SWIFT_PACKAGE\n  #elseif !SWIFT_PACKAGE\n#endif')).toBe('#if false && !A\nlet a = SWIFT_PACKAGE\n  #elseif !false\n#endif')
})

test('puts resources where an app has them', () => {
  for (const path of ['Src/A.swift', 'Src/View.xib', 'Res/en.lproj/Kit.strings', 'Res/Pic.xcassets/a.imageset/Contents.json', 'Res/deep/data.json', 'Res/Model.xcdatamodeld/M.xcdatamodel/contents', 'Res/shared.txt']) write(`pod/${path}`)
  const at = join(folder, 'pod'), { code, places, copies, resources } = filesOfPod(at, [[{ name: 'Kit', source_files: 'Src/**/*', resources: ['Res/**/*.json', 'Res/shared.txt'], resource_bundles: { Stuff: ['Res/*.lproj', 'Res/*.xcassets', 'Res/*.xcdatamodeld', 'Res/shared.txt'] } }]], true)
  const short = (path: string) => path.slice(at.length + 1)
  expect(code.map(short)).toEqual(['Src/A.swift'])
  expect(Object.fromEntries([...places].map(([from, to]) => [short(from), short(to)]))).toEqual({
    'Src/View.xib': 'PodResources/View.xib', 'Res/deep/data.json': 'PodResources/data.json', 'Res/shared.txt': 'PodResources/shared.txt',
    'Res/Pic.xcassets/a.imageset/Contents.json': 'PodResources/Res/Pic.xcassets/a.imageset/Contents.json',
    'Res/en.lproj/Kit.strings': 'PodResources/Stuff.bundle/en.lproj/Kit.strings',
    'Res/Model.xcdatamodeld/M.xcdatamodel/contents': 'PodResources/Stuff.bundle/Model.xcdatamodeld/M.xcdatamodel/contents', 'Res/Model.xcdatamodeld': 'PodResources/Stuff.bundle/Model.xcdatamodeld',
  })
  expect(copies.map(([from, to]) => [short(from), short(to)])).toContainEqual(['Res/shared.txt', 'PodResources/Stuff.bundle/shared.txt'])
  expect(resources[0]!.files.map(short)).not.toContain('Res/Model.xcdatamodeld')
})

test('doesn’t read what a link in a pod from the web leads to', () => {
  write('secret.swift', 'secret')
  write('pod/A.swift')
  symlinkSync('../secret.swift', join(folder, 'pod/B.swift'))
  symlinkSync('A.swift', join(folder, 'pod/C.swift'))
  const names = (isFromWeb: boolean) => filesOfPod(join(folder, 'pod'), [[{ name: 'Kit', source_files: '*.swift' }]], isFromWeb).code.map(path => path.slice(-7))
  expect(names(true)).toEqual(['A.swift', 'C.swift'])
  expect(names(false)).toEqual(['A.swift', 'B.swift', 'C.swift'])
})

test('unpacks an archive without leaving its folder', async () => {
  const make = (name: string, code: string) => { const path = join(folder, name); execFileSync('python3', ['-I', '-c', code, path]); return path }
  const tar = make('kit.tgz', `import io, sys, tarfile
with tarfile.open(sys.argv[1], 'w:gz') as out:
    def add(name, text=b'x', link=None):
        one = tarfile.TarInfo(name); one.size = 0 if link else len(text)
        if link: one.type = tarfile.SYMTYPE; one.linkname = link
        out.addfile(one, None if link else io.BytesIO(text))
    add('kit-1/A.swift'); add('kit-1/out.swift', link='../../secret.txt'); add('kit-1/up', link='..'); add('kit-1/back.swift', link='../kit-1/A.swift'); add('kit-1/own', link='.')`)
  write('secret.txt', 'secret')
  const flat = await unpack(tar, join(folder, 'one'), true)
  expect(existsSync(join(flat, 'A.swift'))).toBe(true)
  // Some versions of tar leave a file with the link's text there.
  const out = join(flat, 'out.swift')
  expect(existsSync(out) && readFileSync(out, 'utf8')).not.toBe('secret')
  // What leads back by way of the folder around it leads elsewhere once the pod is where it is kept.
  expect(['up', 'back.swift', 'own'].map(name => existsSync(join(flat, name)))).toEqual([false, false, true])
  const zip = make('kit.zip', `import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w') as out:
    out.writestr('kit/A.swift', 'x'); out.writestr('../../escaped.txt', 'x')`)
  expect(await unpack(zip, join(folder, 'two'), false)).toBe(join(folder, 'two'))
  expect([existsSync(join(folder, 'two/kit/A.swift')), existsSync(join(folder, 'escaped.txt')), existsSync(join(folder, '../escaped.txt'))]).toEqual([true, false, false])
})

test('keeps the commit a tag had', async () => {
  const { url, commit } = onWeb('kit', { 'A.swift': 'one' })
  git(url, 'tag', '-a', '1.0', '-m', 'One')
  expect(await commitOf('Kit', url, { tag: '1.0' })).toBe(commit)
  onWeb('kit', { 'A.swift': 'two' })
  git(url, 'tag', '-f', '1.0')
  expect(await commitOf('Kit', url, { tag: '1.0' })).toBe(commit)
  await expect(commitOf('Kit', url, { tag: '2.0' })).rejects.toThrow('no longer has the tag 2.0')
  expect(['git://github.com/a/b.git', 'http://example.com/b.git', 'http://github.com/a/b'].map(httpsOf)).toEqual(['https://github.com/a/b.git', 'http://example.com/b.git', 'https://github.com/a/b'])
})

test('finds the pictures of a pod by their names', () => {
  for (const name of ['K.bundle/star.png', 'K.bundle/star@2x.png', 'K.bundle/star~ipad.png', 'K.bundle/sun@3x.jpg', 'K.bundle/en.lproj/flag.png', 'A.xcassets/moon.imageset/moon.png', 'note.txt']) write(`pictures/${name}`, name)
  addLoosePictures(join(folder, 'pictures'), readdirSync(join(folder, 'pictures'), { recursive: true, encoding: 'utf8' }).sort(), join(folder, 'Loose.xcassets'))
  expect(readdirSync(join(folder, 'Loose.xcassets')).sort()).toEqual(['star.imageset', 'sun.imageset'])
  expect(JSON.parse(readFileSync(join(folder, 'Loose.xcassets/star.imageset/Contents.json'), 'utf8')).images).toEqual([
    { filename: 'star.png', idiom: 'universal', scale: '1x' }, { filename: 'star@2x.png', idiom: 'universal', scale: '2x' }])
})

test('builds the pods an app needs, and no others', async () => {
  const kit = onWeb('kit', { 'Sources/Kit.swift': 'import Helpers\n#if SWIFT_PACKAGE\nimport KitObjC\n#endif\npublic struct Kit {}', 'Sources/Old.swift': 'no', 'Tests/T.swift': 'no', LICENSE: 'free' })
  const specs = (name: string, more: object) => write(`App/Pods/Local Podspecs/${name}.podspec.json`, JSON.stringify({ name, version: '1.0', source: { git: 'git@example.com:x.git', tag: '1.0' }, ...more }))
  specs('Kit', { source_files: 'Sources/**/*.swift', exclude_files: 'Sources/Old.swift' })
  specs('Help-Kit', { module_name: 'Helpers', source_files: 'Code', resource_bundles: { Words: ['Texts/*.lproj'] } })
  write('Help/Code/H.swift', 'import UIKit\npublic let help = 1')
  specs('Near', { source_files: 'Code' })
  write('App/Near/Code/N.swift', 'public let near = 1')
  write('Help/Texts/en.lproj/W.strings', '"hi" = "Hello";')
  const report = app('import SwiftUI\nimport Kit\nimport Near\n#if COCOAPODS\n#endif', lockOf({ 'Help-Kit (1.0)': [], 'Kit (1.0)': ['Help-Kit'], 'Linter (3.0)': [], 'Near (1.0)': [] },
    { Near: { path: 'Near' }, 'Help-Kit': { path: '../Help' }, Kit: { git: kit.url, tag: '1.0' } }, { Kit: { git: kit.url, commit: kit.commit } }))
  expect(describe(report)).toContain('Help-Kit 1.0, Kit 1.0, Linter 3.0, Near 1.0')
  const { modules, named, gone } = await collect(report)
  expect(gone.size).toBe(0)
  expect(modules.filter(module => module.isPod).map(module => module.name).sort()).toEqual(['Helpers', 'Kit', 'Near'])
  expect([...named('Kit')!.files.keys()].filter(file => !file.startsWith('MobileOnWeb/'))).toEqual(['_packages/Kit/Sources/Kit.swift'])
  expect(named('Kit')).toMatchObject({ uses: ['Helpers'], from: { identity: 'Kit', version: '1.0', revision: kit.commit } })
  expect(named('Kit')!.files.get('_packages/Kit/Sources/Kit.swift')).toContain('#if false')
  expect(named('Helpers')!.from).toBeUndefined()
  expect([...named('Helpers')!.files.keys()].join()).toMatch(/PodResources\/Words\.bundle\/en\.lproj\/W\.strings/)
  expect(modules.at(-1)).toMatchObject({ name: 'App', uses: ['Kit', 'Near'] })
  expect(modules.at(-1)!.settings).toContain('.define("COCOAPODS")')
  expect(manifest(modules, { frameworks: '/web', enabled: [], javaScriptKit: '1' })).toMatch(/name: "Helpers"[^]*?exclude: \["[^"]*PodResources"\]/)
  const { bundles } = await textsOf(report.base, report.target, modules, {})
  expect(bundles.map(one => one.name)).toContain('Words')
  checkCode(report, { arguments: [], overrides: new Map(), requests: [], live: [] }, modules, gone)
  const text = reportFor({ name: 'App', report, config: { arguments: [], overrides: new Map(), requests: [], live: [] }, bytes: 1, wasm: Buffer.from(''), lost: [], fast: false, simulated: [], chosen: false, pods: [named('Kit')!.from!] } as any)
  expect(text).toMatch(/## Pods from CocoaPods\n\n- \[Kit\]\([^)]*\) 1\.0/)
})

test('takes the Pods folder when it goes with the lock', async () => {
  const lock = lockOf({ 'Kit (1.0)': [] })
  listed({ name: 'Kit', version: '1.0', source: { git: 'https://example.com/none.git', tag: '1.0' }, source_files: '*.swift' })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Kit/Kit.swift', 'public struct Kit {}')
  const { named } = await collect(app('import Kit', lock))
  expect(named('Kit')!.files.has('_packages/Kit/Kit.swift')).toBe(true)
  write('App/App/Main2.swift', 'import Kit')
  const { named: changed } = await collect(inspect(join(folder, 'App')), { '_packages/Kit/Kit.swift': write('Mine.swift', 'public struct Mine {}') })
  expect(changed('Kit')!.files.get('_packages/Kit/Kit.swift')).toContain('Mine')
})

test('says which pods can’t be built, and why', async () => {
  const lock = lockOf({ 'Chart-Engine (1.0)': [], 'Closed (2.0)': [], 'Mixed (1.0)': [], 'Toast (4.0)': [] })
  listed({ name: 'Chart-Engine', version: '1.0', module_name: 'Engine', source: {}, source_files: 'Src/*.{h,m}' })
  listed({ name: 'Closed', version: '2.0', source: {}, vendored_frameworks: 'Frameworks/ClosedKit.xcframework' })
  listed({ name: 'Mixed', version: '1.0', source: {}, source_files: 'Src' })
  listed({ name: 'Toast', version: '4.0', module_name: 'Other', source: {}, source_files: '*.m' })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Mixed/Src/A.swift')
  write('App/Pods/Mixed/Src/B.m')
  const report = app('import ClosedKit\nimport Engine\nimport Mixed', lock), { gone, modules } = await collect(report)
  expect(Object.fromEntries(gone)).toEqual({
    Engine: 'the pod Chart-Engine has it in Objective-C', ClosedKit: 'the pod Closed only has it as a finished program for iPhones',
    Mixed: 'the pod Mixed has a part of it in Objective-C, such as _packages/Mixed/Src/B.m',
  })
  expect(() => checkCode(report, { arguments: [], overrides: new Map(), requests: [], live: [] }, modules, gone)).toThrow('Engine: the pod Chart-Engine has it in Objective-C')
  expect(notThere(gone)[1]).toBe('`Engine` isn’t in the demo: the pod Chart-Engine has it in Objective-C. Code that asks for it with `#if canImport` is left out.')
  const without = await collect(report, { '_packages/Mixed/Src/B.m': null })
  expect(without.named('Mixed')).toBeDefined()
})

test('names a pod with C code in a header, if its Swift uses it', async () => {
  const lock = lockOf({ 'Base (1.0)': [] })
  listed({ name: 'Base', version: '1.0', source: {}, source_files: 'Src/*' })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Base/Src/A.swift', '// open\npublic func start() { _register(1) }')
  const header = write('App/Pods/Base/Src/config.h', '#ifdef __cplusplus\nextern "C" {\n#endif\n#define TWICE(a) \\\n  f(a) {\n/* int start(void) { } */\nint start(void);\ntypedef struct { int a; } One;\nstatic inline __attribute__((unused)) int open(int a) { return start(a); }\n')
  const report = app('import Base', lock)
  expect((await collect(report)).named('Base')).toBeDefined()
  writeFileSync(header, 'typedef void(*callback)(int a);\n/** Says more. */\nstatic inline void\n_register(callback one) {\n  if (one) { one(1); }\n}\n')
  expect((await collect(report)).gone.get('Base')).toBe('the pod Base has a part of it in C, such as _packages/Base/Src/config.h')
  expect((await collect(report, { '_packages/Base/Src/A.swift': null })).named('Base')).toBeDefined()
})

test('says what to do about a pod it can’t find', async () => {
  await expect(collect(app('import Kit'))).rejects.toThrow('Run “pod install” once')
  await expect(collect(app('import SwiftUI'))).resolves.toBeDefined()
  // A line that may not count is for the compiler.
  for (const condition of ['BETA', 'swift(<5)', 'canImport(Kit)']) await expect(collect(app(`import SwiftUI\n#if ${condition}\nimport Kit\n#endif`))).resolves.toBeDefined()
  await expect(collect(app('#if BETA\nimport Kit\n#endif', undefined, 'SWIFT_ACTIVE_COMPILATION_CONDITIONS = BETA;'))).rejects.toThrow('The app uses Kit')
  const other = write('Other.swift', '#if BETA\nimport Box\n#endif\nimport Kit')
  await expect(collect(app('import SwiftUI'), { 'App/Main.swift': other })).rejects.toThrow('The app uses Kit,')
  await expect(collect(app('import Kit', lockOf({ 'Kit (1.0)': [] }, { Kit: { path: '../Kit' } })))).rejects.toThrow('The podspec of Kit is in Ruby')
  await expect(collect(app('import Kit', lockOf({ 'Kit (1.0)': [] }, {}, {}, 'SPEC REPOS:\n  https://example.com/Specs.git:\n    - Kit\n\n')))).rejects.toThrow('list of its own (https://example.com/Specs.git)')
  const { gone } = await collect(app('import Elsewhere', lockOf({ 'Kit (1.0)': [] }, { Kit: { path: '../Kit' } })))
  expect(gone.get('Elsewhere')).toContain('it may be in the pod Kit')
})

test('uses our stand-ins only for the pods they are for', async () => {
  const lock = lockOf({ 'Firebase/Analytics (10.0)': ['FirebaseAnalytics'], 'FirebaseAnalytics (10.0)': [], 'MyCore (1.0)': [] })
  listed({ name: 'MyCore', version: '1.0', module_name: 'FirebaseCrashlytics', source: {}, source_files: '*.m' })
  const { named, gone } = await collect(app('import FirebaseAnalytics\nimport FirebaseCrashlytics', lock))
  expect(named('FirebaseAnalytics')!.isPretended).toBe(true)
  expect(gone.get('FirebaseCrashlytics')).toBe('the pod MyCore has it in Objective-C')
})

test('gives the proxies of RxCocoa the methods of their delegates', () => {
  const lists = join(home().frameworks, 'Packages/Kit/Sources').slice(folder.length + 1)
  write(`${lists}/Lists.swift`, `#if canImport(ObjectiveC)
@objc public protocol UITableViewDelegate { }
#else
@preconcurrency @MainActor
public protocol UITableViewDelegate: UIScrollViewDelegate {
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath)
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat
    func rows() -> Int
}
extension UITableViewDelegate {
    public func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {}
    public func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat { 44 }
}
#endif`)
  write(`${lists}/Scroll.swift`, 'public protocol UIScrollViewDelegate { func scrollViewDidScroll(_ scrollView: UIScrollView) }')
  const kit = new Map<string, string | Uint8Array>([['Proxy.swift', `open class ListProxy: DelegateProxy<UITableView, UITableViewDelegate>, DelegateProxyType {}
extension ListProxy: UITableViewDelegate { public func scrollViewDidScroll(_ scrollView: UIScrollView) {} }`]]), other = new Map<string, string | Uint8Array>([['A.swift', 'class A: B {}']])
  withDelegateProxies([kit, other])
  const text = kit.get('Proxy.swift') as string
  expect(text).toContain('public func tableView(_ a0: UITableView, didSelectRowAt a1: IndexPath) {')
  expect(text).toContain('_methodInvoked(Selector("tableView:didSelectRowAt:"), withArguments: values)')
  expect(text).toContain('public func tableView(_ a0: UITableView, heightForRowAt a1: IndexPath) -> CGFloat {\n        ((_forwardToDelegate as? any UITableViewDelegate) ?? _NoUITableViewDelegateForListProxy())')
  expect(text).toContain('UITableViewDelegate {\n    func rows() -> Int { fatalError() }\n    func scrollViewDidScroll(')
  expect(text).not.toContain('public func scrollViewDidScroll(_ a0')
  expect(other.get('A.swift')).toBe('class A: B {}')
  // The frameworks say these themselves.
  for (const [file, text] of [['Reactive.swift', 'extension NSObject: ReactiveCompatible { }'], ['UIApplication+Rx.swift', 'post(UIApplication.userDidTakeScreenshotNotification)'], ['RxCocoa.swift', 'NSNull().isEqual(object)']]) expect(edited('rxswift', `_packages/rxswift/${file}`, text!)).toBe(text)
  expect(edited('rxswift', '_packages/rxswift/NSObject+Rx.swift', '#if !DISABLE_SWIZZLING && !os(Linux)\nextension Reactive where Base: NSObject {}\n#endif')).toContain('#if false && !os(Linux)\nextension Reactive where Base: _KeyValueCodingAndObserving {}')
})

test('takes no names from a podspec that lead out of the build’s folder', async () => {
  write('pod/a.txt')
  const bundle = (name: string) => () => filesOfPod(join(folder, 'pod'), [[{ name: 'Kit', resource_bundles: { [name]: ['a.txt'] } }]], true)
  for (const name of ['../../out', 'a/b', 'a\\b', '..', '.', '']) expect(bundle(name)).toThrow('is no name for a bundle')
  expect(bundle('Kit Stuff+1')).not.toThrow()
  for (const name of ['../../out', 'a b', '', 5]) expect(() => moduleNameOfSpec({ module_name: name }, 'Kit')).toThrow(`The podspec of Kit can’t be used: “${name}” is no name for a module`)
  listed({ name: 'Kit', version: '1.0', source: {}, source_files: '*.swift', resource_bundles: { '../../out': 'a.txt' } })
  const lock = lockOf({ 'Kit (1.0)': [] })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Kit/A.swift')
  await expect(collect(app('import Kit', lock))).rejects.toThrow('The podspec of Kit can’t be used: “../../out” is no name for a bundle')
})

test('writes no file outside the folder it is for', () => {
  write('work/kept.txt', 'kept')
  for (const name of ['../out.txt', 'a/../../out.txt', join(folder, 'out.txt'), '../work2/a.txt', '']) {
    expect(() => sync(join(folder, 'work'), new Map([['new.txt', 'new'], [name, 'x']]))).toThrow('outside the build’s folder')
  }
  expect([readdirSync(join(folder, 'work')), existsSync(join(folder, 'out.txt'))]).toEqual([['kept.txt'], false])
  sync(join(folder, 'work'), new Map([['a/..b.txt', 'new']]))
  expect(readdirSync(join(folder, 'work'))).toEqual(['a'])
})

test('has git stay on https', async () => {
  const list = join(folder, 'calls.txt'), fake = write('bin/git', `#!/bin/sh\necho "$@" >> '${list}'\ncase "$*" in *https:*) exit 1;; esac\n`)
  chmodSync(fake, 0o755)
  vi.stubEnv('PATH', `${dirname(fake)}:${process.env.PATH}`)
  await expect(commitOf('Kit', 'https://example.com/kit.git', { tag: '1.0' })).rejects.toThrow()
  await expect(fetchPackage({ identity: 'kit', url: 'https://example.com/kit.git', revision: 'a'.repeat(40) })).rejects.toThrow()
  const calls = readFileSync(list, 'utf8').split('\n').filter(line => line.includes('https://example.com'))
  expect(calls.length).toBeGreaterThan(1)
  for (const call of calls) expect(call).toMatch(/-c protocol\.http\.allow=never /)
})

test('says nothing of a token', () => {
  const token = 'https://ci:glpat-secret@example.com/acme/Kit.git'
  expect(said(`fatal: unable to access '${token}/': no; see https://ci:glpat-secret@example.com/acme/Part.git`, [token])).toBe('fatal: unable to access \'https://example.com/acme/Kit.git/\': no; see https://example.com/acme/Part.git')
  const report = app('import Kit', lockOf({ 'Kit (1.0)': [], 'Fork (1.0)': [] }, { Fork: { git: token, tag: '1' } }, { Fork: { git: token, commit: 'a'.repeat(40) } }, `SPEC REPOS:\n  ${token}:\n    - Kit\n\n`), 'API_KEY = hidden;')
  const text = asJson(report)
  expect(JSON.parse(text).podfile.pods).toMatchObject([{ list: 'https://example.com/acme/Kit.git' }, { source: { git: 'https://example.com/acme/Kit.git' } }])
  expect(text).not.toMatch(/glpat|hidden/)
  return expect(collect(report)).rejects.toThrow(expect.objectContaining({ message: expect.not.stringContaining('glpat') }))
})

test('leaves out the headers a pod is downloaded with', () => {
  const lock = `${lockOf({ 'Kit (1.0)': [] })}`.replace('EXTERNAL SOURCES:\n', "EXTERNAL SOURCES:\n  Kit:\n    :headers:\n    - 'Authorization: Basic c2VjcmV0'\n    :http: https://example.com/Kit.zip\n")
    .replace('CHECKOUT OPTIONS:\n', "CHECKOUT OPTIONS:\n  Kit:\n    :headers:\n    - 'Authorization: Basic c2VjcmV0'\n    :http: https://example.com/Kit.zip\n    :type: zip\n")
  const text = asJson(app('import Kit', lock))
  expect(text).not.toMatch(/Authorization|c2VjcmV0/)
  expect(JSON.parse(text).podfile.pods[0]).toMatchObject({ source: { http: 'https://example.com/Kit.zip' }, checkout: { http: 'https://example.com/Kit.zip', type: 'zip' } })
})

test('isn’t held up by the patterns of a podspec', () => {
  const files = [`${'a/'.repeat(40)}${'a'.repeat(200)}.txt`, 'a.swift'], find = (...patterns: any[]) => matching(patterns, { files, folders: [] })
  expect(find(`${'**/'.repeat(30)}*.swift`)).toEqual(['a.swift'])
  expect(find(`${'**/a/'.repeat(12)}${'*a'.repeat(20)}*.swift`)).toEqual([])
  expect(find('[z-a].swift', '[a.swift')).toEqual([])
  expect(() => find('{a,b}'.repeat(20))).toThrow('stands for too many names')
  expect(() => reasonIn([[{ source_files: 5 }]])).not.toThrow()
  // Each `**` once more in a row took its time with every file.
  const many = Array.from({ length: 2000 }, (_, index) => `${'folder/'.repeat(20)}${index}.swift`), started = Date.now()
  expect(matching([`${'**/'.repeat(600)}x`, `${'**/*/'.repeat(390)}x`], { files: many, folders: [] })).toEqual([])
  expect(Date.now() - started).toBeLessThan(5000)
  expect(() => find('**/'.repeat(3000))).toThrow('is too long for the name of a file')
  expect(() => find(5)).toThrow('it has 5 where a file’s name should be')
})

test('leaves out what is no file', () => {
  write('pod/A.swift')
  execFileSync('mkfifo', [join(folder, 'pod/B.swift')])
  expect(filesOfPod(join(folder, 'pod'), [[{ name: 'Kit', source_files: '*.swift' }]], true).code).toEqual([join(folder, 'pod/A.swift')])
})

test('leaves a pod of the project itself alone that is called like a well-known one', async () => {
  const lock = lockOf({ 'Fabric (1.0)': [], 'Reachability (1.0)': [], 'Toast (1.0)': [] }, { Fabric: { path: 'Own/Fabric' }, Reachability: { path: 'Own/Reachability' }, Toast: { path: 'Own/Toast' } })
  for (const name of ['Fabric', 'Reachability', 'Toast']) write(`App/Pods/Local Podspecs/${name}.podspec.json`, JSON.stringify({ name, version: '1.0', source_files: 'Src/**/*.{swift,h,m}' }))
  write('App/Pods/Manifest.lock', lock)
  write('App/Own/Fabric/Src/A.swift', 'public let own = 1')
  write('App/Own/Toast/Src/A.swift', 'public let own = 1')
  // This one is a copy of the library.
  write('App/Own/Reachability/Src/Reachability.m')
  const { named } = await collect(app('import Fabric\nimport Reachability\nimport Toast', lock))
  expect(['Fabric', 'Reachability', 'Toast'].map(name => !!named(name)?.isPretended)).toEqual([false, true, false])
  expect([...named('Toast')!.files.keys()].some(file => file.endsWith('Own/Toast/Src/A.swift'))).toBe(true)
})

test('does the same for one from a private list or an address, if it is in the Pods folder', async () => {
  const lists = 'SPEC REPOS:\n  https://example.com/Specs.git:\n    - Toast\n\n', git = { git: 'https://example.com/Toast.git', tag: '1.0' }
  for (const [lock, more] of [[lockOf({ 'Toast (1.0)': [] }, { Toast: git }), ''], [lockOf({ 'Toast (1.0)': [] }, {}, {}, lists), lists]] as const) {
    rmSync(join(folder, 'App'), { recursive: true, force: true })
    write('App/Pods/Toast/Toast.swift', 'public let ownToast = 1')
    write('App/Pods/Manifest.lock', lock)
    if (more) write('App/Pods/Pods.xcodeproj/project.pbxproj', podsProject({ Toast: ['Toast/Toast.swift'] }))
    else write('App/Pods/Local Podspecs/Toast.podspec.json', JSON.stringify({ name: 'Toast', version: '1.0', source_files: '*.swift' }))
    const toast = (await collect(app('import Toast', lock))).named('Toast')!
    expect([toast.isPretended, [...toast.files.values()].join()]).toEqual([undefined, 'public let ownToast = 1'])
    // One that is in Objective-C is the library, from wherever.
    write('App/Pods/Toast/Toast.swift', '')
    renameSync(join(folder, 'App/Pods/Toast/Toast.swift'), join(folder, 'App/Pods/Toast/Toast.m'))
    if (more) write('App/Pods/Pods.xcodeproj/project.pbxproj', podsProject({ Toast: ['Toast/Toast.m'] }))
    else write('App/Pods/Local Podspecs/Toast.podspec.json', JSON.stringify({ name: 'Toast', version: '1.0', source_files: '*.{h,m}' }))
    expect((await collect(inspect(join(folder, 'App')))).named('Toast')!.isPretended).toBe(true)
  }
})

test('asks for the Pods folder that goes with the lock', async () => {
  const lock = (version: string) => lockOf({ [`Kit (${version})`]: [] }, { Kit: { path: '../Kit' } })
  write('Kit/New/A.swift')
  write('App/Pods/Manifest.lock', lock('1.0'))
  write('App/Pods/Local Podspecs/Kit.podspec.json', JSON.stringify({ name: 'Kit', version: '1.0', source_files: 'New/*' }))
  await expect(collect(app('import Kit', lock('2.0')))).rejects.toThrow('The Pods folder has another version of Kit than Podfile.lock. Run “pod install” once.')
  write('App/Pods/Local Podspecs/Kit.podspec.json', JSON.stringify({ name: 'Kit', version: '2.0', source_files: 'New/*' }))
  expect((await collect(inspect(join(folder, 'App')))).named('Kit')).toBeDefined()
})

test('gives a Core ML model in a pod its class', async () => {
  const lock = lockOf({ 'Kit (1.0)': [] })
  listed({ name: 'Kit', version: '1.0', source: {}, source_files: '*.swift', resources: 'House.mlmodel' })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Kit/A.swift', 'import CoreML\n')
  writeFileSync(join(folder, 'App/Pods/Kit/House.mlmodel'), model({ inputs: [[double, 'area']], outputs: [[double, 'price']] }))
  const kit = (await collect(app('import Kit', lock))).named('Kit')!
  // A pod's resources are among the app's.
  expect(kit.files.get('MobileOnWeb/CoreML/House.swift')).toContain('class House')
  expect(kit.files.get('MobileOnWeb/CoreML/House.swift')).not.toContain('Bundle.module')
  expect(kit.compiledModels).toHaveLength(1)
  expect(kit.resources.join()).not.toContain('mlmodelc')
})

/** The project of all pods, by the files of each target and the targets that those of the project use. */
const podsProject = (targets: Record<string, string[]>, users: Record<string, string[]> = {}) => {
  const ids = Object.keys(targets), files = [...new Set(Object.values(targets).flat())]
  return `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (${[...ids.map((_, index) => `T${index}`), ...Object.keys(users).map((_, index) => `U${index}`)].join(', ')}); };
    G = {isa = PBXGroup; children = (${files.map((_, index) => `F${index}`).join(', ')}); sourceTree = "<group>"; };
    ${files.map((file, index) => `F${index} = {isa = PBXFileReference; path = "${file}"; sourceTree = "<group>"; }; B${index} = {isa = PBXBuildFile; fileRef = F${index}; };`).join('\n')}
    ${ids.map((name, index) => `T${index} = {isa = PBXNativeTarget; name = "${name}"; productType = "com.apple.product-type.framework"; buildPhases = (S${index}); buildConfigurationList = L${index}; }; S${index} = {isa = PBXSourcesBuildPhase; files = (${targets[name]!.map(file => `B${files.indexOf(file)}`).join(', ')}); };
      L${index} = {isa = XCConfigurationList; buildConfigurations = (C${index}); }; C${index} = {isa = XCBuildConfiguration; name = Debug; buildSettings = {PRODUCT_MODULE_NAME = "${name.split('-')[0]}"; }; };`).join('\n')}
    ${Object.entries(users).map(([name, uses], index) => `U${index} = {isa = PBXNativeTarget; name = "${name}"; dependencies = (${uses.map((_, at) => `D${index}x${at}`).join(', ')}); };
      ${uses.map((one, at) => `D${index}x${at} = {isa = PBXTargetDependency; ${ids.includes(one) ? `target = T${ids.indexOf(one)}` : `name = "${one}"`}; };`).join(' ')}`).join('\n')}
  }; rootObject = P; }`
}

test('finds a pod from a private list that targets of the project use in different ways', async () => {
  const lock = lockOf({ 'Kit/Core (1.0)': [], 'Kit/Extra (1.0)': ['Kit/Core'] }, {}, {}, 'SPEC REPOS:\n  https://example.com/Specs.git:\n    - Kit\n\n')
  for (const file of ['Kit/Core.swift', 'Kit/Extra.swift', 'Kit-Board/Board.swift']) write(`App/Pods/${file}`, 'public let a = 1')
  write('App/Pods/Manifest.lock', lock)
  const core = ['Kit/Core.swift'], both = [...core, 'Kit/Extra.swift']
  const found = async (targets: Record<string, string[]>, users?: Record<string, string[]>, place = 'Pods', more = '') => {
    write('App/Pods/Pods.xcodeproj/project.pbxproj', place === 'Pods' ? podsProject(targets, users) : more)
    if (place !== 'Pods') write(`App/Pods/${place}.xcodeproj/project.pbxproj`, podsProject(targets))
    return [...(await collect(app('import Kit', lock))).named('Kit')!.files.keys()].map(file => file.slice('_packages/Kit/'.length)).sort()
  }
  expect(await found({ 'Kit-iOS15.0': core, 'Kit-iOS16.0': both }, { 'Pods-App': ['Kit-iOS15.0'], 'Pods-Widget': ['Kit-iOS16.0'] })).toEqual(['Core.swift'])
  expect(await found({ 'Kit-framework': both, 'Kit-library': core }, { 'Pods-Widget': ['Kit-framework'], 'Pods-All-App': ['Kit-library'] })).toEqual(['Core.swift'])
  // The bare name is the widget's.
  expect(await found({ Kit: core, 'Kit-Core-Extra': both }, { 'Pods-App': ['Kit-Core-Extra'], 'Pods-Widget': ['Kit'] })).toEqual(['Core.swift', 'Extra.swift'])
  // Nothing says which one is the app's.
  expect(await found({ 'Kit-Core': core, 'Kit-Core-Extra': both })).toEqual(['Core.swift', 'Extra.swift'])
  // Another pod.
  expect(await found({ Kit: core, 'Kit-Board': ['Kit-Board/Board.swift'] }, { 'Pods-App': ['Kit-Board', 'Kit'] })).toEqual(['Core.swift'])
  // Each pod in a project of its own.
  expect(await found({ 'Kit-Core': core, 'Kit-Core-Extra': both }, {}, 'Kit', podsProject({}, { 'Pods-App': ['Kit-Core'] }))).toEqual(['Core.swift'])
})

/** What `pod install` leaves of a pod from a private list: its files, and a target in the project of all pods. */
const privately = (isFramework: boolean) => {
  const lock = lockOf({ 'House-Kit/Core (1.2)': [], 'House-Kit/Extra (1.2)': ['House-Kit/Core'] }, {}, {}, 'SPEC REPOS:\n  https://example.com/Specs.git:\n    - House-Kit\n\n')
  write('App/Pods/Manifest.lock', lock)
  for (const file of ['Sources/House.swift', 'Sources/Door.swift', 'Sources/Unused.swift', 'Assets/note.txt', 'Assets/en.lproj/L.strings', 'LICENSE']) write(`App/Pods/House-Kit/${file}`, 'import UIKit\n')
  write('App/Pods/Target Support Files/House-Kit/House-Kit-dummy.m')
  write('App/Pods/Target Support Files/House-Kit/House-Kit.debug.xcconfig', 'SWIFT_ACTIVE_COMPILATION_CONDITIONS = $(inherited) HOUSE_EXTRA\nOTHER_SWIFT_FLAGS = $(inherited) -D COCOAPODS\n')
  write('App/Pods/Pods.xcodeproj/project.pbxproj', `{ objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T, B); buildConfigurationList = CL0; };
    G = {isa = PBXGroup; children = (GP); sourceTree = "<group>"; }; GP = {isa = PBXGroup; children = (GK); name = Pods; sourceTree = "<group>"; };
    GK = {isa = PBXGroup; children = (F1, F2, GR, GS); path = "House-Kit"; sourceTree = "<group>"; };
    F1 = {isa = PBXFileReference; path = Sources/House.swift; sourceTree = "<group>"; }; F2 = {isa = PBXFileReference; path = Sources/Door.swift; sourceTree = "<group>"; };
    GR = {isa = PBXGroup; children = (F3, F4); name = Resources; sourceTree = "<group>"; };
    F3 = {isa = PBXFileReference; path = Assets/note.txt; sourceTree = "<group>"; }; F4 = {isa = PBXFileReference; path = Assets/en.lproj; sourceTree = "<group>"; };
    GS = {isa = PBXGroup; children = (F5, F6); name = "Support Files"; path = "../Target Support Files/House-Kit"; sourceTree = "<group>"; };
    F5 = {isa = PBXFileReference; path = "House-Kit-dummy.m"; sourceTree = "<group>"; }; F6 = {isa = PBXFileReference; path = "House-Kit.debug.xcconfig"; sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = "House-Kit"; productType = "com.apple.product-type.${isFramework ? 'framework' : 'library.static'}"; buildConfigurationList = CL; buildPhases = (S, R); dependencies = (D); };
    S = {isa = PBXSourcesBuildPhase; files = (S1, S2, S3); }; S1 = {isa = PBXBuildFile; fileRef = F1; }; S2 = {isa = PBXBuildFile; fileRef = F2; }; S3 = {isa = PBXBuildFile; fileRef = F5; };
    R = {isa = PBXResourcesBuildPhase; files = (${isFramework ? 'R1' : ''}); }; R1 = {isa = PBXBuildFile; fileRef = F3; };
    D = {isa = PBXTargetDependency; target = B; };
    B = {isa = PBXNativeTarget; name = "House-Kit-Words"; productName = Words; productType = "com.apple.product-type.bundle"; buildConfigurationList = CL0; buildPhases = (BR); };
    BR = {isa = PBXResourcesBuildPhase; files = (BR1); }; BR1 = {isa = PBXBuildFile; fileRef = F4; };
    CL0 = {isa = XCConfigurationList; buildConfigurations = (C0); }; C0 = {isa = XCBuildConfiguration; name = Debug; buildSettings = {}; };
    CL = {isa = XCConfigurationList; buildConfigurations = (C); }; C = {isa = XCBuildConfiguration; name = Debug; baseConfigurationReference = F6; buildSettings = {PRODUCT_MODULE_NAME = HouseKit; SWIFT_VERSION = 5.9; }; };
  }; rootObject = P; }`)
  return lock
}

test('builds a pod from a private list with what CocoaPods wrote into the Pods folder', async () => {
  for (const isFramework of [true, false]) {
    const { named } = await collect(app('import HouseKit', privately(isFramework))), kit = named('HouseKit')!
    const all = [...kit.files.keys()].map(file => file.replace('_packages/House-Kit/', '')).filter(file => !file.startsWith('MobileOnWeb/')).sort()
    expect(all).toEqual(['PodResources/Words.bundle/en.lproj/L.strings', 'PodResources/note.txt', 'Sources/Door.swift', 'Sources/House.swift'])
    expect(kit.settings).toEqual(expect.arrayContaining(['.swiftLanguageMode(.v5)', '.define("HOUSE_EXTRA")', '.define("COCOAPODS")']))
  }
  // The app's own Pods folder is another one than that of the lock.
  write('App/Pods/Manifest.lock', 'PODS:\n')
  await expect(collect(inspect(join(folder, 'App')))).rejects.toThrow('Run “pod install” once and keep the Pods folder.')
})

test('names the pod whose podspec is damaged', async () => {
  const lock = lockOf({ 'Kit (1.0)': [] }), place = 'home/packages/podspecs/Kit-1.0.podspec.json', found = async () => collect(app('import Kit', lock))
  for (const spec of [[], null, 'text']) { write(place, JSON.stringify(spec)); await expect(found()).rejects.toThrow('Kit-1.0.podspec.json can’t be read: it isn’t a podspec') }
  write(place, JSON.stringify({ name: 'Kit', header_dir: ['a b'] }))
  await expect(found()).rejects.toThrow('The podspec of Kit can’t be used: “a b” is no name for a module')
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Kit/A.swift')
  write(place, JSON.stringify({ source_files: '*.swift' }))
  expect((await found()).named('Kit')).toBeDefined()
})

test('says that an archive isn’t the one a pod asks for, whatever its podspec has as the checksum', async () => {
  const fake = write('bin/curl', '#!/bin/sh\nwhile [ "$1" != --output ]; do shift; done\necho x > "$2"\n')
  chmodSync(fake, 0o755)
  vi.stubEnv('PATH', `${dirname(fake)}:${process.env.PATH}`)
  await expect(fetchArchive('Kit', '1.0', { url: 'https://example.com/Kit.zip', sha256: 5 as any })).rejects.toThrow('its sha256 is another')
})

test('downloads what has links to itself, and takes out those that lead elsewhere', async () => {
  write('outside/secret.txt', 'secret')
  const at = join(folder, 'web/loops.git'), link = (to: string, from: string) => { mkdirSync(dirname(join(at, from)), { recursive: true }); symlinkSync(to, join(at, from)) }
  write('web/loops.git/Sources/A.swift', 'a')
  // Each is the whole again, so that there is no end to what is behind them.
  link('../..', 'Tests/Custom/Kit')
  link('..', 'Demo/Kit')
  link('../Sources', 'Demo/Code')
  link('../../../..', 'Example/up')
  link(join(folder, 'outside'), 'Linked/out')
  link('nowhere', 'Linked/gone')
  link('../Linked', 'Demo/Linked')
  const { url, commit } = onWeb('loops', {})
  const got = await fetchPackage({ identity: 'loops', url, revision: commit })
  const has = (path: string) => lstatSync(join(got, path), { throwIfNoEntry: false }) !== undefined
  expect(['Tests/Custom/Kit', 'Demo/Kit', 'Demo/Code', 'Demo/Linked'].filter(path => !has(path))).toEqual([])
  expect(['Example/up', 'Linked/out', 'Linked/gone'].filter(has)).toEqual([])
  expect(readFileSync(join(folder, 'outside/secret.txt'), 'utf8')).toBe('secret')
})

test('takes no file from outside a module that a catalog names', () => {
  const set = (path: string, contents: unknown) => write(`staged/${path}/Contents.json`, typeof contents === 'string' ? contents : JSON.stringify(contents))
  const named = (path: string) => JSON.parse(readFileSync(join(folder, `staged/${path}/Contents.json`), 'utf8')), secret = write('secret.txt', 'secret')
  write('staged/1-web/Kit/B.xcassets/b.imageset/b.png', 'b')
  const bad = ['../../../../../secret.txt', secret, '..\\..\\secret.txt', '../b.imageset/b.png', '..', '.', 5, 'a\0b']
  set('1-web/Kit/A.xcassets/leak.dataset', { data: bad.map(filename => ({ idiom: 'universal', filename })) })
  set('1-web/Kit/A.xcassets/Deep/Icon.appiconset', { images: [{ filename: '../x.png' }, { filename: 'x.png', size: '20x20' }, { idiom: 'iphone' }], more: { layers: [{ filename: '../y' }] } })
  set('1-web/Kit/A.xcassets/s.symbolset', { symbols: [{ filename: '/etc/hostname' }] })
  // Python takes this one, which is no JSON, so it could have a name that wasn't looked at.
  set('1-web/Kit/A.xcassets/n.dataset', '{"a": NaN, "data": [{"filename": "../../../../../secret.txt"}]}')
  set('1-web/Kit/A.XCASSETS/c.dataset', { data: [{ filename: '../../../../../secret.txt' }] })
  mkdirSync(join(folder, 'staged/1-web/Kit/A.xcassets/f.dataset/Contents.json'), { recursive: true })
  const lost = withoutNamesOut(join(folder, 'staged'))
  expect(named('1-web/Kit/A.xcassets/leak.dataset')).toEqual({ data: bad.map(() => ({ idiom: 'universal' })) })
  expect(named('1-web/Kit/A.xcassets/Deep/Icon.appiconset')).toEqual({ images: [{}, { filename: 'x.png', size: '20x20' }, { idiom: 'iphone' }], more: { layers: [{}] } })
  expect(named('1-web/Kit/A.xcassets/s.symbolset')).toEqual({ symbols: [{}] })
  expect([named('1-web/Kit/A.xcassets/n.dataset'), named('1-web/Kit/A.xcassets/f.dataset')]).toEqual([{}, {}])
  expect(named('1-web/Kit/A.XCASSETS/c.dataset')).toEqual({ data: [{}] })
  expect(lost).toContain('A file of `A.xcassets/leak.dataset` of Kit is missing: `../../../../../secret.txt` isn’t the name of a file in there.')
})

test('lets a catalog of the project name another file of it', () => {
  const secret = write('secret.txt', 'secret')
  write('staged/3-app/A.xcassets/a.imageset/x.png', 'x')
  const names = ['../a.imageset/x.png', secret, '../../../../secret.txt', 'own.png']
  write('staged/3-app/A.xcassets/b.imageset/Contents.json', JSON.stringify({ images: names.map(filename => ({ filename })) }))
  const lost = withoutNamesOut(join(folder, 'staged')), at = join(folder, 'staged/3-app/A.xcassets/b.imageset')
  const { images } = JSON.parse(readFileSync(join(at, 'Contents.json'), 'utf8'))
  expect(readFileSync(join(at, images[0].filename), 'utf8')).toBe('x')
  expect(images[0].filename).not.toContain('/')
  expect(images.slice(1)).toEqual([{}, {}, { filename: 'own.png' }])
  expect(lost).toHaveLength(2)
})

test('reads no model and no licence through a link that leaves a pod', async () => {
  const lock = lockOf({ 'Kit (1.0)': [] }), kit = join(folder, 'App/Pods/Kit')
  listed({ name: 'Kit', version: '1.0', source: {}, source_files: '*.swift', resources: ['*.mlmodel', '*.mlpackage', '*.xcdatamodeld'] })
  write('App/Pods/Manifest.lock', lock)
  write('App/Pods/Kit/A.swift', 'import CoreML\n')
  writeFileSync(join(folder, 'House.mlmodel'), model({ inputs: [[double, 'area']], outputs: [[double, 'price']] }))
  const contents = write('contents', '<model><entity name="Secret" representedClassName="Secret" codeGenerationType="class"/></model>')
  write('App/Pods/Kit/Two.mlpackage/Manifest.json', JSON.stringify({ rootModelIdentifier: 'a', itemInfoEntries: { a: { path: 'm.mlmodel' } } }))
  for (const path of ['Two.mlpackage/Data', 'Box.xcdatamodeld/Box.xcdatamodel']) mkdirSync(join(kit, path), { recursive: true })
  symlinkSync(join(folder, 'House.mlmodel'), join(kit, 'Two.mlpackage/Data/m.mlmodel'))
  symlinkSync(contents, join(kit, 'Box.xcdatamodeld/Box.xcdatamodel/contents'))
  const module = (await collect(app('import Kit', lock))).named('Kit')!
  expect([...module.files.values()].join()).not.toMatch(/area|Secret/)
  for (const file of ['own/NOTICE', 'own/LICENSE', 'own/JavaScriptKit/LICENSE', 'own/swift-syntax/LICENSE.txt', 'own/LICENSE-MIT']) write(file)
  const own = join(folder, 'own'), texts = () => notices(own, own, own, [], [{ identity: 'Kit', url: '', revision: '', folder: kit }])
  symlinkSync(write('secret.txt', 'top secret'), join(kit, 'LICENSE'))
  expect(texts()).not.toContain('top secret')
  rmSync(join(kit, 'LICENSE'))
  write('App/Pods/Kit/LICENSE', 'free for all')
  expect(texts()).toContain('free for all')
})

test('only says that a framework is simulated if the project itself uses it', () => {
  const from = { identity: 'kit', url: '', revision: '', folder: '' }
  expect(simulatedFor([{ imports: ['CarPlay', 'UIKit'], from }, { imports: ['CarPlay'], isPretended: true }, { imports: ['ExternalAccessory'] }])).toEqual(['ExternalAccessory'])
})
