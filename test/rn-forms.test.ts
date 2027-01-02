import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { build } from '../src/build.ts'
import { readBare } from '../src/expo/bare.ts'
import { bundleModule, bundleOf } from '../src/expo/bundle.ts'
import { describeExpo, inspectExpo } from '../src/expo/inspect.ts'
import { membersOf } from '../src/expo/install.ts'
import { answersIn, literalAt, released, startIn } from '../src/expo/native.ts'
import { readProject } from '../src/expo/project.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')); writeFileSync(join(folder, 'index.js'), ''); vi.stubEnv('ENVFILE', undefined) })
afterEach(() => { vi.unstubAllEnvs(); rmSync(folder, { recursive: true }) })

const write = (files: Record<string, string | Uint8Array>) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    writeFileSync(join(folder, name), text)
  }
}
const quoted = (settings: Record<string, string>) => Object.entries(settings).map(([key, value]) => `"${key}" = "${value}";`).join(' ')
interface Target { name: string, files?: string[], settings?: Record<string, Record<string, string>>, base?: string }
/** An Xcode project with these apps, each with a configuration for every key of its settings. */
const pbxproj = (targets: Target[], all: Record<string, string> = {}) => {
  const files = [...new Set(targets.flatMap(one => [...one.files ?? [], ...one.base ? [one.base] : []]))], ofFile = (path: string) => `F${files.indexOf(path)}`
  return `{ objects = {
    P = {isa = PBXProject; developmentRegion = en; mainGroup = G; targets = (${targets.map((_, at) => `T${at}`)}); buildConfigurationList = PL; };
    PL = {isa = XCConfigurationList; buildConfigurations = (PC); }; PC = {isa = XCBuildConfiguration; name = Release; buildSettings = {${quoted(all)}}; };
    G = {isa = PBXGroup; children = (${files.map(ofFile)}); sourceTree = "<group>"; };
    ${files.map(path => `${ofFile(path)} = {isa = PBXFileReference; path = "${path}"; sourceTree = "<group>"; }; B${ofFile(path)} = {isa = PBXBuildFile; fileRef = ${ofFile(path)}; };`).join('\n')}
    ${targets.map(({ name, files: own = [], settings = { Release: {} }, base }, at) => `T${at} = {isa = PBXNativeTarget; name = "${name}"; productType = "com.apple.product-type.application"; buildPhases = (S${at}); buildConfigurationList = L${at}; };
    S${at} = {isa = PBXResourcesBuildPhase; files = (${own.map(path => `B${ofFile(path)}`)}); };
    L${at} = {isa = XCConfigurationList; buildConfigurations = (${Object.keys(settings).map((_, index) => `C${at}x${index}`)}); };
    ${Object.entries(settings).map(([kind, one], index) => `C${at}x${index} = {isa = XCBuildConfiguration; name = "${kind}"; ${base ? `baseConfigurationReference = ${ofFile(base)}; ` : ''}buildSettings = {${quoted(one)}}; };`).join('\n')}`).join('\n')}
  }; rootObject = P; }`
}
const plist = (values: Record<string, string | string[] | boolean>) => `<?xml version="1.0"?><plist version="1.0"><dict>${Object.entries(values).map(([key, value]) => `<key>${key}</key>${Array.isArray(value) ? `<array>${value.map(one => `<string>${one}</string>`).join('')}</array>` : typeof value === 'boolean' ? `<${value}/>` : `<string>${value}</string>`}`).join('')}</dict></plist>`
const manifest = (more: object = {}) => JSON.stringify({ name: 'shop', dependencies: { 'react-native': '0.81.0', ...more } })
const read = (asked?: string, language?: string) => readBare(readProject(folder), asked, language)

