import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { home } from '../home.ts'
import { CommandError, run } from '../run.ts'
import { identityOf, type Pin, publicUrl, readPins } from '../xcode/pins.ts'

/** Git without the settings of the person who runs it that change what a checkout has in it, and without questions nobody sees. */
const git = (args: string[]) => run('git', ['-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', ...args], { env: { GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' } })

/** What a program said about an address, without what only the owner of the project may know. */
const said = (text: string, urls: string[]) => urls.reduce((text, url) => text.replaceAll(url, publicUrl(url)), text)

/**
 * Takes out links that leave a package or lead nowhere. What is behind one is a file of this computer, which no package can
 * count on, and which must not get into a demo that is published.
 */
function withoutLinksOut(folder: string) {
  const whole = realpathSync(folder) + sep
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isSymbolicLink()) continue
    const link = join(entry.parentPath, entry.name)
    try { if (realpathSync(link).startsWith(whole)) continue } catch { /* It leads nowhere, or back to itself. */ }
    rmSync(link)
  }
}

/** Downloads a package at its commit, once for all apps. Returns its folder. */
export async function fetchPackage({ identity, url, revision, version }: Pin): Promise<string> {
  const { packages } = home(), folder = join(packages, `${identity}-${revision.slice(0, 12)}`)
  if (existsSync(folder)) return folder
  mkdirSync(packages, { recursive: true })
  console.log(`Downloading ${identity}${version ? ` ${version}` : ''}`)
  // Under another name until all of it is there, so that a build that is stopped leaves nothing that looks finished.
  const part = mkdtempSync(join(packages, '.new-'))
  try {
    await git(['init', '--quiet', part])
    const fetch = (...what: string[]) => git(['-C', part, 'fetch', '--quiet', '--no-tags', ...what])
    // Some servers only give out a commit together with a branch that has it.
    await fetch('--depth', '1', '--', url, revision).catch(() => fetch('--', url, '+refs/*:refs/found/*'))
    await git(['-C', part, 'checkout', '--quiet', revision])
    if (existsSync(join(part, '.gitmodules'))) {
      await git(['-C', part, 'remote', 'add', 'origin', url])
      await git(['-C', part, 'submodule', '--quiet', 'update', '--init', '--recursive', '--depth', '1'])
    }
    rmSync(join(part, '.git'), { recursive: true })
    withoutLinksOut(part)
    try { renameSync(part, folder) } catch (error) {
      // Another build can have been faster.
      if (!existsSync(folder)) throw error
    }
    return folder
  } catch (error) {
    if (!(error instanceof CommandError)) throw error
    throw new Error(said(`${identity} couldn’t be downloaded from ${url}:\n${error.output.trim() || error.message}`, [url]))
  } finally {
    rmSync(part, { recursive: true, force: true })
  }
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
