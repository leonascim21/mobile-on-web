import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Config } from '../config.ts'
import { describePlaces, describeSecrets, type Place, type Secret, secrets } from '../inspect.ts'
import { type BareApp, readBare, toolsFor } from './bare.ts'
import { resolveFrom, standInsFor, versionIn } from './install.ts'
import { fine, ours, type StandIn } from './modules.ts'
import { type NativeModule, ownModules } from './native.ts'
import { codeIn, type ExpoProject, importsIn, packageOf, withoutComments } from './project.ts'

const { isNativeOnly } = createRequire(import.meta.url)(join(ours, 'native.cjs')) as { isNativeOnly: (folder: string, fine: string[]) => boolean }

export interface ExpoReport {
  kind: 'expo' | 'react-native'
  root: string
  /** The version of Expo, or of React Native if the app has no Expo, or the range it asks for while its packages aren't installed. */
  version: string
  isInstalled: boolean
  codeFiles: string[]
  codeBytes: number
  /** The packages that the app's own code uses. */
  packages: string[]
  standIns: StandIn[]
  missing: { module: string, places: Place[] }[]
  /** Parts of the app that run on a server (`+api.ts`), and so not in a demo. */
  serverFiles: string[]
  /** Native code of the app itself that its JavaScript can use. */
  nativeModules: NativeModule[]
  /** What of the Xcode project couldn't be read, or isn't in a demo. */
  problems: string[]
  secrets: Secret[]
}

