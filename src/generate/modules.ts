import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, extname, join, relative, resolve } from 'node:path'
import { home } from '../home.ts'
import type { Report } from '../inspect.ts'
import { builtName, isInterface } from '../interface.ts'
import { available, ours, shims } from '../runtime.ts'
import { blank, importedModule } from '../swift.ts'
import { apple } from '../apple.ts'
import type { Pin } from '../xcode/pins.ts'
import type { Pod } from '../xcode/podfile.ts'
import { moduleNameOf } from '../xcode/settings.ts'
import { edited, withCellsThatCanBeMade, withEmptyLayers, withObjectsOnMain, withoutDescriptions, withoutTwins } from './edits.ts'
import { withDelegatesThatCanBeMade } from './delegates.ts'
import { withOverridesInClasses } from './extensions.ts'
import { type InterfaceFile, withInterface } from './interface.ts'
import { withDelegateProxies } from './proxies.ts'
import { asOnPhone, asOnWeb } from './source.ts'
import { withOptionalRequirements } from './optional.ts'
import { bringTexts } from './texts.ts'
import { withDataModels } from './coredata.ts'
import { compiledLines, isGiven } from './conditions.ts'
import { withCoreML } from './coreml.ts'
import { cPartsOf, functionsIn, missingLibrary, sqliteFor } from './c.ts'
import { applies, conditionsOf, type Module, settingsFromPackage, settingsFromXcode } from './package.ts'
import type { Wanted } from './web.ts'
import { checkPlaces, filesOf, filesUnder, folderOf, inSwift, type Package, Packages, parts, targetStandIns } from './packages.ts'
import { asPackage, asPod, podResources, Pods, podsInProject, replacementFor, swiftParts } from './pods.ts'

/** A module with the files it is made of, by their place in the generated package's Sources/<module>. */
export interface Source extends Module {
  files: Map<string, string | Uint8Array>
  /** The package from the web it is part of, and where that is. */
  from?: Pin & { folder: string }
  /** Whether it is our stand-in for a part of a package. */
  isPretended?: true
  /** Whether it is a pod, whose files an iPhone has among the app's own. */
  isPod?: true
  /** What in it can't be there, for the report. */
  lost?: string[]
  /** The app's storyboards and xibs as the page reads them, by their place among its files. A package has them in its own. */
  interfaces?: Map<string, string>
  /** Its data models made in Xcode: where they are on this computer, by their place. */
  dataModels?: Map<string, string>
  /** Its Core ML models, in the same way. */
  models?: Map<string, string>
  /** What the site has in the place of the app's compiled data models and Core ML models. */
  compiledModels?: Map<string, string>
}

/** Modules of packages that can't be built, and why. */
export type Gone = Map<string, string>

export const importsOf = (files: Iterable<string | Uint8Array>): string[] => {
  const found = new Set<string>()
  for (const file of files) {
    if (typeof file !== 'string') continue
    for (const line of blank(file).split('\n')) {
      const module = importedModule(line)
      if (module) found.add(module)
    }
  }
  return [...found].sort()
}

/** The modules that a file imports in lines that certainly count, with these conditions set. */
function importsForSure(file: string, flags: Set<string>): string[] {
  const lines = blank(asOnPhone(file)).split('\n'), isCompiled = compiledLines(lines, flags, () => true)
  return lines.flatMap((line, index) => (isCompiled[index] === true ? importedModule(line) ?? [] : []))
}

/** What Swift calls a module. */
export const nameInSwift = (name: string) => name.replaceAll('-', '_')

/** The place of a file in the generated package: its path in the project, which the compiler's messages then show. */
export const placeOf = (file: string, base: string) => relative(base, file).replaceAll('../', '_up/')

const isLfsNote = (file: string) => statSync(file).size < 1024 && readFileSync(file, 'latin1').startsWith('version https://git-lfs.github.com/spec/')

/** What Xcode compiles and nothing here can, among these files. A folder of one counts once. */
export const notCompiled = (files: string[]): string[] =>
  [...new Set(files.flatMap(file => /^.*?\.(?:xcmappingmodel|momd?|intentdefinition)(?=\/|$)/.exec(file)?.[0] ?? []))]
export const whatIsMissing = (file: string) => `What is in \`${file}\` is missing, because it can’t be compiled for a browser yet.`

/** Where the files of a package from the web are in the generated one. Its places are also what "overrides" takes. */
const fromWeb = '_packages'

