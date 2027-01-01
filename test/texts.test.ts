import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { catalogSymbols } from '../src/generate/texts.ts'
import { run } from '../src/run.ts'
import { nameIn, readStrings, readTexts, renameLanguages, type Tables, textsOf, writeTexts } from '../src/texts.ts'
import { readPlists } from '../src/xcode/info.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))
const write = (path: string, content: string | Uint8Array) => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), content)
}

const file = (path: string, content: string | Uint8Array | object) => ({ path, bytes: content instanceof Uint8Array ? content : Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) })
const table = (tables: Tables, language: string, name = 'Localizable') => Object.fromEntries(tables.get(language)?.get(name) ?? [])
const list = (inside: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>${inside}</dict></plist>`
const rule = (name: string, forms: Record<string, string>, spec = 'd') => `<key>${name}</key><dict><key>NSStringFormatSpecTypeKey</key><string>NSStringPluralRuleType</string>${spec && `<key>NSStringFormatValueTypeKey</key><string>${spec}</string>`}${
  Object.entries(forms).map(([form, text]) => `<key>${form}</key><string>${text}</string>`).join('')}</dict>`
const rules = (key: string, text: string, inside: string) => `<key>${key}</key><dict><key>NSStringLocalizedFormatKey</key><string>${text}</string>${inside}</dict>`
const unit = (value: string, state = 'translated') => ({ stringUnit: { state, value } })
const plural = (forms: Record<string, string>) => ({ variations: { plural: Object.fromEntries(Object.entries(forms).map(([form, text]) => [form, unit(text)])) } })
const catalog = (strings: object) => ({ sourceLanguage: 'en', version: '1.0', strings })

test('reads string files as an iPhone does', () => {
  const text = `/* A comment with "quotes"; */
// another one
"hello" = "Grüezi 👋";
bare.key-1 = plain_value; 'single' = 'it"s';
"lines" = "one\\ntwo\\t\\"three\\" \\\\ \\'four\\'
five"; "codes" = "\\U00e9\\u00E8 \\101 \\UD83D\\UDE00 \\q";
"itself";
"twice" = "1"; "twice" /* here too */ = /* and here */ "2" ;
"100%" = "100% // sure";`
  const wanted = { hello: 'Grüezi 👋', 'bare.key-1': 'plain_value', single: 'it"s', lines: 'one\ntwo\t"three" \\ \'four\'\nfive', codes: 'éè A 😀 q', itself: 'itself', twice: '2', '100%': '100% // sure' }
  const little = Buffer.from(text, 'utf16le'), big = Buffer.from(little).swap16()
  const kinds = { 'UTF-8': Buffer.from(text), 'with a mark': Buffer.from(`\uFEFF${text}`), 'UTF-16': little, 'UTF-16 with a mark': Buffer.concat([Buffer.from([0xFF, 0xFE]), little]), 'the other way round': big, 'and marked': Buffer.concat([Buffer.from([0xFE, 0xFF]), big]), 'in braces': Buffer.from(`{ ${text} }\n`) }
  for (const [kind, bytes] of Object.entries(kinds)) expect(Object.fromEntries(readStrings(bytes)), kind).toEqual(wanted)
  expect(readStrings(Buffer.from('/* nothing */\n')).size).toBe(0)

  expect(() => readStrings(Buffer.from('"a" = "b";\n"c" = "d"\n"e" = "f";'))).toThrow('line 3 has no ; after a text')
  expect(() => readStrings(Buffer.from('"a" = "b";\n"c" = "d;\n'))).toThrow('line 2 starts a text that doesn’t end')
  expect(() => readStrings(Buffer.from('/* a'))).toThrow('a comment that doesn’t end')
  expect(() => readStrings(Buffer.from('"a" = (b);'))).toThrow('line 1 has "("')
  expect(() => readStrings(Buffer.from([0x22, 0xE4, 0x22, 0x3B]))).toThrow('neither UTF-8 nor UTF-16')
})

test('reads string files that are property lists, also binary ones, and says which can’t be read', async () => {
  const binary = await run('python3', ['-I', '-c', 'import base64, plistlib; print(base64.b64encode(plistlib.dumps({"yes": "Ja & nein"}, fmt=plistlib.FMT_BINARY)).decode())'])
  const { tables, problems } = await readTexts([
    file('de.lproj/Binary.strings', Buffer.from(binary, 'base64')), file('App/de.lproj/Localizable.strings', list('<key>no</key><string>Nein &lt;b&gt;</string>')),
    file('de.lproj/Broken.strings', '<?xml version="1.0"?><plist><dict>'), file('de.lproj/Bad.strings', '"a" "b";'), file('Bad.xcstrings', '{'), file('Other.xcstrings', '[]'),
    file('fr.lproj/Bad.stringsdict', 'no list'),
  ], 'en')
  expect([table(tables, 'de', 'Binary'), table(tables, 'de')]).toEqual([{ yes: 'Ja & nein' }, { no: 'Nein <b>' }])
  expect(problems.map(one => one.replace(/(missing: ).*JSON.*/, '$1no JSON'))).toEqual([
    'The texts of `de.lproj/Bad.strings` are missing: line 1 has no ; after a text.', 'The texts of `de.lproj/Broken.strings` are missing: it isn’t a property list that can be read.',
    'The texts of `fr.lproj/Bad.stringsdict` are missing: it isn’t a property list that can be read.', 'The texts of `Bad.xcstrings` are missing: no JSON', 'The texts of `Other.xcstrings` are missing: it isn’t a string catalog.',
  ])
})

test('numbers what is filled into texts with plurals', async () => {
  const { tables, problems } = await readTexts([file('en.lproj/Localizable.stringsdict', list([
    rules('files', '%#@files@', rule('files', { zero: 'No files', one: '%d file', other: '%d files' })),
    rules('sent', '%@ sent %#@photos@ and %#@videos@ (100%%)', rule('photos', { one: 'a photo', other: '%d photos' }) + rule('videos', { one: '%ld video of %@', other: '%ld videos of %@' }, 'ld')),
    rules('swapped', 'In %2$#@days@, %1$@', rule('days', { other: '%2$lu days' }, 'lu')),
    rules('nested', '%#@cats@', rule('cats', { one: '%d cat %#@dogs@', other: '%d cats %#@dogs@' }) + rule('dogs', { one: 'and %d dog', other: 'and %d dogs' }, '')),
    '<key>wide</key><dict><key>NSStringVariableWidthRuleType</key><dict><key>9</key><string>short</string><key>30</key><string>the longest</string><key>20</key><string>longer</string></dict></dict>',
    '<key>device</key><dict><key>NSStringDeviceSpecificRuleType</key><dict><key>ipad</key><string>Click</string><key>iphone</key><string>Tap</string></dict></dict>',
    '<key>plain</key><string>Plain %d</string>',
    rules('lost', '%#@gone@', ''),
  ].join('')))], 'en')
  expect(table(tables, 'en')).toEqual({
    files: { text: '%1$#@files@', parts: { files: { arg: 1, spec: 'd', zero: 'No files', one: '%1$d file', other: '%1$d files' } } },
    sent: { text: '%1$@ sent %2$#@photos@ and %3$#@videos@ (100%%)', parts: { photos: { arg: 2, spec: 'd', one: 'a photo', other: '%2$d photos' }, videos: { arg: 3, spec: 'ld', one: '%3$ld video of %4$@', other: '%3$ld videos of %4$@' } } },
    swapped: { text: 'In %2$#@days@, %1$@', parts: { days: { arg: 2, spec: 'lu', other: '%2$lu days' } } },
    nested: { text: '%1$#@cats@', parts: { cats: { arg: 1, spec: 'd', one: '%1$d cat %2$#@dogs@', other: '%1$d cats %2$#@dogs@' }, dogs: { spec: 'd', one: 'and %2$d dog', other: 'and %2$d dogs' } } },
    wide: 'the longest', device: 'Tap', plain: 'Plain %d',
  })
  expect(problems).toEqual(['Some texts of `en.lproj/Localizable.stringsdict` are missing: "lost", the part gone isn’t there.'])
})

test('reads string catalogs', async () => {
  const { tables, source, problems } = await readTexts([file('Localizable.xcstrings', catalog({
    '': {}, 'Only a key': {}, Hello: { localizations: { de: unit('Hallo'), fr: unit('Hello', 'new'), it: unit('Ciao', 'needs_review') } },
    'from.code': { extractionState: 'extracted_with_value', localizations: { en: unit('From the code', 'new') } },
    '%lld items': { localizations: { en: plural({ one: '%lld item', other: '%lld items' }), de: plural({ zero: 'Nichts', one: 'Ein Ding', other: '%arg Dinge' }) } },
    '%@ has %lld': { localizations: { en: plural({ one: '%1$@ has one', other: '%1$@ has %2$lld' }) } },
    named: { localizations: { en: unit('%(name)@ has %2$(count)lld, 100%(or so), 100%') } },
    tap: { localizations: { en: { variations: { device: { mac: unit('Click'), other: unit('Tap'), iphone: plural({ other: 'Tap %lld times' }) } } } } },
    'two %lld %lld': { localizations: { en: { ...unit('%#@birds@ in %#@trees@'), substitutions: {
      birds: { argNum: 1, formatSpecifier: 'lld', ...plural({ one: '%arg bird', other: '%arg birds' }) }, trees: { argNum: 2, formatSpecifier: 'lld', ...plural({ one: 'a tree', other: '%arg trees' }) },
    } } } },
  }))], 'de')
  expect([source, problems, [...tables.keys()].sort()]).toEqual(['en', [], ['de', 'en', 'it']])
  expect(table(tables, 'de')).toEqual({ Hello: 'Hallo', '%lld items': { text: '%1$#@@', parts: { '': { arg: 1, spec: 'lld', zero: 'Nichts', one: 'Ein Ding', other: '%1$lld Dinge' } } } })
  expect(table(tables, 'en')).toEqual({
    'from.code': 'From the code', '%lld items': { text: '%1$#@@', parts: { '': { arg: 1, spec: 'lld', one: '%1$lld item', other: '%1$lld items' } } },
    '%@ has %lld': { text: '%2$#@@', parts: { '': { arg: 2, spec: 'lld', one: '%1$@ has one', other: '%1$@ has %2$lld' } } }, named: '%@ has %2$lld, 100%(or so), 100%',
    tap: { text: '%1$#@@', parts: { '': { arg: 1, spec: 'lld', other: 'Tap %1$lld times' } } },
    'two %lld %lld': { text: '%1$#@birds@ in %2$#@trees@', parts: { birds: { arg: 1, spec: 'lld', one: '%1$lld bird', other: '%1$lld birds' }, trees: { arg: 2, spec: 'lld', one: 'a tree', other: '%2$lld trees' } } },
  })
  // A catalog of a storyboard is in a folder for all languages, and one without any text still counts as being in its own.
  const main = await readTexts([file('Base/mul.lproj/Main.xcstrings', catalog({ 'a1.text': { localizations: { fr: unit('Oui') } } }))], 'en')
  expect([[...main.tables.keys()].sort(), table(main.tables, 'fr', 'Main'), main.tables.get('en')!.get('Main')!.size]).toEqual([['en', 'fr'], { 'a1.text': 'Oui' }, 0])
})

test('puts the files of one table together, in any order', async () => {
  const files = [
    file('de.lproj/Localizable.strings', '"a" = "strings"; "b" = "strings"; "c" = "strings"; "__proto__" = "safe"; "constructor" = "too";'),
    file('de.lproj/Localizable.stringsdict', list('<key>b</key><string>dict</string><key>c</key><string>dict</string>')),
    file('Localizable.xcstrings', catalog({ c: { localizations: { de: unit('catalog') } } })),
    file('Other/de.lproj/Localizable.strings', '"a" = "earlier";'), file('Countries.strings', '"ch" = "Switzerland";'), file('Base.lproj/Menu.strings', '"open" = "Open";'),
  ]
  const written = async (all: typeof files, name: string) => {
    const { tables } = await readTexts(all, 'en')
    const info = writeTexts(join(folder, name), [{ name: '', development: 'en', languages: ['de', 'en'], tables }, { name: 'Demo_Kit', development: 'fr', languages: ['de', 'fr'], tables: new Map([['de', new Map([['Localizable', new Map([['a', 'kit']])]])]]) }])
    return { info, files: readdirSync(join(folder, name), { recursive: true, encoding: 'utf8' }).sort().map(path => [path, path.includes('.', path.lastIndexOf('/')) && !/\.(?:lproj|bundle)$/.test(path) ? readFileSync(join(folder, name, path), 'utf8') : '']) }
  }
  const one = await written(files, 'one'), two = await written([...files].reverse(), 'two')
  expect(two).toEqual(one)
  expect(one.info).toEqual({ development: 'en', bundles: { '': ['de', 'en'], Demo_Kit: ['de', 'fr'] }, developments: { Demo_Kit: 'fr' }, files: { de: expect.stringMatching(/^page-texts\/de-[\da-f]{8}\.json$/), en: expect.stringMatching(/^page-texts\/en-/) } })
  const page = (language: string) => readFileSync(join(folder, 'one', one.info.files[language]!), 'utf8')
  expect(page('de')).toBe('{"":{"Localizable":{"__proto__":"safe","a":"strings","b":"dict","c":"catalog","constructor":"too"}},"Demo_Kit":{"Localizable":{"a":"kit"}}}')
  expect(JSON.parse(page('en'))).toEqual({ '': { Countries: { ch: 'Switzerland' }, Localizable: {}, Menu: { open: 'Open' } } })
  expect(one.files.map(([path]) => path).filter(path => /strings/.test(path!))).toEqual(['Base.lproj/Menu.strings', 'Countries.strings', 'Demo_Kit.bundle/de.lproj/Localizable.strings', 'de.lproj/Localizable.strings'])
})

test('writes texts as property lists that read the same', async () => {
  const entry = { text: '%2$#@@ & <more>', parts: { '': { arg: 2, spec: 'lld', one: 'one\r\n%1$@', other: '%2$lld "\u0001' } } }
  writeTexts(folder, [{ name: '', development: 'en', languages: ['en'], tables: new Map([['en', new Map([['Localizable', new Map<string, any>([['a & b', 'x < y\r\n\t"z" 👋'], ['n', entry]])]])]]) }])
  const files = ['strings', 'stringsdict'].map(kind => ({ path: `en.lproj/Localizable.${kind}`, bytes: readFileSync(join(folder, `en.lproj/Localizable.${kind}`)) }))
  expect((await readPlists(files.map(one => one.bytes))).map(one => one.error)).toEqual([undefined, undefined])
  const { value, ...rest } = { value: { arg: 2, spec: 'lld', one: 'one\r\n%1$@', other: '%2$lld "' } }
  expect(rest).toEqual({})
  expect(table((await readTexts(files, 'en')).tables, 'en')).toEqual({ 'a & b': 'x < y\r\n\t"z" 👋', n: { text: '%2$#@value@ & <more>', parts: { value } } })
})

test('keeps the texts of an app, its packages and its bundles apart', async () => {
  write('App/de.lproj/Localizable.strings', '"title" = "Titel";')
  write('App/de.lproj/InfoPlist.strings', 'CFBundleDisplayName = "Aufgaben";')
  write('App/en.lproj/InfoPlist.strings', 'CFBundleDisplayName = "Tasks";')
  write('App/pt-BR.lproj/photo.png', '')
  write('App/Whole.lproj/Localizable.strings', '"title" = "Whole";')
  write('App/Words.bundle/fr.lproj/Words.strings', '"title" = "Titre";')
  write('App/Settings.bundle/fr.lproj/Root.strings', '"title" = "Non";')
  const kit = (from?: object) => ({ name: from ? 'Web' : 'Kit', ...from ? { from: from as any } : {}, defaultLocalization: from ? 'nl' : undefined, files: new Map<string, string | Uint8Array>([
    ['Kit/Kit.swift', 'let a = 1'], ...['de', 'fr', 'pt', 'nl', 'en-GB'].map(one => [`Kit/${one}.lproj/Localizable.strings`, Buffer.from(`"title" = "${one}";`)] as [string, Uint8Array]),
  ]) })
  const resources = ['App/Settings.bundle', 'App/Whole.lproj', 'App/Words.bundle', 'App/de.lproj/InfoPlist.strings', 'App/de.lproj/Localizable.strings', 'App/en.lproj/InfoPlist.strings', 'App/pt-BR.lproj/photo.png']
  const { bundles, problems } = await textsOf(folder, { resources, settings: { DEVELOPMENT_LANGUAGE: 'en' } }, [kit(), kit({}), { name: 'Empty', files: new Map() }, { ...kit(), name: 'Macros', platform: 'computer' }])
  expect(problems).toEqual([])
  expect(bundles.map(({ name, development, languages }) => [name, development, languages])).toEqual([
    ['', 'en', ['Whole', 'de', 'en', 'pt-BR']], ['Words', 'en', ['en', 'fr']], ['Demo_Kit', 'en', ['de', 'en', 'en-GB', 'fr', 'nl', 'pt']], ['Demo_Web', 'nl', ['de', 'en-GB', 'nl', 'pt']],
  ])
  expect([nameIn(bundles[0]!), nameIn(bundles[0]!, 'de'), nameIn(bundles[1]!)]).toEqual(['Tasks', 'Aufgaben', undefined])
  // The Info.plist wins over the project, and old projects have names where others have codes.
  const old = await textsOf(folder, { resources: [], settings: { DEVELOPMENT_LANGUAGE: 'en' } }, [], { CFBundleDevelopmentRegion: 'German' })
  expect(old.bundles).toEqual([{ name: '', development: 'de', languages: ['de'], tables: new Map() }])
})

test('keeps the texts of a package under another name of the same language', async () => {
  for (const one of ['en', 'nb', 'zh-Hans', 'he', 'id']) write(`App/${one}.lproj/Localizable.strings`, '"a" = "app";')
  const files = new Map(['en', 'no', 'zh-Hant', 'zh-HK', 'zh_CN', 'iw', 'in', 'fi'].map(one => [`Kit/${one}.lproj/Localizable.strings`, Buffer.from('"a" = "kit";')] as [string, Uint8Array]))
  const { bundles } = await textsOf(folder, { resources: ['en', 'nb', 'zh-Hans', 'he', 'id'].map(one => `App/${one}.lproj/Localizable.strings`), settings: {} }, [{ name: 'Kit', files, from: {} as any, defaultLocalization: 'en' }])
  expect(bundles[1]!.languages).toEqual(['en', 'in', 'iw', 'no', 'zh_CN'])
})

test('puts files of old language folders in those with codes', () => {
  write('English.lproj/help.html', 'en')
  write('English.lproj/more/a.txt', 'a')
  write('en.lproj/more/b.txt', 'b')
  write('Words.bundle/German.lproj/help.html', 'de')
  write('fr.lproj/help.html', 'fr')
  renameLanguages(folder)
  expect(readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(name => /\.\w+$/.test(name) && !name.endsWith('.lproj')).sort()).toEqual([
    'Words.bundle', 'Words.bundle/de.lproj/help.html', 'en.lproj/help.html', 'en.lproj/more/a.txt', 'en.lproj/more/b.txt', 'fr.lproj/help.html',
  ])
})

test('writes what Xcode makes of catalog keys that were added by hand', () => {
  const manual = (one?: object) => ({ extractionState: 'manual', ...one ? { localizations: { en: one } } : {} })
  const catalogs = [file('App/Localizable.xcstrings', catalog({
    'home.title': manual(unit('Home "sweet"\n100%')), 'ITEMS_LEFT': manual(plural({ one: '%lld item', other: '%lld items' })), continue: manual(), unused: manual(unit('Unused')), automatic: { localizations: { en: unit('No') } },
    'user-posts': manual(unit('%(user)@ has %(count)lld posts')), swapped: manual(unit('%2$@ of %1$.2lf%%')), taken: manual(unit('Taken')),
    trees: manual({ ...unit('%#@birds@ in %@'), substitutions: { birds: { argNum: 1, formatSpecifier: 'lld', ...plural({ other: '%arg birds' }) } } }),
  })), file('App/Settings Texts.xcstrings', catalog({ title: manual(unit('Settings')) })), file('Broken.xcstrings', '{')]
  const code = `Text(.homeTitle); Text(.itemsLeft(3)); Button(.continue) {}; Text(.userPosts(user: "", count: 1)); Text(.swapped(1, "a")); Text(.taken); Text(.automatic)
    Text(LocalizedStringResource.trees(birds: 1, "b")); Text(.SettingsTexts.title); let title = ""; view.title
    extension LocalizedStringResource { static let taken = LocalizedStringResource("taken") }`
  const start = 'nonisolated static', end = 'LocalizedStringResource { LocalizedStringResource'
  expect(catalogSymbols(catalogs, code, '.main')).toBe(`extension LocalizedStringResource {
    ${start} func itemsLeft(_ arg1: Int) -> ${end}("ITEMS_LEFT", defaultValue: "\\(arg1) items", table: "Localizable", bundle: .main) }
    ${start} var \`continue\`: ${end}("continue", defaultValue: "continue", table: "Localizable", bundle: .main) }
    ${start} var homeTitle: ${end}("home.title", defaultValue: "Home \\"sweet\\"\\u{a}100%", table: "Localizable", bundle: .main) }
    ${start} func swapped(_ arg1: Double, _ arg2: String) -> ${end}("swapped", defaultValue: "\\(arg1) \\(arg2)", table: "Localizable", bundle: .main) }
    ${start} func trees(birds: Int, _ arg2: String) -> ${end}("trees", defaultValue: "\\(birds) in \\(arg2)", table: "Localizable", bundle: .main) }
    ${start} func userPosts(user: String, count: Int) -> ${end}("user-posts", defaultValue: "\\(user) has \\(count) posts", table: "Localizable", bundle: .main) }
    enum SettingsTexts {
        ${start} var title: ${end}("title", defaultValue: "Settings", table: "Settings Texts", bundle: .main) }
    }
}
`)
  expect(catalogSymbols(catalogs, 'Text("home.title")', '.main')).toBe('')
  // A member of a type in the extension isn't one of the extension, and the other way around.
  const inner = (body: string) => catalogSymbols(catalogs, `extension LocalizedStringResource { ${body} }; Text(.taken); Text(.SettingsTexts.title)`, '.main')
  expect(inner('enum Mine { static var taken: LocalizedStringResource { .taken } }')).toContain('var taken:')
  expect(inner('static var title: LocalizedStringResource { "x" }')).toContain('var title:')
  expect(inner('static var all: [Self] { [.taken] }; static var taken: LocalizedStringResource { "x" }')).not.toContain('var taken:')
})

