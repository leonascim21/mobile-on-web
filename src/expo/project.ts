import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { isDemo } from '../demo.ts'
import { findXcodeprojs } from '../xcode/project.ts'

export interface Manifest { name?: string, main?: string, dependencies?: Record<string, string>, devDependencies?: Record<string, string>, workspaces?: unknown, packageManager?: string }

export const readManifest = (folder: string): Manifest | undefined => {
  const file = join(folder, 'package.json')
  if (!existsSync(file)) return
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch (error) { throw new Error(`${file} can’t be read: ${(error as Error).message}`) }
}

/** What each package manager calls its list of versions, and how it installs exactly those without running anything. */
const managers: [lock: string, command: string, args: string[]][] = [
  ['package-lock.json', 'npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund']],
  ['npm-shrinkwrap.json', 'npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund']],
  ['yarn.lock', 'yarn', ['install', '--frozen-lockfile', '--ignore-scripts', '--non-interactive']],
  ['pnpm-lock.yaml', 'pnpm', ['install', '--frozen-lockfile', '--ignore-scripts']],
  ['bun.lock', 'bun', ['install', '--frozen-lockfile', '--ignore-scripts']],
  ['bun.lockb', 'bun', ['install', '--frozen-lockfile', '--ignore-scripts']],
]

export interface ExpoProject {
  root: string
  manifest: Manifest
  /** The folder that is copied: the one with the workspaces the app is in, or the app's own. */
  whole: string
  /** What installs its packages, by its list of versions. Without such a list nothing says which ones. */
  installer?: { lock: string, command: string, args: string[] }
  /** Whether it is made without Expo. */
  isBare?: boolean
  /** Whether its settings are in an Xcode project of its own. So they are without Expo, and where only some of Expo's packages were added. */
  isXcode?: boolean
  /** Whether its packages are there already. */
  isInstalled: boolean
}

/** Whether an app in a folder below is one of the packages of this one. */
const hasWorkspaces = (folder: string) => existsSync(join(folder, 'pnpm-workspace.yaml')) || readManifest(folder)?.workspaces !== undefined

/** Whether an app has settings for Expo. */
function hasSettings(root: string): boolean {
  if (readdirSync(root).some(name => /^app\.config\.\w+$/.test(name))) return true
  try { return 'expo' in JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) } catch { return false }
}

export function readProject(folder: string): ExpoProject {
  const given = resolve(folder)
  // What is around the app is where it really is.
  const root = lstatSync(given).isSymbolicLink() ? realpathSync(given) : given, manifest = readManifest(root)!
  const isBare = !manifest.dependencies?.expo, hasPackages = (one: string) => existsSync(join(one, 'node_modules', isBare ? 'react-native' : 'expo', 'package.json')), hasList = managers.some(([lock]) => existsSync(join(root, lock)))
  let whole = root
  // What is above a repository has nothing to do with it.
  for (let folder = root; !existsSync(join(folder, '.git')) && folder !== dirname(folder);) {
    folder = dirname(folder)
    // Some monorepos only have all packages at their top, without saying that there are workspaces.
    if (hasWorkspaces(folder) || (!hasList && !hasPackages(root) && hasPackages(folder) && readManifest(folder))) { whole = folder; break }
  }
  const isInstalled = [root, whole].some(hasPackages)
  // An app with its own list can be installed by itself.
  if (!isInstalled && hasList) whole = root
  let found = managers.find(([lock]) => existsSync(join(whole, lock)))
  // Yarn 2 and later are other programs, with other options. The `yarn` that is installed is often version 1.
  if (found?.[0] === 'yarn.lock' && /^__metadata:/m.test(readFileSync(join(whole, 'yarn.lock'), 'utf8'))) {
    // Each of them writes its list in another way, and the list says in which.
    const settings = join(whole, '.yarnrc.yml'), format = Number(/^__metadata:\s+version: (\d+)/m.exec(readFileSync(join(whole, 'yarn.lock'), 'utf8'))?.[1])
    const version = /^yarn@([\d.]+)/.exec(readManifest(whole)?.packageManager ?? '')?.[1] ?? (existsSync(settings) ? /^yarnPath:.*\byarn-(\d+\.\d+\.\d+)\.c?js/m.exec(readFileSync(settings, 'utf8'))?.[1] : undefined) ?? (format < 6 ? '2' : format < 8 ? '3' : '4')
    found = ['yarn.lock', 'npx', ['--yes', `@yarnpkg/cli-dist@${version}`, 'install', '--immutable', '--mode=skip-build']]
  }
  return {
    root, manifest, whole, isBare, isInstalled, isXcode: isBare || (!hasSettings(root) && existsSync(join(root, 'ios')) && findXcodeprojs(join(root, 'ios')).length > 0),
    ...found ? { installer: { lock: found[0], command: found[1], args: found[2] } } : {},
  }
}

/** Never a part of the app: packages, what tools made, and the native projects Expo generates. */
export const isSkipped = (path: string, project: Pick<ExpoProject, 'root' | 'whole'>) => {
  const name = basename(path)
  return ['node_modules', '.git', '.expo', '.next', '.turbo', '.DS_Store'].includes(name)
    || ((name === 'ios' || name === 'android') && dirname(path) === project.root)
    // What `expo export` and this tool write.
    || (['dist', 'web-build'].includes(name) && dirname(path) === project.root && existsSync(join(path, 'index.html')))
    || isDemo(path)
}

const code = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'])

/** The app's own code. Not tests or the settings of tools, which no screen uses. */
export function codeIn(project: ExpoProject): string[] {
  const found: string[] = []
  const look = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = join(folder, entry.name)
      if (isSkipped(path, project) || entry.name.startsWith('.')) continue
      if (entry.isDirectory()) { if (!/^(?:__tests__|__mocks__|e2e|scripts)$/.test(entry.name)) look(path) }
      else if (entry.isFile() && code.has(extname(entry.name)) && !/\.(?:test|spec|config|setup|d)\.\w+$/.test(entry.name)) found.push(path)
    }
  }
  look(project.root)
  return found.map(path => relative(project.root, path))
}

/**
 * JavaScript with its comments blanked out, and every line where it was. Texts stay, because the names of modules are texts.
 * A regular expression with a quote in it can hide the rest of its line, which is no more than a name missing from a list.
 */
export function withoutComments(text: string): string {
  return text.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[^])*`|\/\/[^\n]*|\/\*[^]*?\*\//g, one =>
    /^\/[/*]/.test(one) ? one.replace(/[^\n]/g, ' ') : one)
}

/** The package a module is in: `expo-router` for `expo-router/entry`. Nothing for a file of the app. */
export const packageOf = (module: string): string | undefined => /^(?:@[^/\s]+\/)?[\w.-]+/.exec(/^[./~#]|^@\//.test(module) ? '' : module)?.[0]

/** The modules that code asks for, with the line of each. Types are gone once it is compiled. */
export function importsIn(text: string): { module: string, line: number }[] {
  const clean = withoutComments(text)
  const pattern = /(?:^|[;}\s])(?:import|export)\s+(?!type\s)(?:[\w$*{},\s]*?\sfrom\s*|[{*][\w$*{},\s]*?from\s*)?(["'])([^"'\n]+)\1|\b(?:require|import)\s*\(\s*(["'`])([^"'`\n$]+)\3\s*\)/g
  return [...clean.matchAll(pattern)].map(match => ({ module: (match[2] ?? match[4])!, line: clean.slice(0, match.index + match[0].lastIndexOf((match[2] ?? match[4])!)).split('\n').length }))
}