const syntax = 'swift-syntax'

const standInOwner: Package = { folder: '', identity: 'mobile-on-web', traits: new Set(), dump: { name: '', toolsVersion: { _version: '6.0' }, swiftLanguageVersions: null, dependencies: [], products: [], targets: [] } }

/** Everything to compile: the app, its packages' modules, and our stand-ins. What can't be compiled ends up in `gone`. */
export async function modulesFor(report: Report, overrides: Map<string, string | null>, swift: string, choose: (inside: Wanted[][]) => Promise<Pin[]> = async () => [], gone: Gone = new Map()): Promise<Source[]> {
  const { base, root, target } = report
  const read = (file: string) => readFileSync(file, 'utf8')
  /** The place an override is for: a file of the project, or of a package from the web. */
  const placeFor = (path: string) => (path.startsWith(`${fromWeb}/`) ? path : placeOf(resolve(root, path), base))
  const leftOut = new Set([...overrides].filter(([, replacement]) => replacement === null).map(([path]) => placeFor(path))), replaced = new Set([...overrides.keys()].map(placeFor))

  const packages = new Packages(swift, choose)
  for (const path of target.localPackages) await packages.openLocal(resolve(base, path))

  const modules = new Map<string, Source & { owner: Package }>()
  const addPart = (name: string): string[] => {
    if (modules.has(name)) return [name]
    const folder = join(parts, name), files = new Map(filesUnder(folder).map(file => [relative(folder, file), read(file)]))
    const module = { name, files, resources: [], imports: [], isPretended: true as const, settings: ['.swiftLanguageMode(.v5)'], owner: standInOwner }
    modules.set(name, module)
    importsOf(files.values()).filter(one => existsSync(join(parts, one))).forEach(addPart)
    return [name]
  }
  const addProduct = async (name: string, owner?: Package, from?: string): Promise<string[]> => {
    // Xcode's way to name a build tool.
    if (name.startsWith('plugin:')) return []
    if (from === syntax || owner?.dump.dependencies.some(kind => kind.sourceControl?.some(one => one.identity === syntax)) && /^Swift(?:Syntax|Parser|Operators|Diagnostics|CompilerPlugin|BasicFormat|IfConfig|LexicalLookup)/.test(name)) return [`${syntax}/${name}`]
    const found = await packages.find(name, owner, from)
    if (found === 'ported') return []
    if (found && 'standIn' in found) return addPart(found.standIn)
    if (found) {
      const added: string[] = []
      for (const one of found.dump.products.find(product => product.name === name)!.targets) added.push(...await addTarget(found, one))
      return added
    }
    if (available.has(name)) return []
    throw new Error(`${owner ? owner.identity : 'The app'} uses the package product ${name}, which isn’t in ${from ? `the package ${from}` : 'any package of the project'}.`)
  }
  const addTarget = async (owner: Package, name: string): Promise<string[]> => {
    const found = owner.dump.targets.find(one => one.name === name)
    if (!found) return addProduct(name, owner)
    const standIn = owner.pin && !owner.pod ? targetStandIns[owner.identity]?.[name] : undefined
    if (standIn && modules.get(standIn)?.isPretended) return [standIn]
    const known = modules.get(name)
    if (known) {
      if (known.owner !== owner) throw new Error(`Two packages both have a module called ${name}: ${known.owner.identity} and ${owner.identity}`)
      return [name]
    }
    if (gone.has(name)) return []
    const { pod } = owner
    const cannot = (why: string) => { if (standIn) return addPart(standIn); gone.set(nameInSwift(name), `${pod ? 'the pod ' : ''}${owner.identity} ${why}`); return [] }
    if (found.type === 'binary') return cannot('only has it as a finished program for iPhones')
    if (found.type === 'plugin') return []
    const isMacro = found.type === 'macro'
    const folder = pod ? owner.folder : folderOf(owner, found)
    if (!folder) throw new Error(`The sources of ${name} are not where ${owner.dump.name}’s Package.swift says`)
    checkPlaces(owner, found, folder)

    const inPackage = (path: string) => { const file = pod?.places.get(path) ?? path; return owner.pin ? join(fromWeb, owner.identity, relative(owner.folder, file)) : placeOf(file, base) }
    const from = owner.pin && { ...owner.pin, folder: owner.folder }
    // Small parts of well-known packages that are in Objective-C, written again in Swift.
    const ours = join(parts, name), shared = { name, owner, ...(from ? { from } : {}), packageName: owner.identity, resources: [], imports: [], uses: [], defaultLocalization: undefined }
    if (owner.pin && inSwift[name] === owner.identity) {
      const files = new Map(filesUnder(ours).map(file => [inPackage(join(folder, basename(file))), read(file)]))
      modules.set(name, { ...shared, files, settings: ['.swiftLanguageMode(.v5)'] })
      return [name]
    }
    if (found.type === 'system') {
      const files = sqliteFor(folder, filesUnder(folder))
      if (!files) return cannot('uses a library of the system for it')
      modules.set(name, { ...shared, kind: 'c', files, uses: ['SQLite3'], settings: [], c: { publicHeaders: 'include', flags: [], cxxFlags: [], libraries: [], settings: [] } })
      return [name]
    }
    if (found.type !== 'regular' && !isMacro) return cannot(`has it as a target of type ${found.type}, not as a library`)

    const { code, headers, shaders, resources } = pod ?? filesOf(folder, found), lost: string[] = []
    // Git LFS keeps a note in the place of a file, which is only fetched for those who have LFS.
    if (owner.pin) for (const one of resources) one.files = one.files.filter(file => {
      if (!isLfsNote(file)) return true
      lost.push(`\`${inPackage(file)}\` is missing: the package keeps it in Git LFS, which isn’t downloaded.`)
      return false
    })
    const dataModels = new Map<string, string>()
    for (const one of resources) one.files = one.files.filter(file => {
      const model = /^.*?\.xcdatamodeld?(?=\/)/.exec(file)?.[0]
      if (model) dataModels.set(inPackage(model), model)
      return !model
    })
    const models = new Map<string, string>()
    // What a package only copies stays as it is, also on an iPhone.
    for (const one of resources) one.files = one.files.filter(file => {
      const model = /^.*?\.(?:mlmodelc?|mlpackage)(?=\/|$)/.exec(file)?.[0]
      if (!model || one.rule === 'copy' && !pod && !model.endsWith('c')) return true
      models.set(inPackage(model), model)
      return model.endsWith('c')
    })
    const kept = code.filter(file => !leftOut.has(inPackage(file)))
    const isSwift = code.some(file => extname(file) === '.swift') || !code.length && !headers.length
    const files = new Map<string, string | Uint8Array>()
    let c: Source['c']
    const isNotSwift = (file: string) => extname(file) !== '.swift'
    if (pod) {
      const other = kept.find(isNotSwift)
      if (swiftParts[name] && other) {
        // The same part is a module of its own in the package, which we have in Swift.
        for (const file of filesUnder(join(parts, swiftParts[name]))) files.set(inPackage(join(folder, 'MobileOnWeb', basename(file))), read(file))
        for (const file of code.filter(isNotSwift)) code.splice(code.indexOf(file), 1)
      } else if (other) {
        const kind = ['.m', '.mm'].includes(extname(other)) ? 'Objective-C' : 'C'
        return cannot(`has ${kept.some(file => !isNotSwift(file)) ? `a part of it in ${kind}, such as ${inPackage(other)}` : `it in ${kind}`}`)
      }
      // It can also be in a header alone. A file that is replaced may do without.
      if (headers.length && !swiftParts[name]) {
        const words = new Set(kept.filter(file => !replaced.has(inPackage(file))).flatMap(file => blank(read(file)).match(/\w+/g) ?? []))
        const header = headers.find(file => functionsIn(read(file)).some(one => words.has(one)))
        if (header) return cannot(`has a part of it in C, such as ${inPackage(header)}`)
      }
      if (!code.length) return cannot(pod.finished.length ? 'only has it as a finished program for iPhones' : 'has no code of its own')
    } else if (isSwift) {
      const other = [...kept, ...owner.pin ? [] : shaders.filter(file => !leftOut.has(inPackage(file)))].find(file => extname(file) !== '.swift')
      if (other) {
        const place = owner.pin ? inPackage(other) : relative(root, other)
        throw new Error(`${place} isn’t Swift, so it can’t be built yet. If the app can do without it, leave it out with null, under "overrides" in mobile-on-web.json.`)
      }
    } else {
      if (kept.some(file => ['.m', '.mm'].includes(extname(file)))) return cannot('has it in Objective-C')
      const library = missingLibrary([...headers, ...kept])
      if (library) return cannot(`has it in C that needs ${library}, which a browser doesn’t have`)
      for (const file of headers) files.set(inPackage(file), readFileSync(file))
      // A target has to have a source.
      if (!code.length) files.set('empty.c', '\n')
      c = cPartsOf(owner, found, folder, [...headers, ...kept], inPackage, join(home().frameworks, 'Tools/Coverage'))
    }
    // The shaders of the app's own package only get here if they are left out, which the overrides then find.
    if (!owner.pin && !pod) for (const file of shaders) files.set(inPackage(file), '')
    for (const file of code) files.set(inPackage(file), extname(file) === '.swift' ? read(file) : readFileSync(file))
    if (owner.pin) for (const [name, content] of files) {
      const text = Buffer.from(content as Uint8Array).toString(), now = edited(pod ? asPackage[owner.identity] ?? owner.identity.toLowerCase() : owner.identity, name, text)
      if (now !== text) files.set(name, now)
    }
    if (pod) for (const [name, content] of files) if (typeof content === 'string') files.set(name, asPod(content))
    for (const one of resources) for (const file of one.files) files.set(inPackage(file), readFileSync(file))
    for (const [file, place] of pod?.copies ?? []) { const content = files.get(inPackage(file)); if (content !== undefined) files.set(inPackage(place), content) }
    // The pictures of a bundle go with all others. This is what Xcode leaves in their place, so that the bundle is there.
    if (pod) for (const file of [...files.keys()]) { const bundle = /^(.*?\.bundle\/).*\.xcassets\//.exec(file)?.[1]; if (bundle) files.set(`${bundle}Assets.car`, new Uint8Array()) }
    const { dump } = owner
    const module: Source & { owner: Package } = {
      ...shared, kind: isMacro ? 'macro' : c ? 'c' : 'swift', files, ...(c ? { c } : {}), ...(pod ? { isPod: true as const } : {}), dataModels, models,
      ...(pod && [...files.keys()].some(file => file.includes(`/${podResources}/`)) ? { exclude: [inPackage(join(folder, podResources))] } : {}),
      resources: pod ? [] : resources.filter(one => one.files.length).map(({ path, rule }) => `.${rule}(${JSON.stringify(inPackage(path))})`),
      defaultLocalization: dump.defaultLocalization ?? undefined,
      settings: c ? [] : pod?.settings ?? settingsFromPackage(found.settings, Number.parseInt(dump.toolsVersion._version), dump.swiftLanguageVersions, owner.traits),
      lost: [
        ...lost, ...owner.pin || pod ? shaders.map(file => `\`${inPackage(file)}\` does nothing, because shaders can’t be compiled for a browser yet.`) : [],
        ...notCompiled(resources.flatMap(one => one.files.map(inPackage))).map(whatIsMissing),
      ],
    }
    modules.set(name, module)
    const uses = new Set<string>()
    for (const dependency of found.dependencies) {
      const [kind, value] = Object.entries(dependency)[0]! as [string, any[]]
      if (!applies(value[kind === 'product' ? 3 : 1], owner.traits)) continue
      const added = kind === 'product' ? await addProduct(value[0], owner, value[1] ?? undefined) : await addTarget(owner, value[0])
      added.forEach(one => uses.add(one))
    }
    if (pod) for (const one of importsOf([...files].filter(([file]) => !leftOut.has(file)).map(([, file]) => file))) if (one !== name) (await addPod(one, pod.lock)).forEach(one => { if (one !== name) uses.add(one) })
    module.uses = [...uses]
    // What C headers offer depends on the system they are read on, and Swift code around them has to ask for the same.
    if (!isMacro && !c && owner.pin && module.uses.some(one => modules.get(one)?.kind === 'c')) module.platform = 'web'
    return [name]
  }
  const pods = report.podfile?.pods && new Pods(report.podfile, target.settings.SWIFT_VERSION)
  /** The pod with a module that the app or another pod imports. A package that is in the project as well wins. */
  const addPod = async (module: string, from?: Pod): Promise<string[]> => {
    if (modules.has(module)) return [module]
    const pod = await pods!.find(module, from)
    if (!pod || gone.has(module)) return []
    if ('reason' in pod) { gone.set(module, pod.reason); return [] }
    const replacement = replacementFor(pod, report.podfile!)
    if (replacement) return replacement === 'ported' ? [] : addPart(module)
    const owner = await pods!.open(pod), name = 'reason' in owner ? module : owner.dump.targets[0]!.name
    if ('reason' in owner) gone.set(module, `the pod ${pod.name} ${owner.reason}`)
    // It comes along with the pod, which can have code of its own that does without.
    else if (name !== module) gone.set(module, `the pod ${pod.name} only has it as a finished program for iPhones`)
    return 'reason' in owner ? [] : addTarget(owner, name)
  }
  const addresses = new Map(target.webProducts.map(one => [one.name, one.identity]))
  let appUses: string[]
  // One package can ask for more of another that has been read already. Then everything is read again with that.
  do {
    packages.grown = false
    modules.clear()
    gone.clear()
    appUses = []
    for (const name of target.products) appUses.push(...await addProduct(name, undefined, addresses.get(name)))
  } while (packages.grown)

  // The project doesn't say which pods it uses, only the code does.
  if (report.podfile) {
    const changed = new Set([...overrides.keys()].map(path => resolve(root, path)))
    const own = target.sources.filter(path => !changed.has(join(base, path))).map(path => read(join(base, path)))
    const replacements = [...overrides.values()].filter(file => file !== null).map(read), inInterfaces = modulesInInterfaces(interfacesIn(base, target.resources))
    const known = new Set([...report.imports, ...podsInProject(report.podfile, root).map(one => one.name)])
    const asked = [...new Set([...importsOf(own).filter(name => known.has(name)), ...importsOf(replacements), ...inInterfaces])].sort()
    const foreign = asked.filter(name => name !== moduleNameOf(target.name, target.settings) && !target.otherModules.includes(name) && !isGiven(name))
    // Where only the compiler can say whether a line counts, it also has to say whether the module is there.
    const sure = pods ? [] : [...inInterfaces, ...[...own, ...replacements].flatMap(text => importsForSure(text, new Set(conditionsOf(target.settings))))]
    const unknown = foreign.filter(name => sure.includes(name) && !available.has(name) && !apple.has(name) && ![...modules.keys(), ...gone.keys()].map(nameInSwift).includes(name))
    if (unknown.length) throw new Error(`The app uses ${unknown.join(', ')}, and which pods the project has isn’t written down yet: there is a Podfile and no Podfile.lock. Run “pod install” once.`)
    if (pods) for (const name of foreign) appUses.push(...(await addPod(name)).filter(one => !appUses.includes(one)))
  }

  // The whole of it has no product of its own.
  const asksForAll = [...target.sources].some(path => importsOf([read(join(base, path))]).includes('Firebase'))
  if (asksForAll && modules.has('FirebaseCore') && !gone.has('Firebase')) appUses.push(...addPart('Firebase'))

  // A macro runs on this computer while the app is compiled, and so does what it is made with.
  const forMacros = new Set<string>()
  const reach = (from: string[], into: Set<string>) => from.forEach(name => {
    const module = modules.get(name)
    if (!module || into.has(name)) return
    into.add(name)
    if (module.kind !== 'macro') reach(module.uses!, into)
  })
  for (const module of modules.values()) if (module.kind === 'macro') reach(module.uses!, forMacros)
  for (const name of forMacros) modules.get(name)!.platform = 'computer'

  const app = new Map<string, string | Uint8Array>()
  for (const path of target.sources) app.set(placeOf(join(base, path), base), read(join(base, path)))
  for (const [path, replacement] of overrides) {
    const place = placeFor(path)
    const holder = [app, ...[...modules.values()].map(module => module.files)].find(files => files.has(place))
    if (!holder) throw new Error(`The override of ${path} matches no Swift file of the app. Paths are from ${root}`)
    if (replacement === null) holder.delete(place)
    else holder.set(place, read(replacement))
  }
  for (const module of modules.values()) if (module.kind !== 'c') module.imports = importsOf([...module.files].filter(([name]) => name.endsWith('.swift')).map(([, file]) => file))
  const otherNames = new Map<string, string>(), known = (name: string) => (appUses.includes(name) && otherNames.get(name)) || name
  // SwiftPM refuses two modules of one name. Swift can use another for one of them and keep the code as it is.
  for (const name of [...modules.keys()].filter(name => (modules.get(name)!.from || modules.get(name)!.isPod) && available.has(name))) {
    const module = modules.get(name)!, other = `Package${name}`, renamed = (names: string[]) => names.map(one => (one === name ? other : one))
    module.name = other
    for (const one of modules.values()) {
      if (one !== module && !one.uses?.includes(name)) continue
      one.uses = renamed(one.uses ?? [])
      one.imports = renamed(one.imports)
      one.settings = [...one.settings, `.unsafeFlags(["-module-alias", "${name}=${other}"])`]
    }
    otherNames.set(name, other)
  }
  // These are extensions of framework types, which only the module they are compiled into can see.
  for (const file of filesUnder(join(shims, 'App'))) app.set(join('MobileOnWeb', basename(file)), read(file))
  const appName = moduleNameOf(target.name, target.settings)
  if (modules.has(appName)) throw new Error(`The app and one of its packages both have a module called ${appName}`)
  // An app can have the name of a framework it doesn't use, such as Contacts. Its own name still means the app itself.
  const appModule = available.has(appName) ? `App${appName}` : appName

  const all: Source[] = [
    ...[...modules.values()].map(({ owner, ...module }) => module),
    {
      name: appModule, isApp: true, files: app, resources: [], imports: importsOf(app.values()).filter(name => name !== appName).map(known), uses: appUses.map(known),
      settings: [...settingsFromXcode(target.settings), ...[...otherNames].filter(([name]) => appUses.includes(name)).map(([name, other]) => `.unsafeFlags(["-module-alias", "${name}=${other}"])`), ...(appModule === appName ? [] : [`.unsafeFlags(["-module-alias", "${appName}=${appModule}"])`])],
    },
  ]
  all.at(-1)!.dataModels = new Map(target.resources.filter(path => /\.xcdatamodeld?$/.test(path)).map(path => [placeOf(join(base, path), base), join(base, path)]))
  all.at(-1)!.models = new Map(target.resources.filter(path => /\.(?:mlmodelc?|mlpackage)$/.test(path)).map(path => [placeOf(join(base, path), base), join(base, path)]))
  const own = new Set(all.map(module => module.name))
  for (const module of all) withDataModels(module, own)
  for (const module of all) withCoreML(module, module.isApp ? target.settings.COREML_CODEGEN_LANGUAGE : undefined)
  const standIns = new Map<string, Source>()
  const addStandIn = (name: string) => {
    if (standIns.has(name) || own.has(name)) return
    const folder = join(shims, 'Sources', name)
    const files = new Map(filesUnder(folder).map(file => [relative(folder, file), read(file)]))
    const imports = name === 'WebLibc' ? [] : importsOf(files.values())
    standIns.set(name, { name, files, imports, resources: [], settings: name === 'WebLibc' ? [] : ['.swiftLanguageMode(.v6)'] })
    imports.filter(one => ours.has(one)).forEach(addStandIn)
  }
  all.filter(module => module.platform !== 'computer').flatMap(module => module.imports).filter(name => ours.has(name)).sort().forEach(addStandIn)
  addStandIn('WebLibc')

  const inPage = all.filter(module => module.kind !== 'c' && module.kind !== 'macro' && module.platform !== 'computer')
  withDelegateProxies(inPage.map(module => module.files))
  withOptionalRequirements(inPage.map(module => module.files))
  withCellsThatCanBeMade(inPage.map(module => module.files))
  withObjectsOnMain(inPage.map(module => module.files), inPage.map(module => module.settings.includes('.defaultIsolation(MainActor.self)')))
  bringInterfaces(inPage, interfacesIn(base, target.resources), path => relative(root, join(base, path)))
  for (const module of inPage) {
    withDelegatesThatCanBeMade(module.files)
    withOverridesInClasses(module.files, module.platform === 'web' ? asOnWeb : asOnPhone)
    for (const [name, file] of module.files) if (typeof file === 'string') module.files.set(name, withoutDescriptions(file))
    withoutTwins(module.files)
    // Foundation brings the C library with it on an iPhone, and code with C in it often counts on that.
    if (module.platform === 'web') module.files.set('MobileOnWeb/C.swift', '@_exported import WASILibc\n')
    bringMore(module)
    bringConversions(module)
    const catalogs = target.settings.STRING_CATALOG_GENERATE_SYMBOLS === 'NO' ? [] : module.isApp ? target.resources.filter(path => path.endsWith('.xcstrings')).map(path => ({ path, bytes: readFileSync(join(base, path)) }))
      : [...module.files].filter(([path]) => path.endsWith('.xcstrings')).map(([path, content]) => ({ path, bytes: Buffer.from(content as Uint8Array) }))
    bringTexts(module, catalogs)
  }
  withEmptyLayers(inPage.map(module => module.files))
  return [...standIns.values(), ...all]
}

/** The modules of the classes that storyboards and xibs name. */
const modulesInInterfaces = (files: Map<string, string>): string[] => [...files.values()].flatMap(xml => [...xml.matchAll(/\bcustomModule="(\w+)"/g)].map(match => match[1]!))

/** The storyboards and xibs of the app, by their paths. A folder of a language has its own. */
const interfacesIn = (base: string, resources: string[]): Map<string, string> => new Map(resources
  .flatMap(path => extname(path) === '.lproj' ? readdirSync(join(base, path)).sort().map(name => join(path, name)) : [path])
  .filter(path => isInterface(path) && existsSync(join(base, path))).map(path => [path, readFileSync(join(base, path), 'utf8')]))

/** Compiles the storyboards and xibs of the app and its packages, and has their classes answer to them. */
export function bringInterfaces(modules: Source[], own: Map<string, string>, shown = (path: string) => path): void {
  const app = modules.find(module => module.isApp), files: InterfaceFile[] = app ? [...own].map(([file, xml]) => ({ file, module: app.name, xml, shown: shown(file) })) : []
  for (const module of modules) for (const [file, content] of module.files) {
    if (isInterface(file) && typeof content !== 'string') files.push({ file, module: module.name, xml: Buffer.from(content).toString() })
  }
  for (const [{ file, module }, json] of withInterface(modules, files)) {
    const holder = modules.find(one => one.name === module)!, name = builtName(file)
    if (holder === app && own.has(file)) { (holder.interfaces ??= new Map()).set(file, json); continue }
    holder.files.delete(file)
    holder.files.set(name, Buffer.from(json))
    // A package's manifest names what isn't in a folder of its own.
    holder.resources = holder.resources.map(one => one.replace(JSON.stringify(file), JSON.stringify(name)))
  }
}

/** On an iPhone, UIKit brings Core Text with it, and AVFoundation the system's sounds. Here they are modules of their own, which few apps need. */
const brought: [string, RegExp][] = [
  ['CoreText', /\bk?CT(?:Font|Frame|Glyph|Line|ParagraphStyle|Run|TextAlignment|Typesetter)/],
  ['AudioToolbox', /\bAudioServices[A-Z]|\bSystemSoundID\b|\bkSystemSoundID_/],
]

export function bringMore(module: Source): void {
  for (const [name, pattern] of brought) {
    if (![...module.files.values()].some(file => typeof file === 'string' && pattern.test(blank(file)))) continue
    module.files.set(`MobileOnWeb/${name}.swift`, `@_exported import ${name}\n`)
    module.imports = [...new Set([...module.imports, name])].sort()
  }
}

/**
 * On an iPhone, `Int(date.timeIntervalSince1970 * 1000)` fits. In a browser an `Int` has 32 bits, and Swift's own conversion
 * stops the app when a number is too big. A module's own conversion is used before Swift's: this one keeps the low 31 bits
 * and the sign, so that a number used as a seed, an identifier or with `%` still works. A `CGFloat` is a `Double` here.
 */
const conversions = `import Foundation

extension Int {
    private nonisolated init(low value: Int64) {
        self = Int(exactly: value) ?? (value < 0 ? -1 : 1) * Int(truncatingIfNeeded: value.magnitude & 0x7FFF_FFFF)
    }
    nonisolated init(_ value: Int64) { self.init(low: value) }
    nonisolated init(_ value: Double) { self.init(low: Int64(value)) }
    nonisolated init(_ value: Float) { self.init(low: Int64(value)) }
    nonisolated init(_ value: UInt32) { self.init(low: Int64(value)) }
    nonisolated init(_ value: UInt64) { self.init(low: Int64(truncatingIfNeeded: value & 0x7FFF_FFFF_FFFF_FFFF)) }
}
`

export function bringConversions(module: Source): void {
  // Code that is copied into other modules can't use what only this one has.
  if ([...module.files.values()].some(file => typeof file === 'string' && /@inlinable\b|@_transparent\b/.test(blank(file)))) return
  if (![...module.files].some(([name, file]) => name.endsWith('.swift') && typeof file === 'string' && /\bInt(?:\.init\b|\()/.test(blank(file)))) return
  module.files.set('MobileOnWeb/Int.swift', conversions)
  module.imports = [...new Set([...module.imports, 'Foundation'])].sort()
}