test('takes nothing as a language that leads out of the demo', async () => {
  const names = ['../../../out', 'en-/../../../out', '/out', 'a\\b', '..', 'de']
  const bad = catalog({ Hello: { localizations: Object.fromEntries(names.map(name => [name, unit('Hallo')])) } })
  const { tables, problems } = await readTexts([file('Kit/Localizable.xcstrings', bad)], 'en')
  expect([...tables.keys()].sort()).toEqual(['de', 'en'])
  expect(problems.join()).toContain('"Hello" in ../../../out, which is no language')
  const own = await readTexts([file('Kit/Localizable.xcstrings', { ...bad, sourceLanguage: '../../out' })], 'en')
  expect([own.source, own.tables.size]).toEqual([undefined, 0])
  const kit = { name: 'Kit', from: {} as any, defaultLocalization: '../../out', files: new Map<string, string | Uint8Array>([['Kit/en.lproj/Localizable.strings', Buffer.from('"a" = "b";')]]) }
  expect((await textsOf(folder, { resources: [], settings: {} }, [kit])).bundles.map(one => one.development)).toEqual(['en', 'en'])
  const table = (language: string) => [{ name: '', development: 'en', languages: [], tables: new Map([[language, new Map([['Localizable', new Map([['a', 'b']])]])]]) }]
  expect(() => writeTexts(join(folder, 'site'), table('../../out'))).toThrow('outside the demo')
})
