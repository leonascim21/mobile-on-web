import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** A pod at the version `pod install` chose for it. */
export interface Pod {
  name: string
  version: string
  /** The parts of it that are used, as in `Moya/RxSwift`. The pod itself is one of them unless only parts were asked for. */
  specs: string[]
  /** The other pods it names. */
  needs: string[]
  /** Where the Podfile says it is, if that isn't CocoaPods' own list: `{ path: '../Kit' }`. */
  source?: Record<string, string>
  /** What of a repository that was, as in `{ commit: '…' }`. */
  checkout?: Record<string, string>
  /** The list of podspecs it is from, unless it is CocoaPods' own. */
  list?: string
  checksum?: string
}

export interface Podfile {
  folder: string
  /** Not there until someone has run `pod install`. */
  pods?: Map<string, Pod>
  /** Whether the Pods folder has what the Podfile.lock says. */
  isInstalled: boolean
  /** The app target it is about. Another one can use the same pods in another way. */
  app?: string
}

/** A name without the part of the pod: `Moya` for `Moya/RxSwift`. */
const rootOf = (spec: string) => spec.split('/')[0]!

/** A value as YAML has it: with quotes where it needs them. */
const plain = (text: string): string => {
  const [, double, single] = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')$/.exec(text.trim()) ?? []
  return double !== undefined ? double.replace(/\\(.)/g, '$1') : single !== undefined ? single.replaceAll("''", "'") : text.trim()
}

/** What matters of where a pod is from. There can also be headers for a server, with a password in them. */
const known = new Set(['path', 'podspec', 'git', 'tag', 'branch', 'commit', 'submodules', 'http', 'type', 'flatten', 'sha1', 'sha256'])

/** Reads a Podfile.lock. CocoaPods writes it in a small part of YAML, always in the same way. */
export function readLock(text: string): Map<string, Pod> {
  if (/^<{7}/m.test(text)) throw new Error('Podfile.lock has the changes of two branches in it. Run “pod install” once, so that it is written again.')
  /** What each section says: its entries, each with what is under it. */
  const sections = new Map<string, { name: string, inside: string[] }[]>()
  let section: { name: string, inside: string[] }[] = []
  for (const line of text.split(/\r?\n/)) {
    const top = /^(\S.*?):/.exec(line)?.[1]
    if (top) sections.set(top, section = [])
    const [, space, word] = /^( +)(?:- )?(.*\S)\s*$/.exec(line) ?? []
    if (!space) continue
    if (space.length === 2) section.push({ name: word!, inside: [] })
    else section.at(-1)?.inside.push(word!)
  }
  const entries = (name: string) => sections.get(name) ?? []
  const pods = new Map<string, Pod>()
  for (const { name, inside } of entries('PODS')) {
    const [, spec, version] = /^(\S.*?)\s+\(([^()]+)\)$/.exec(plain(name.replace(/:$/, ''))) ?? []
    if (!spec) continue
    const root = rootOf(spec), pod = pods.get(root) ?? { name: root, version: version!, specs: [], needs: [] }
    pods.set(root, pod)
    pod.specs.push(spec)
    pod.needs = [...new Set([...pod.needs, ...inside.map(one => rootOf(plain(one).replace(/\s+\(.*$/, ''))).filter(one => one !== root)])]
  }
  // `Name: value`, where the name can have quotes and the value colons.
  const pair = (line: string) => { const [, key, value] = /^("(?:[^"\\]|\\.)*"|'[^']*'|:?[^:\s][^:]*?):(?:\s+(.*))?$/.exec(line) ?? []; return [plain(key ?? '').replace(/^:/, ''), plain(value ?? '')] as const }
  const values = (name: string) => entries(name).flatMap(one => { const pod = pods.get(rootOf(pair(one.name)[0])); return pod ? [{ pod, all: Object.fromEntries(one.inside.map(pair).filter(([key]) => known.has(key))) }] : [] })
  for (const { pod, all } of values('EXTERNAL SOURCES')) pod.source = all
  for (const { pod, all } of values('CHECKOUT OPTIONS')) pod.checkout = all
  for (const { name, inside } of entries('SPEC REPOS')) {
    const list = plain(name.replace(/:$/, ''))
    if (/^(?:trunk|master)$|^https:\/\/(?:github\.com\/cocoapods\/specs(?:\.git)?|cdn\.cocoapods\.org)\/?$/i.test(list)) continue
    for (const one of inside) { const pod = pods.get(plain(one)); if (pod) pod.list = list }
  }
  for (const { name } of entries('SPEC CHECKSUMS')) { const [key, value] = pair(name), pod = pods.get(key); if (pod) pod.checksum = value }
  return pods
}

/** The Podfile of a project: next to it, or in a folder around it, as far up as `root`. */
export function findPodfile(xcodeproj: string, root: string, app?: string): Podfile | undefined {
  for (let folder = dirname(xcodeproj); ; folder = dirname(folder)) {
    const lock = join(folder, 'Podfile.lock')
    if (existsSync(lock)) {
      const text = readFileSync(lock, 'utf8'), manifest = join(folder, 'Pods/Manifest.lock')
      return { folder, pods: readLock(text), isInstalled: existsSync(manifest) && readFileSync(manifest, 'utf8') === text, ...app === undefined ? {} : { app } }
    }
    if (existsSync(join(folder, 'Podfile'))) return { folder, isInstalled: false }
    if (folder === root || dirname(folder) === folder || !folder.startsWith(root)) return undefined
  }
}

/** The name of a pod as a module, as CocoaPods makes it. Its podspec can say another one. */
export const moduleOfPod = (name: string): string =>
  name.normalize('NFKD').replace(/[\u0300-\u036F]/g, '').replace(/^(?=\d)/, '_').replace(/\W/g, '_').replace(/_+/g, '_')