describe('native code', () => {
  it('reads what is written out, and nothing that is only worked out while it runs', () => {
    expect(literalAt('@{@"plan": @"pro", @"seats": @3, @"on": @YES, @"list": @[@1, @2.5], @"late": [self now]}', 0)).toEqual({ plan: 'pro', seats: 3, on: true, list: [1, 2.5] })
    expect(literalAt('["plan": "pro", "deep": ["a": nil, "b": -1], "late": now()]', 0)).toEqual({ plan: 'pro', deep: { b: -1 } })
    expect(literalAt('@{@"v": [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleVersion"]}', 0, { CFBundleVersion: '7' })).toEqual({ v: '7' })
    expect(literalAt('now()', 0)).toBeUndefined()
  })
  it('goes by the version in the App Store', () => {
    const text = '#if DEBUG\na\n#else\nb\n#endif\n#if !DEBUG\nc\n#endif'
    expect(released(text).split('\n').map(line => line.trim())).toEqual(['', '', '', 'b', '', '', 'c', ''])
  })
  it('finds how an app starts', () => {
    write({
      'old/AppDelegate.mm': `- (BOOL)application {\n  self.moduleName = @"Shop";\n  self.initialProps = @{@"plan": @"pro"};\n}\n- (NSURL *)bundleURL {\n#if DEBUG\n  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"src/main"];\n#else\n  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];\n#endif\n}`,
      'new/SceneDelegate.swift': 'factory.startReactNative(withModuleName: "Shop", in: window, initialProperties: ["plan": "free", "user": session.user])\nRCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")',
    })
    expect(startIn([join(folder, 'old/AppDelegate.mm')])).toMatchObject({ root: 'src/main', module: 'Shop', props: { plan: 'pro' } })
    expect(startIn([join(folder, 'new/SceneDelegate.swift')])).toMatchObject({ root: 'index', module: 'Shop', props: { plan: 'free' }, isPartly: true })
  })
  it('knows what a module answers from its description', () => {
    const answers = answersIn('export interface Spec extends TurboModule {\n  add(a: number, b: number): number\n  names(): Promise<string[]>\n  stop(): void\n}')
    expect(answers.add).toEqual({ how: 'now', value: 0 })
    expect(answers.names).toEqual({ how: 'later', value: [] })
    expect(answers.stop?.how).toBe('now')
  })
  it('names modules and views with their place, without those the app replaces', () => {
    write({
      'package.json': manifest(), 'App.js': "import { NativeModules, requireNativeComponent } from 'react-native'\nNativeModules.Printer.print()\nconst Chart = requireNativeComponent('Chart')\n",
      'ios/Printer.m': '#import "Printer.h"\n@implementation Printer\nRCT_EXPORT_MODULE();\nRCT_EXPORT_METHOD(print:(NSString *)text) {}\n@end\n', 'ios/ChartManager.m': '@implementation ChartManager\nRCT_EXPORT_MODULE()\n- (UIView *)view { return nil; }\n@end\n',
    })
    const project = readProject(folder), text = describeExpo(inspectExpo(project, readBare(project)))
    expect(text).toContain('NativeModules.Printer\n    ios/Printer.m:3')
    expect(text).toContain('NativeViews.Chart\n    ios/ChartManager.m:2')
    expect(describeExpo(inspectExpo(project, readBare(project), { overrides: new Map([['NativeModules.Printer', 'a.js']]) } as never))).not.toContain('NativeModules.Printer')
  })
})

