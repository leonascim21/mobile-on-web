import { createHash } from 'node:crypto'
import { constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, sep } from 'node:path'
import { isWithin } from '../paths.ts'
import { CommandError, run } from '../run.ts'
import { swap, swapped, toolsDay, toolsFor } from './bare.ts'
import { type StandIn, standIns } from './modules.ts'
import { type ExpoProject, isSkipped, type Manifest, readManifest } from './project.ts'

const hashOf = (...parts: string[]) => createHash('sha256').update(parts.join('\0')).digest('hex')

/** Installs in a folder unless that is what was installed there last. Nothing of a package is run. */
async function once(folder: string, wanted: string, install: () => Promise<unknown>) {
  const mark = join(folder, 'installed')
  if (existsSync(mark) && readFileSync(mark, 'utf8') === wanted) return
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  await install()
  writeFileSync(mark, wanted)
}

async function install(command: string, args: string[], folder: string, env: Record<string, string> = {}, needed = 'The packages couldn’t be installed. That needs the internet, or packages that you installed in the project yourself.') {
  // In production they would leave out the tools that the app is built with.
  try { await run(command, args, { cwd: folder, env: { ...env, CI: '1', NODE_ENV: 'development' } }) } catch (error) {
    if (!(error instanceof CommandError)) throw error
    const name = command === 'npx' ? 'yarn' : command
    throw new Error(error.output ? `${needed} ${error.message}` : `The packages are installed with ${name}, which isn’t there. Install it, or the project’s packages.`)
  }
}

/** The folders with a package.json of their own in a workspace, from its top. An app by itself is the only one. */
export function membersOf(project: ExpoProject): string[] {
  const { whole, root } = project, found = ['']
  const look = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = join(folder, entry.name)
      if (!entry.isDirectory() || entry.name.startsWith('.') || isSkipped(path, project)) continue
      if (existsSync(join(path, 'package.json'))) found.push(relative(whole, path))
      look(path)
    }
  }
  if (whole !== root) look(whole)
  return found
}

/** Yarn's own settings without the programs they name, which are the project's. */
const withoutPrograms = (text: string) => text.replace(/^plugins:[^\n]*\n(?:(?:[ \t-][^\n]*)?\n)*/m, '').replace(/^yarnPath:.*\n?/m, '')

/**
 * The folder with the packages of the project, or of the workspace the app is in. It is the project's own if they are installed
 * there. If not, they are installed in the build's folder, in the versions the project asks for.
 */
