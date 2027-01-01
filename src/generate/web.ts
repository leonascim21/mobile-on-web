import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { home } from '../home.ts'
import { isWithin } from '../paths.ts'
import { CommandError, run } from '../run.ts'
import { identityOf, type Pin, publicUrl, readPins } from '../xcode/pins.ts'
import type { Pod } from '../xcode/podfile.ts'

/** Git without the settings of the person who runs it that change what a checkout has in it, and without questions nobody sees. */
const git = (args: string[]) => run('git', ['-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', ...args], { env: { GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' } })

/** For git and an address: one with https can send on to one without, and then nothing vouches for what comes from there. */
const safely = (url: string) => (/^https:/i.test(url) ? ['-c', 'protocol.http.allow=never'] : [])

/** What a program said about an address, without what only the owner of the project may know. It can be about one made from ours. */
export const said = (text: string, urls: string[]) => urls.reduce((text, url) => text.replaceAll(url, publicUrl(url)), text).replace(/([a-z][\w+.-]*:\/\/)[^\s/'"@]+@/gi, '$1')

/**
 * Takes out links that leave a package or lead nowhere. What is behind one is a file of this computer, which no package can
 * count on, and which must not get into a demo that is published. Also what is no file at all, such as a pipe, which a build
 * would read for ever.
 */
function withoutLinksOut(folder: string) {
  // It doesn't go into what is behind a link: that can be all of this computer, or this folder again.
  const look = (path: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const place = join(path, entry.name)
      if (entry.isDirectory()) look(place)
      else if (!entry.isFile() && !(entry.isSymbolicLink() && isWithin(place, folder))) rmSync(place)
    }
  }
  look(folder)
}

/**
 * Downloads a package at its commit, once for all apps. Returns its folder. A pod has the repositories inside its own only if
 * it asks for them, and then it is the same as the package.
 */
export async function fetchPackage({ identity, url, revision, version }: Pin, { called = identity, submodules = true } = {}): Promise<string> {
  const { packages } = home(), whole = join(packages, `${identity}-${revision.slice(0, 12)}`)
  let folder = whole
  if (existsSync(folder)) return folder
  if (!submodules && existsSync(`${whole}-alone`)) return `${whole}-alone`
  mkdirSync(packages, { recursive: true })
  console.log(`Downloading ${called}${version ? ` ${version}` : ''}`)
  // Under another name until all of it is there, so that a build that is stopped leaves nothing that looks finished.
  const part = mkdtempSync(join(packages, '.new-'))
  try {
    await git(['init', '--quiet', part])
    const fetch = (...what: string[]) => git([...safely(url), '-C', part, 'fetch', '--quiet', '--no-tags', ...what])
    // Some servers only give out a commit together with a branch that has it.
    await fetch('--depth', '1', '--', url, revision).catch(() => fetch('--', url, '+refs/*:refs/found/*'))
    await git(['-C', part, 'checkout', '--quiet', revision])
    if (existsSync(join(part, '.gitmodules')) && !submodules) folder = `${whole}-alone`
    else if (existsSync(join(part, '.gitmodules'))) {
      await git(['-C', part, 'remote', 'add', 'origin', url])
      await git(['-C', part, 'submodule', '--quiet', 'update', '--init', '--recursive', '--depth', '1'])
    }
    rmSync(join(part, '.git'), { recursive: true })
    withoutLinksOut(part)
    keep(part, folder)
    return folder
  } catch (error) {
    if (!(error instanceof CommandError)) throw error
    throw new Error(said(`${called} couldn’t be downloaded from ${url}:\n${error.output.trim() || error.message}`, [url]))
  } finally {
    rmSync(part, { recursive: true, force: true })
  }
}

/** Gives what was downloaded its name. */
function keep(part: string, place: string) {
  try { renameSync(part, place) } catch (error) {
    // Another build can have been faster.
    if (!existsSync(place)) throw error
  }
}

/** Old podspecs have addresses that these sites no longer answer, or only by sending on to this one. */
export const httpsOf = (url: string) => url.replace(/^(?:git|http):\/\/(?:www\.)?(?=(?:github\.com|gitlab\.com|bitbucket\.org)\/)/, 'https://')

const short = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12)

/** The commit that a tag or branch of a pod had when it was first downloaded here. A tag can be moved, and a later build has the same again. */
export async function commitOf(name: string, url: string, { tag, branch }: { tag?: string, branch?: string }): Promise<string> {
  const what = tag ? `refs/tags/${tag}` : branch ? `refs/heads/${branch}` : 'HEAD', kept = join(home().packages, 'tags', `${identityOf(url)}-${short(`${url} ${what}`)}`)
  if (existsSync(kept)) return readFileSync(kept, 'utf8').trim()
  const answer = await git([...safely(url), 'ls-remote', '--', url, what, `${what}^{}`]).catch(error => {
    if (!(error instanceof CommandError)) throw error
    throw new Error(said(`${name} couldn’t be downloaded from ${url}:\n${error.output.trim() || error.message}`, [url]))
  })
  // A tag with a text of its own has the commit in a second line.
  const found = answer.split('\n').map(line => line.split('\t')).filter(([commit, one]) => /^[0-9a-f]{40,64}$/.test(commit!) && (one === what || one === `${what}^{}`)).at(-1)?.[0]
  if (!found) throw new Error(`${name} can’t be downloaded: ${publicUrl(url)} no longer has ${tag ? `the tag ${tag}` : `the branch ${branch}`}.`)
  mkdirSync(dirname(kept), { recursive: true })
  writeFileSync(kept, `${found}\n`)
  return found
}

/** Where a podspec from CocoaPods' public list is kept. */
export const podspecPlace = ({ name, version }: Pick<Pod, 'name' | 'version'>) => join(home().packages, 'podspecs', `${name}-${version}.podspec.json`.replaceAll('/', '_'))

/** Takes a file from a server, which has to use https all the way. */
const curl = (url: string, to: string) => run('curl', ['--fail', '--location', '--proto', '=https', '--proto-redir', '=https', '--retry', '3', '--silent', '--show-error', '--output', to, '--', url])

/** Downloads a podspec from CocoaPods' public list. */
export async function fetchPodspec({ name, version, checksum }: Pod): Promise<string> {
  const place = podspecPlace({ name, version }), hash = createHash('md5').update(name).digest('hex'), part = `${place}.${process.pid}`
  mkdirSync(dirname(place), { recursive: true })
  const [first, second, third] = hash, [folder, number] = [name, version].map(encodeURIComponent)
  await curl(`https://cdn.cocoapods.org/Specs/${first}/${second}/${third}/${folder}/${number}/${folder}.podspec.json`, part).catch(error => {
    rmSync(part, { force: true })
    if (!(error instanceof CommandError)) throw error
    throw new Error(/\b404\b/.test(error.output) ? `CocoaPods’ public list has no ${name} ${version}, which Podfile.lock asks for.` : `The podspec of ${name} couldn’t be downloaded from cdn.cocoapods.org:\n${error.output.trim() || error.message}`)
  })
  // The checksum is that of the file as it was at `pod install`. The list has a few that were changed since, mostly to say
  // which systems they are for, and `pod install` would take the new one too.
  if (checksum && createHash('sha1').update(readFileSync(part)).digest('hex') !== checksum) console.log(`The podspec of ${name} ${version} has changed since the project’s last “pod install”.`)
  keep(part, place)
  return place
}

/** Downloads a pod that is an archive, once for all apps. Returns its folder. */
export async function fetchArchive(name: string, version: string, { url, type, flatten, sha256, sha1 }: { url: string, type?: string, flatten?: boolean, sha256?: string, sha1?: string }): Promise<string> {
  const { packages } = home(), folder = join(packages, `${identityOf(name)}-${short(url)}`)
  if (existsSync(folder)) return folder
  const path = URL.canParse(url) ? new URL(url).pathname : '', kind = type ?? Object.entries({ zip: /\.zip$/, tgz: /\.(?:tgz|tar\.gz)$/, tar: /\.tar$/, tbz: /\.(?:tbz|tar\.bz2)$/, txz: /\.(?:txz|tar\.xz)$/ }).find(([, end]) => end.test(path))?.[0]
  if (!kind || !['zip', 'tgz', 'tar', 'tbz', 'txz'].includes(kind)) throw new Error(`The pod ${name} comes as a file that can’t be unpacked here (${publicUrl(url)}). Run “pod install” once and keep the Pods folder.`)
  mkdirSync(packages, { recursive: true })
  console.log(`Downloading ${name} ${version}`)
  const part = mkdtempSync(join(packages, '.new-'))
  try {
    const file = join(part, `file.${kind}`), out = join(part, 'out')
    await curl(url, file)
    const wrong = Object.entries({ sha256, sha1 }).find(([how, sum]) => sum && createHash(how).update(readFileSync(file)).digest('hex') !== String(sum).toLowerCase())
    if (wrong) throw new Error(`The file of ${name} ${version} isn’t the one its podspec is about: its ${wrong[0]} is another.`)
    const inside = await unpack(file, out, flatten ?? kind !== 'zip')
    keep(inside, folder)
    return folder
  } catch (error) {
    if (!(error instanceof CommandError)) throw error
    throw new Error(said(`${name} couldn’t be downloaded from ${url}:\n${error.output.trim() || error.message}`, [url]))
  } finally {
    rmSync(part, { recursive: true, force: true })
  }
}

/** Unpacks an archive. Nothing of it ends up outside the folder, and no link leads out. Without the only folder at its top, if it is `flat`. */
export async function unpack(file: string, out: string, flat: boolean): Promise<string> {
  mkdirSync(out)
  // Both leave out what is above a path's own folder, and Python makes files of links.
  if (file.endsWith('.zip')) await run('python3', ['-I', '-m', 'zipfile', '-e', file, out])
  else await run('tar', ['-xf', file, '-C', out])
  const names = readdirSync(out, { withFileTypes: true }), isFlat = flat && names.length === 1 && names[0]!.isDirectory()
  // Away from its own name, which a link in it could use to come back to, or to reach a folder of that name where this is kept.
  const folder = isFlat ? `${out}-inside` : out
  if (isFlat) renameSync(join(out, names[0]!.name), folder)
  withoutLinksOut(folder)
  return folder
}

/** A package the project names, with the versions it takes, as in a Package.swift: `from: "1.0.0"`. */
export interface Wanted { url: string, requirement: string }

/**
 * The versions for a project that has no Package.resolved, chosen by SwiftPM as Xcode would. They are kept in the app's work
 * folder, so that the next build has the same ones. `own` is what the project asks for, `inside` what each package in it does.
 */
export async function choosePins(own: Wanted[], inside: Wanted[][], folder: string, swift: string): Promise<Pin[]> {
  const kept = join(folder, 'Package.resolved')
  const write = (place: string, name: string, dependencies: string[], more = '') => {
    mkdirSync(place, { recursive: true })
    writeFileSync(join(place, 'Package.swift'), `// swift-tools-version: 5.9
import PackageDescription

let package = Package(name: ${JSON.stringify(name)}, ${more && `products: [.library(name: ${JSON.stringify(name)}, targets: [${JSON.stringify(name)}])], `}dependencies: [
${dependencies.map(one => `    ${one},`).join('\n')}
]${more})
`)
  }
  // SwiftPM takes each package only once in a list.
  const named = (wanted: Wanted[]) => [...new Map(wanted.toReversed().map(one => [identityOf(one.url), one])).values()].toReversed().map(({ url, requirement }) => `.package(url: ${JSON.stringify(url)}, ${requirement})`)
  rmSync(join(folder, 'inside'), { recursive: true, force: true })
  // The project's packages keep lists of their own, because a version has to suit all of them.
  const some = inside.filter(wanted => wanted.length)
  some.forEach((wanted, index) => {
    const place = join(folder, `inside/list-${index + 1}`)
    // SwiftPM only minds what a target uses. It chooses the versions before it looks whether there is a product of that name.
    const uses = [...new Set(wanted.map(one => identityOf(one.url)))].map(name => `.product(name: "Any", package: ${JSON.stringify(name)})`)
    write(place, `List${index + 1}`, named(wanted), `, targets: [.target(name: "List${index + 1}", dependencies: [${uses.join(', ')}], path: ".", sources: ["empty.swift"])]`)
    writeFileSync(join(place, 'empty.swift'), '')
  })
  write(folder, 'Versions', [...named(own), ...some.map((_, index) => `.package(path: "inside/list-${index + 1}")`)])
  await run(swift, ['package', ...home().packageOptions, '--package-path', folder, 'resolve']).catch(error => {
    if (!(error instanceof CommandError)) throw error
    throw new Error(said(`No versions of the project’s packages go together, or one can’t be downloaded:\n${error.output.trim() || error.message}`, [own, ...inside].flat().map(one => one.url)))
  })
  return existsSync(kept) ? readPins(readFileSync(kept, 'utf8')) : []
}