describe('the Xcode project of an app without Expo', () => {
  const turns = (...names: string[]) => names.map(name => `UIInterfaceOrientation${name}`)
  it('takes the settings of the target or the scheme that is asked for', () => {
    write({
      'package.json': manifest({ 'react-native-config': '1' }), '.env': 'API=live\nAPP_NAME=Live\n', '.env.staging': 'API=test\nAPP_NAME=Testing\n',
      'ios/Shop/Info.plist': plist({ CFBundleDisplayName: '$(APP_NAME)', CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)' }), 'ios/Dev.xcconfig': 'APP_NAME = Shop Dev\n',
      'ios/Shop.xcodeproj/project.pbxproj': pbxproj([
        { name: 'Shop', settings: { Debug: { PRODUCT_BUNDLE_IDENTIFIER: 'shop.debug' }, 'Release Live': { PRODUCT_BUNDLE_IDENTIFIER: 'shop' }, 'Release Staging': { PRODUCT_BUNDLE_IDENTIFIER: 'shop.staging' } } },
        { name: 'ShopDev', base: 'Dev.xcconfig', settings: { Release: { PRODUCT_BUNDLE_IDENTIFIER: 'shop.dev' } } },
      ], { INFOPLIST_FILE: 'Shop/Info.plist' }),
      'ios/Shop.xcodeproj/xcshareddata/xcschemes/Staging.xcscheme': '<Scheme><BuildAction><PreActions><ActionContent scriptText = "cp .env.staging .env"/></PreActions><BuildableReference BuildableName = "Shop.app" BlueprintName = "Shop"></BuildableReference></BuildAction><ArchiveAction buildConfiguration = "Release Staging"></ArchiveAction></Scheme>',
    })
    const of = (asked?: string) => { const { exp, envFile } = read(asked); return [exp.name, exp.ios?.bundleIdentifier, envFile] }
    expect(of()).toEqual(['Live', 'shop', '.env'])
    expect(of('ShopDev')).toEqual(['Shop Dev', 'shop.dev', '.env'])
    expect(of('Staging')).toEqual(['Testing', 'shop.staging', '.env.staging'])
    expect(() => read('Other')).toThrow('There is no app target or scheme called "Other". There is: Shop, ShopDev, Staging')
  })
  it('works without an Info.plist, and says when one is broken', () => {
    const settings = { Release: { GENERATE_INFOPLIST_FILE: 'YES', INFOPLIST_KEY_CFBundleDisplayName: 'Made Up', INFOPLIST_KEY_UIUserInterfaceStyle: 'Dark', INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone: turns('LandscapeLeft', 'LandscapeRight').join(' ') } }
    write({ 'package.json': manifest(), 'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings }]) })
    expect(read().exp).toMatchObject({ name: 'Made Up', userInterfaceStyle: 'dark', orientation: 'landscape' })
    expect(read().problems).toEqual([])
    write({ 'ios/Shop/Info.plist': '<plist><dict><key>CFBundle', 'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Release: { INFOPLIST_FILE: 'Shop/Info.plist' } } }]) })
    expect(read().exp.name).toBe('Shop')
    expect(read().problems).toEqual(['`ios/Shop/Info.plist` couldn’t be read, so the demo goes without what it says, such as the app’s name or how it turns.'])
  })
  it('reads an Info.plist that Xcode has made smaller', () => {
    // A table with one text, as plutil writes it.
    const key = Buffer.from('_\x10\x13CFBundleDisplayName', 'latin1'), value = Buffer.from('TShop', 'latin1'), table = Buffer.from([0xd1, 1, 2]), start = 8
    const offsets = [start, start + table.length, start + table.length + key.length], end = start + table.length + key.length + value.length, trailer = Buffer.alloc(32)
    trailer[6] = 1; trailer[7] = 1; trailer[15] = 3; trailer[31] = end
    write({ 'package.json': manifest(), 'ios/Shop/Info.plist': Buffer.concat([Buffer.from('bplist00'), table, key, value, Buffer.from(offsets), trailer]), 'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Release: { INFOPLIST_FILE: 'Shop/Info.plist' } } }]) })
    expect(read()).toMatchObject({ exp: { name: 'Shop' }, problems: [] })
  })
  it('is there without an ios folder', () => {
    write({ 'package.json': manifest(), 'app.json': '{"name":"Shop","displayName":"The Shop"}', 'index.js': '' })
    expect(read()).toMatchObject({ exp: { name: 'The Shop', orientation: 'default' }, entry: 'index.js', problems: [] })
    expect(() => read('Shop')).toThrow('there is no Xcode project')
  })
  it('chooses among several projects, and follows a folder with another name', () => {
    write({
      'package.json': manifest(), 'app.json': '{"name":"Old"}', 'react-native.config.js': "module.exports = { project: { ios: { sourceDir: './apple' } }, assets: ['./type', './gone'] }", 'type/a.ttf': '',
      'apple/Podfile': "project 'Shop.xcodeproj'\ntarget 'Shop' do\nend\n", 'apple/Example.xcodeproj/project.pbxproj': pbxproj([{ name: 'Example' }]),
      'apple/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Release: { GENERATE_INFOPLIST_FILE: 'YES', INFOPLIST_KEY_CFBundleDisplayName: 'Right' } } }]),
    })
    expect(read()).toMatchObject({ exp: { name: 'Right' }, fonts: ['./type'] })
  })
  it('has its name in the demo’s language, and its languages for where text starts', () => {
    write({
      'package.json': manifest(), 'ios/Shop/en.lproj/InfoPlist.strings': '"CFBundleDisplayName" = "Shop";', 'ios/Shop/ar.lproj/InfoPlist.strings': '"CFBundleDisplayName" = "متجر";',
      'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Release: { GENERATE_INFOPLIST_FILE: 'YES', INFOPLIST_KEY_CFBundleDisplayName: 'Plain' } } }]),
    })
    expect(read().exp.name).toBe('Shop')
    expect(read(undefined, 'ar').exp.name).toBe('متجر')
    expect((read().exp.ios?.infoPlist as Record<string, unknown>).CFBundleLocalizations).toEqual(['ar', 'en'])
  })
  it('starts with the file that Xcode’s settings name', () => {
    write({ 'package.json': manifest(), 'src/start.tsx': '', 'index.js': '', 'ios/.xcode.env': 'export NODE_BINARY=node\nexport ENTRY_FILE="src/start.tsx"\n' })
    expect(read().entry).toBe('src/start.tsx')
    rmSync(join(folder, 'ios/.xcode.env'))
    expect(read().entry).toBe('index.js')
  })
  it('starts each app of a project with its own file', () => {
    const script = (id: string, file: string) => `${id} = {isa = PBXShellScriptBuildPhase; shellScript = "set -e\\nexport ENTRY_FILE=\\"${file}\\"\\n"; }; `
    const project = pbxproj([{ name: 'Shop' }, { name: 'Admin' }, { name: 'Kiosk', settings: { Release: { ENTRY_FILE: 'kiosk.js' } } }])
      .replace('buildPhases = (S0)', 'buildPhases = (S0, X0)').replace('buildPhases = (S1)', 'buildPhases = (S1, X1)').replace('{ objects = {', `{ objects = { ${script('X0', 'shop.js')}${script('X1', 'admin.js')}`)
    write({ 'package.json': manifest(), 'shop.js': '', 'admin.js': '', 'kiosk.js': '', 'ios/Shop.xcodeproj/project.pbxproj': project })
    expect(['Shop', 'Admin', 'Kiosk'].map(one => read(one).entry)).toEqual(['shop.js', 'admin.js', 'kiosk.js'])
  })
  it('fills in the name of the configuration', () => {
    write({
      'package.json': manifest(), 'ios/Shop/Release.plist': plist({ CFBundleDisplayName: 'Shop' }), 'ios/Shop/Debug.plist': plist({ CFBundleDisplayName: 'Shop Debug' }),
      'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Debug: {}, Release: { INFOPLIST_FILE: 'Shop/$(CONFIGURATION).plist', PRODUCT_BUNDLE_IDENTIFIER: 'shop.$(CONFIGURATION)' } } }]),
    })
    expect(read().exp).toMatchObject({ name: 'Shop', ios: { bundleIdentifier: 'shop.Release' } })
  })
  it('names keys in the Info.plist, which an app can read all of', () => {
    write({
      'package.json': manifest(), 'ios/Shop/Info.plist': plist({ CFBundleDisplayName: 'Shop', GMSApiKey: '$(MAPS_KEY)', NSCameraUsageDescription: 'To scan a token or a password of yours' }).replaceAll('<key>', '\n<key>'),
      'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop', settings: { Release: { INFOPLIST_FILE: 'Shop/Info.plist', MAPS_KEY: `AIza${'a'.repeat(35)}` } } }]),
    })
    expect(inspectExpo(readProject(folder)).secrets).toEqual([{ file: 'ios/Shop/Info.plist', line: 3, what: 'GMSApiKey in the Info.plist, which the app can read' }])
  })
  it('keeps the settings of Expo where an app has some', () => {
    write({ 'package.json': manifest({ expo: '54' }), 'app.json': '{"name":"Shop"}', 'ios/Shop.xcodeproj/project.pbxproj': pbxproj([{ name: 'Shop' }]) })
    expect(readProject(folder)).toMatchObject({ isBare: false, isXcode: true })
    write({ 'app.json': '{"expo":{"name":"Shop"}}' })
    expect(readProject(folder)).toMatchObject({ isBare: false, isXcode: false })
  })
})

it('takes pictures, colours and files out of the app’s target', () => {
  const set = (images: object[]) => JSON.stringify({ images })
  write({
    'A.xcassets/Logo.imageset/Contents.json': set([{ filename: 'a.png', scale: '1x', idiom: 'universal' }, { filename: 'a@3x.png', scale: '3x', idiom: 'universal' }, { filename: 'dark.png', scale: '3x', idiom: 'universal', appearances: [{ appearance: 'luminosity', value: 'dark' }] }]),
    'A.xcassets/Logo.imageset/a.png': '', 'A.xcassets/Logo.imageset/a@3x.png': '', 'A.xcassets/Logo.imageset/dark.png': '',
    'A.xcassets/Tabs/Contents.json': '{"properties":{"provides-namespace":true}}', 'A.xcassets/Tabs/Home.imageset/Contents.json': set([{ filename: 'h.svg' }]), 'A.xcassets/Tabs/Home.imageset/h.svg': '',
    'A.xcassets/Old.imageset/Contents.json': set([{ filename: 'o.pdf' }]), 'A.xcassets/Old.imageset/o.pdf': '',
    'A.xcassets/Brand.colorset/Contents.json': '{"colors":[{"idiom":"universal","color":{"components":{"red":"0xFF","green":"0.5","blue":"0","alpha":"1"}}}]}', 'terms.html': '', 'GoogleService-Info.plist': '',
  })
  const bundle = bundleOf(['A.xcassets', 'terms.html', 'GoogleService-Info.plist', 'gone.txt'].map(name => join(folder, name))), at = (name: string) => join(folder, 'A.xcassets', name)
  expect(bundle).toEqual({
    pictures: { Logo: [at('Logo.imageset/a@3x.png'), at('Logo.imageset/dark.png')], 'Tabs/Home': [at('Tabs/Home.imageset/h.svg')] },
    colors: { Brand: ['rgba(255, 128, 0, 1)', 'rgba(255, 128, 0, 1)'] }, files: { 'terms.html': join(folder, 'terms.html') }, unseen: ['Old'],
  })
  expect(bundleModule(bundle)).not.toContain(folder)
})

it('takes a file in the app’s own language', () => {
  write({ 'de.lproj/terms.html': '', 'en.lproj/terms.html': '', 'de.lproj/only.html': '' })
  const [de, en, only] = ['de.lproj/terms.html', 'en.lproj/terms.html', 'de.lproj/only.html'].map(name => join(folder, name))
  expect(bundleOf([de!, only!, en!]).files).toEqual({ 'terms.html': en, 'only.html': only })
  expect(bundleOf([de!, en!], ['de-AT', 'de', 'Base', 'en']).files).toEqual({ 'terms.html': de })
  // Where Xcode takes whole folders, it is one for each language.
  expect(bundleOf(['en.lproj', 'de.lproj'].map(name => join(folder, name)), ['German', 'Base', 'en']).files).toEqual({ 'terms.html': de, 'only.html': only })
})

it('looks for the version again where a list says it', async () => {
  vi.stubEnv('MOBILE_ON_WEB_HOME', join(folder, 'home'))
  write({ 'app/index.js': '', 'app/package.json': manifest({ 'react-native': 'catalog:' }) })
  await expect(build(join(folder, 'app'))).rejects.toThrow('This project has no list of the versions it uses')
  write({ 'app/package.json': manifest({ 'react-native': '0.72.0' }) })
  await expect(build(join(folder, 'app'))).rejects.toThrow('This app is made with React Native 0.72.0')
})

it('finds packages that are only at the top of a monorepo', () => {
  write({ 'package.json': '{}', 'apps/mobile/package.json': manifest(), 'node_modules/react-native/package.json': '{"version":"0.81.0"}' })
  const app = join(folder, 'apps/mobile')
  expect(readProject(app)).toMatchObject({ whole: folder, isInstalled: true })
  // One with a list of its own is by itself.
  write({ 'apps/mobile/package-lock.json': '{}' })
  expect(readProject(app)).toMatchObject({ whole: app, isInstalled: false })
})

it('knows the packages of a workspace, and which Yarn wrote its list', () => {
  write({
    'package.json': '{"workspaces":["apps/*","packages/*"]}', 'apps/mobile/package.json': manifest(), 'packages/shared/package.json': '{"name":"shared"}', 'node_modules/left/package.json': '{}', 'packages/shared/node_modules/deep/package.json': '{}',
    'yarn.lock': '__metadata:\n  version: 6\n', '.yarnrc.yml': 'nodeLinker: pnp\n',
  })
  const project = () => readProject(join(folder, 'apps/mobile'))
  expect(membersOf(project())).toEqual(['', 'apps/mobile', 'packages/shared'])
  expect(project().installer?.args[1]).toBe('@yarnpkg/cli-dist@3')
  write({ '.yarnrc.yml': 'yarnPath: .yarn/releases/yarn-3.6.4.cjs\n' })
  expect(project().installer?.args[1]).toBe('@yarnpkg/cli-dist@3.6.4')
  write({ 'package.json': '{"workspaces":["apps/*"],"packageManager":"yarn@4.9.2+sha512.abc"}' })
  expect(project().installer?.args[1]).toBe('@yarnpkg/cli-dist@4.9.2')
})