export async function packagesOf(project: ExpoProject, work: string): Promise<string> {
  const { whole, installer } = project
  if (project.isInstalled) return whole
  if (!installer) throw new Error('This project has no list of the versions it uses, such as package-lock.json. Install its packages once, so that there is one.')
  const folder = join(work, 'packages'), members = membersOf(project), isThere = (name: string) => existsSync(join(whole, name))
  // Packages can also come from the project itself: as an archive, or as a folder.
  const local = members.flatMap(member => Object.values({ ...readManifest(join(whole, member))?.dependencies, ...readManifest(join(whole, member))?.devDependencies }).flatMap(range => {
    const path = /^(?:(?:file|link|portal):|(?=\.\.?\/))([^#]+)/.exec(range)?.[1]
    return path && existsSync(join(whole, member, path)) && isWithin(join(whole, member, path), whole) ? [relative(whole, join(whole, member, path))] : []
  })).filter(Boolean)
  const files = [...members.map(member => join(member, 'package.json')), ...[installer.lock, '.npmrc', '.yarnrc', '.yarnrc.yml', 'pnpm-workspace.yaml', 'bunfig.toml', '.pnpmfile.cjs'].filter(isThere)]
  const folders = [...new Set([...['patches', '.yarn/patches'].filter(isThere), ...local])]
  // What Yarn keeps in the project, so that nothing has to come from the internet.
  const cache = installer.lock === 'yarn.lock' && isThere('.yarn/cache')
  const all = folders.flatMap(one => (statSync(join(whole, one)).isFile() ? [one] : readdirSync(join(whole, one), { recursive: true, encoding: 'utf8' }).sort().map(name => join(one, name)).filter(name => !name.split(sep).includes('node_modules') && statSync(join(whole, name), { throwIfNoEntry: false })?.isFile())))
  const wanted = hashOf(...[...files, ...all].flatMap(name => [name, readFileSync(join(whole, name), 'latin1')]))
  await once(folder, wanted, async () => {
    for (const name of [...files, ...all]) {
      mkdirSync(dirname(join(folder, name)), { recursive: true })
      copyFileSync(join(whole, name), join(folder, name), constants.COPYFILE_FICLONE)
    }
    if (files.includes('.yarnrc.yml')) writeFileSync(join(folder, '.yarnrc.yml'), withoutPrograms(readFileSync(join(whole, '.yarnrc.yml'), 'utf8')))
    if (cache) cpSync(join(whole, '.yarn/cache'), join(folder, '.yarn/cache'), { recursive: true, dereference: true, mode: constants.COPYFILE_FICLONE })
    console.log(`Installing the app’s packages with ${installer.command === 'npx' ? 'yarn' : installer.command}. The project itself isn’t changed.`)
    // Expo needs packages in folders. What a project's settings for Yarn add to it stays out, such as a program of its own.
    await install(installer.command, installer.args, folder, {
      YARN_NODE_LINKER: 'node-modules', YARN_IGNORE_PATH: '1', YARN_ENABLE_TELEMETRY: '0', YARN_ENABLE_STRICT_SETTINGS: '0',
      ...cache ? { YARN_ENABLE_GLOBAL_CACHE: '0', YARN_CACHE_FOLDER: join(folder, '.yarn/cache') } : {},
    })
    // What the project itself runs after installing, if it is this.
    const patch = join(folder, 'node_modules/patch-package/index.js')
    if (!folders.includes('patches') || !existsSync(patch)) return
    const said = await run(process.execPath, [patch], { cwd: folder }).catch(error => { if (error instanceof CommandError) return error.output; throw error })
    const failed = [...said.matchAll(/Failed to apply patch for package (\S+)/g)].map(([, name]) => name)
    if (failed.length) console.log(`The patches of the app for these packages don’t fit, so they are as they were: ${failed.join(', ')}`)
  })
  return folder
}

/** A module as the app would find it. */
export function resolveFrom(folder: string, name: string): string | undefined {
  try { return createRequire(join(folder, 'package.json')).resolve(name) } catch { return undefined }
}

export const versionIn = (folder: string, name: string): string | undefined => {
  const file = resolveFrom(folder, `${name}/package.json`)
  return file && JSON.parse(readFileSync(file, 'utf8')).version
}

/** Goes by the first two numbers. */
function isBefore(version: string, limit: string): boolean {
  const [major = 0, minor = 0] = version.split('.').map(Number), [limitMajor = 0, limitMinor = 0] = limit.split('.').map(Number)
  return major < limitMajor || (major === limitMajor && minor < limitMinor)
}

/** What stands in for the packages in a folder, by their versions there. Of one that isn't installed `asked` has the version. */
export function standInsFor(folder: string, asked: Manifest['dependencies'] = {}): StandIn[] {
  // One for older versions of a package goes before the one for all of them.
  const older = standIns.filter(({ names: [name], before }) => before && isBefore(versionIn(folder, name!) ?? /\d[\d.]*/.exec(asked[name!] ?? '')?.[0] ?? '0', String(before)))
  return standIns.filter(one => older.includes(one) || (!one.before && !older.some(({ names }) => names[0] === one.names[0])))
}

/** What plays or draws for a package in a browser, in a version of our own. */
const withPackage: Record<string, [name: string, version: string]> = {
  'lottie-react-native': ['lottie-web', '5.13.0'],
  // The last one that isn't made for the newest browsers only.
  'react-native-pdf': ['pdfjs-dist', '3.11.174'], 'react-native-pdf-light': ['pdfjs-dist', '3.11.174'],
  '@rive-app/react-native': ['@rive-app/canvas', '2.61.0'], 'rive-react-native': ['@rive-app/canvas', '2.61.0'],
}

/**
 * What an app needs in a browser if it doesn't have it: what every one does, in the versions its Expo or React Native is made for, and
 * what its packages do. One without Expo also gets that, because it builds the demo.
 */
export async function addForWeb(app: string, work: string, isBare = false): Promise<{ folder?: string, added: Record<string, string> }> {
  const expo = isBare ? undefined : resolveFrom(app, 'expo/package.json'), native = versionIn(app, 'react-native')
  if (isBare ? !native : !expo) throw new Error(`The app’s packages are there, but ${isBare ? 'React Native' : 'Expo'} isn’t one of them. Install them again.`)
  const fits = expo ? JSON.parse(readFileSync(join(dirname(expo), 'bundledNativeModules.json'), 'utf8')) as Record<string, string> : toolsFor(native!).packages
  const exact = (range: string | undefined) => range?.replace(/^[~^]/, '')
  const wanted: Record<string, string | undefined> = {
    ...isBare ? fits : { 'react-native-web': exact(fits['react-native-web']), '@expo/metro-runtime': exact(fits['@expo/metro-runtime']) },
    // Has to be the same as React itself.
    'react-dom': versionIn(app, 'react'),
    ...Object.fromEntries(Object.entries(withPackage).flatMap(([name, one]) => (versionIn(app, name) ? [one] : []))),
  }
  const added = Object.fromEntries(Object.entries(wanted).flatMap(([name, version]) => {
    const is = versionIn(app, name) ?? (name === '@expo/metro-runtime' && expo ? versionIn(dirname(expo), name) : undefined)
    return version && (!is || (isBare && name in fits) || (name === 'react-dom' && is !== version) || (name === 'react-native-web' && isBefore(is, version))) ? [[name, version]] : []
  }))
  if (!Object.keys(added).length) return { added }
  const folder = join(work, 'web'), manifest = JSON.stringify({ private: true, dependencies: added })
  await once(folder, manifest, async () => {
    writeFileSync(join(folder, 'package.json'), manifest)
    console.log(`Installing ${Object.keys(added).join(', ')}, which the app needs in a browser. The project itself isn’t changed.`)
    const get = (...more: string[]) => install('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--legacy-peer-deps', ...more], folder, {}, 'What the app needs in a browser couldn’t be installed. That needs the internet once. Later builds of the app use what is there.')
    await (isBare ? get(`--before=${toolsDay}`) : get()).catch(error => {
      // Some versions of npm take no day when the settings say how old a package has to be. That age can say the same day.
      if (!isBare || !/min-release-age/.test(String(error))) throw error
      return get(`--min-release-age=${((Date.now() - Date.parse(toolsDay)) / 86_400_000).toFixed(4)}`)
    })
    // React is the app's own. A second one would have no idea of the first.
    for (const name of ['react', 'react-native']) rmSync(join(folder, 'node_modules', name), { recursive: true, force: true })
  })
  return { folder: join(folder, 'node_modules'), added }
}

/** Writes caches next to itself, which would be in the project. */
const writesInside = ['react-native-css-interop', 'nativewind', 'react-native-css', 'uniwind']

/**
 * Makes a `node_modules` that has those of `from`, and of `more` what is missing there. Only those in `writesInside` are copies, each
 * of them once, and `copies` has their places. Nothing may be written to the others.
 */
function link(to: string, from: string, more: string | undefined, move: (path: string) => string, copies: Map<string, string>) {
  mkdirSync(to, { recursive: true })
  for (const folder of [from, more]) {
    if (!folder || !existsSync(folder)) continue
    for (const name of readdirSync(folder)) {
      if (['.cache', '.bin', '.package-lock.json'].includes(name)) continue
      const names = name.startsWith('@') ? readdirSync(join(folder, name)).map(one => join(name, one)) : [name]
      for (const one of names) {
        const place = join(to, one)
        if (lstatSync(place, { throwIfNoEntry: false }) || !existsSync(join(folder, one))) continue
        mkdirSync(dirname(place), { recursive: true })
        const real = realpathSync(join(folder, one)), copy = copies.get(real)
        if (copy || !writesInside.includes(one)) { symlinkSync(copy ?? move(real), place, 'junction'); continue }
        copies.set(real, place)
        cpSync(real, place, { recursive: true })
        // pnpm keeps what a package needs next to that package, in a folder for each of them. The copy isn't there.
        const around = dirname(real)
        if (around.endsWith(`${sep}node_modules`) && around !== realpathSync(folder)) link(join(place, 'node_modules'), around, undefined, move, copies)
      }
    }
  }
}

/**
 * Copies the project to a folder where the build can change it, with its packages linked in. In a workspace that is all of it,
 * because apps also use files of each other. Returns where the app is in there.
 */
export function copyProject(project: ExpoProject, packages: string, web: string | undefined, tree: string, added: Record<string, string> = {}): string {
  const { whole, root } = project, isOwn = packages === whole
  rmSync(tree, { recursive: true, force: true })
  const withPackages: string[] = []
  cpSync(whole, tree, {
    recursive: true, dereference: true, mode: constants.COPYFILE_FICLONE, // Takes no room where the disk can share it.
    filter(path) {
      const is = statSync(path, { throwIfNoEntry: false })
      // A link that leads nowhere, or something of a program that runs.
      if (!is?.isFile() && !is?.isDirectory()) return false
      if (path.endsWith(`${sep}node_modules`)) withPackages.push(dirname(path))
      // A link out of the project can lead to the whole disk, and one to a folder that it is in has no end.
      return !isSkipped(path, project) && (!lstatSync(path).isSymbolicLink() || (isWithin(path, whole) && !isWithin(dirname(path), path)))
    },
  })
  // A package of the workspace is one that the app's own code is in, so that is the copy.
  const move = (real: string) => {
    const from = [whole, packages].find(one => isWithin(real, one)), inside = from && relative(realpathSync(from), real)
    return inside !== undefined && !inside.split(sep).includes('node_modules') ? join(tree, inside) : real
  }
  const app = join(tree, relative(whole, root)), copies = new Map<string, string>()
  // Before the app's own, which can have another version that doesn't fit, or another Expo from a package.
  for (const name of Object.keys(added)) {
    mkdirSync(dirname(join(app, 'node_modules', name)), { recursive: true })
    symlinkSync(realpathSync(join(web!, name)), join(app, 'node_modules', name), 'junction')
  }
  if (project.isXcode) for (const folder of new Set([tree, app])) for (const name of Object.keys(swapped)) swap(join(folder, 'node_modules'), name)
  const places = isOwn ? withPackages.map(folder => relative(whole, folder)) : membersOf(project), own = relative(whole, root)
  for (const place of new Set([own, ...places])) link(join(tree, place, 'node_modules'), join(packages, place, 'node_modules'), place === own ? web : undefined, move, copies)
  // Expo looks for some packages of its own in the app, and a package manager can have put them where only Expo finds them.
  const expo = dirname(resolveFrom(app, 'expo/package.json') ?? app)
  for (const name of Object.keys(readManifest(expo)?.dependencies ?? {})) {
    const place = join(app, 'node_modules', name), file = lstatSync(place, { throwIfNoEntry: false }) || resolveFrom(app, `${name}/package.json`) ? undefined : resolveFrom(expo, `${name}/package.json`)
    if (!file) continue
    mkdirSync(dirname(place), { recursive: true })
    symlinkSync(dirname(file), place, 'junction')
  }
  return app
}