/** The same in quotes of any kind, and after a colon. */
const inCode: [string, RegExp][] = [...secrets, ['possible secret', /\b\w*(?:api_?key|secret|password|access_?token)\w*['"]?\s*[:=]\s*(['"`])(?!.*\bprocess\.env)[^'"`\\\s]{12,}\1/i]]
const isSecretName = (name: string) => /KEY|SECRET|TOKEN|PASSWORD/.test(name)

/**
 * The keys in `extra` of an app's settings, where what the code asks for with `Constants.expoConfig.extra` often comes from a variable
 * that is nowhere else, or in another part of them that is in the demo.
 */
export function secretsIn(extra: unknown, file: string, text: string, where = '"extra"'): Secret[] {
  return Object.entries(extra ?? {}).flatMap(([name, value]) => {
    if (typeof value === 'object') return secretsIn(value, file, text, where)
    if (typeof value !== 'string' || !(secrets.some(([, pattern]) => pattern.test(value)) || (/api_?key|secret|password|token/i.test(name) && /^\S{12,}$/.test(value)))) return []
    return [{ file, line: text.split('\n').findIndex(line => line.includes(name)) + 1 || 1, what: `${name} in ${where}, which the app can read` }]
  })
}

/** What is in the app's `.env` files, in the order in which Expo reads them for a build, and the line of each. */
function variablesIn(root: string, files = ['.env', '.env.production', '.env.local', '.env.production.local'], names = /^EXPO_PUBLIC_/): Map<string, Place & { value: string }> {
  const found = new Map<string, Place & { value: string }>()
  for (const file of files) {
    if (!existsSync(join(root, file))) continue
    readFileSync(join(root, file), 'utf8').split('\n').forEach((text, index) => {
      const [, name, value] = /^\s*(?:export\s+)?(\w+)\s*=\s*["']?(.*?)["']?\s*$/.exec(text) ?? []
      if (name && value && names.test(name)) found.set(name, { value, file, line: index + 1 })
    })
  }
  return found
}

/** The first Expo SDK that demos work with. */
const oldest = 50

/** Why no demo can be made of an app, if it is made with something from before what works here. */
export function tooOld({ root, isBare, manifest: { dependencies } }: ExpoProject): string | undefined {
  if (isBare) {
    try { toolsFor(versionIn(root, 'react-native') ?? dependencies!['react-native']!) } catch (error) { return (error as Error).message }
    return
  }
  const sdk = Number(/^\D*(\d+)\./.exec(versionIn(root, 'expo') ?? dependencies?.expo ?? '')?.[1])
  if (sdk < oldest) return `This app is made with Expo SDK ${sdk}, and demos work with SDK ${oldest} and later. Update its Expo first: https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/`
}

export function inspectExpo(project: ExpoProject, app?: BareApp | string, { overrides }: Pick<Config, 'overrides'> = { overrides: new Map() }): ExpoReport {
  const bare = typeof app === 'object' ? app : project.isXcode ? readBare(project, app) : undefined
  const { root, manifest } = project, files = codeIn(project), variables = variablesIn(root)
  const by = project.isBare ? 'react-native' : 'expo', version = resolveFrom(root, `${by}/package.json`)
  const report: ExpoReport = {
    kind: by, root, version: version ? JSON.parse(readFileSync(version, 'utf8')).version : manifest.dependencies?.[by] ?? '', isInstalled: project.isInstalled,
    codeFiles: files, codeBytes: 0, packages: [], standIns: [], missing: [], serverFiles: files.filter(file => /\+(?:api|middleware)\.[jt]sx?$/.test(file)), nativeModules: (bare?.nativeModules ?? ownModules(project)).filter(({ isView, name }) => !overrides.has(`Native${isView ? 'Views' : 'Modules'}.${name}`)), problems: [tooOld(project) ?? [], bare?.problems ?? []].flat(), secrets: [],
  }
  const asked = new Map<string, Place[]>()
  for (const file of files) {
    if (report.serverFiles.includes(file)) continue
    const text = readFileSync(join(root, file), 'utf8')
    report.codeBytes += Buffer.byteLength(text)
    for (const { module, line } of importsIn(text)) asked.set(module, [...asked.get(module) ?? [], { file, line }])
    withoutComments(text).split('\n').forEach((code, index) => {
      const what = code.trim() && inCode.find(([, pattern]) => pattern.test(code))?.[0]
      if (what) report.secrets.push({ file, line: index + 1, what })
      for (const [, name] of code.matchAll(/\bprocess\.env\.(EXPO_PUBLIC_\w+)/g)) {
        const set = variables.get(name!) ?? (process.env[name!] ? { file, line: index + 1 } : undefined)
        if (set && isSecretName(name!) && !report.secrets.some(one => one.file === set.file && one.line === set.line)) report.secrets.push({ file: set.file, line: set.line, what: `${name}, which the code uses` })
      }
    })
  }
  if (bare?.infoFile) report.secrets.push(...secretsIn(bare.exp.ios?.infoPlist, bare.infoFile, readFileSync(join(root, bare.infoFile), 'utf8'), 'the Info.plist'))
  // It takes the whole file, used or not.
  if (manifest.dependencies?.['react-native-config']) {
    for (const [name, { file, line }] of variablesIn(root, [process.env.ENVFILE ?? bare?.envFile ?? '.env'], /./)) {
      if (isSecretName(name) && !report.secrets.some(one => one.file === file && one.line === line)) report.secrets.push({ file, line, what: `${name}, which react-native-config puts in the app` })
    }
  }
  const byName = new Map(standInsFor(root, manifest.dependencies).flatMap(one => one.names.map(name => [name, one] as const))), known = { ...manifest.dependencies, ...manifest.devDependencies }
  const packages = new Map<string, Place[]>()
  for (const [module, places] of asked) {
    const name = packageOf(module), one = byName.get(module)
    if (one && !report.standIns.includes(one)) report.standIns.push(one)
    // Anything else with such a name is from the app's own settings for short names.
    if (!name || !(name in known)) continue
    packages.set(name, [...packages.get(name) ?? [], ...places])
    const manifestFile = one ? undefined : resolveFrom(root, `${name}/package.json`)
    if (manifestFile && !overrides.has(name) && isNativeOnly(dirname(manifestFile), fine)) report.missing.push({ module: name, places })
  }
  report.packages = [...packages.keys()].sort()
  report.standIns.sort((a, b) => (a.names[0]! < b.names[0]! ? -1 : 1))
  report.missing.sort((a, b) => (a.module < b.module ? -1 : 1))
  return report
}

export function describeExpo(report: ExpoReport): string {
  const files = report.codeFiles.length, pretend = report.standIns.filter(one => !one.works), works = report.standIns.filter(one => one.works)
  const other = report.packages.filter(name => name !== 'react-native' && !report.standIns.some(one => one.names.some(module => packageOf(module) === name)) && !report.missing.some(one => one.module === name))
  const lines = [
    `${report.kind === 'expo' ? 'Expo' : 'React Native'} ${report.version} app, ${files} code file${files === 1 ? '' : 's'} (${Math.round(report.codeBytes / 1024)} KB)`, '',
    `As they are: ${other.join(', ') || 'none'}`,
  ]
  const names = (some: StandIn[]) => some.flatMap(one => {
    const own = one.names.filter(name => report.packages.includes(packageOf(name)!))
    return own.length ? own : one.names.slice(0, 1)
  })
  const forWeb = [...names(works), ...report.packages.filter(name => name === 'react-native')].sort()
  if (forWeb.length) lines.push(`In a version made for the browser: ${forWeb.join(', ')}`)
  if (pretend.length) lines.push(`Simulated, because a browser can’t do it: ${names(pretend).sort().join(', ')}`)
  if (report.missing.length) lines.push('', 'Native code with no browser version, so the app won’t build yet:', ...report.missing.flatMap(({ module, places }) => [`  ${module}`, ...describePlaces(places)]))
  const own = report.nativeModules.map(({ isView, name, file, line }) => [`  Native${isView ? 'Views' : 'Modules'}.${name}`, `    ${file}:${line}`])
  if (own.length) lines.push('', 'The app’s own native code, which isn’t in a demo. Its JavaScript finds these, but functions do nothing and views are empty. Give one that does something under "overrides" in mobile-on-web.json, by the name here:', ...own.flat())
  if (report.problems.length) lines.push('', 'Good to know:', ...report.problems.map(one => `  ${one.replaceAll('`', '')}`))
  if (report.serverFiles.length) lines.push('', 'Runs on a server, so it isn’t in the demo. Give saved answers for these, under "requests" in mobile-on-web.json:', ...report.serverFiles.map(file => `    ${file}`))
  if (report.secrets.length) lines.push('', ...describeSecrets(report.secrets))
  lines.push('', report.isInstalled ? 'This looks at the app’s own code only. A build also finds what its packages use.'
    : 'The app’s packages aren’t installed, so this can’t tell which of them have native code. A build finds out.')
  return lines.join('\n')
}
