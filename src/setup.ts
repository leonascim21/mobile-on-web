import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { home } from './home.ts'
import { run } from './run.ts'
import { type Download, patch, runtime } from './runtime.ts'

const names: Record<string, string> = { noble: 'ubuntu24.04', jammy: 'ubuntu22.04', bookworm: 'debian12' }

/** The key in runtime.lock.json for this computer's compiler, or a reason there is none. */
export function platformKey(platform: string, arch: string, osRelease = ''): string {
  if (platform === 'darwin') return 'macos'
  if (platform !== 'linux') throw new Error('Building needs macOS or Linux. On Windows, use WSL.')
  // Mint, Pop!_OS and the like name the Ubuntu release they are made from.
  const codename = /^UBUNTU_CODENAME=(\w+)/m.exec(osRelease)?.[1] ?? /^VERSION_CODENAME=(\w+)/m.exec(osRelease)?.[1] ?? ''
  const name = names[codename]
  if (!name || !['x64', 'arm64'].includes(arch)) {
    throw new Error('There is no Swift compiler to download for this Linux. Ubuntu 22.04, Ubuntu 24.04 and Debian 12 work.')
  }
  return `${name}-${arch}`
}

function toolchainDownload(): Download {
  const osRelease = existsSync('/etc/os-release') ? readFileSync('/etc/os-release', 'utf8') : ''
  const key = platformKey(process.platform, process.arch, osRelease)
  const found = runtime.toolchains[key]
  if (!found) throw new Error(`runtime.lock.json has no Swift compiler for ${key}`)
  return found
}

/** Downloads a file with curl, which knows about proxies and shows progress, and checks it. */
export async function download({ url, sha256 }: Download, folder: string): Promise<string> {
  await mkdir(folder, { recursive: true })
  const file = join(folder, basename(new URL(url).pathname))
  await run('curl', ['--fail', '--location', '--retry', '3', '--progress-bar', '--output', file, url], { show: true })
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  const found = hash.digest('hex')
  if (found !== sha256) {
    await rm(file)
    throw new Error(`${basename(file)} is not the file it should be, so it was deleted.\n  expected ${sha256}\n  got      ${found}`)
  }
  return file
}

interface Step { what: string, size: string, done: () => boolean, install: (temporary: string) => Promise<void> }

function steps(): Step[] {
  const { toolchain, sdk, sdks, frameworks } = home()
  /** Moved into place only when complete, so an interrupted setup never looks finished. */
  const finish = async (from: string, to: string) => {
    await mkdir(dirname(to), { recursive: true })
    await rm(to, { recursive: true, force: true })
    await rename(from, to)
  }
  return [
    {
      what: `Swift ${runtime.swift} compiler`, size: '1.1 GB download, 4 GB on disk', done: () => existsSync(toolchain),
      async install(temporary) {
        const file = await download(toolchainDownload(), temporary)
        const out = join(temporary, 'toolchain')
        if (file.endsWith('.pkg')) {
          // Swift publishes no separate signature for this one, but the package carries Apple's.
          await run('pkgutil', ['--check-signature', file])
          await run('pkgutil', ['--expand-full', file, out])
          await finish(join(out, `swift-${runtime.swift}-RELEASE-osx-package.pkg/Payload`), toolchain)
        } else {
          await mkdir(out)
          await run('tar', ['-xzf', file, '-C', out, '--strip-components=1'])
          await finish(out, toolchain)
        }
      },
    },
    {
      what: 'Swift’s WebAssembly SDK', size: '90 MB download', done: () => existsSync(sdk),
      async install(temporary) {
        const out = join(temporary, 'sdk')
        await mkdir(out)
        await run('tar', ['-xzf', await download(runtime.wasmSdk, temporary), '-C', out])
        await mkdir(sdks, { recursive: true })
        await finish(join(out, basename(sdk)), sdk)
      },
    },
    {
      what: 'swiftui-web, the browser versions of Apple’s frameworks', size: '35 MB download', done: () => existsSync(frameworks),
      async install(temporary) {
        const out = join(temporary, 'swiftui-web')
        const { repository, commit } = runtime.swiftuiWeb
        const git = (...args: string[]) => run('git', ['-C', out, ...args])
        await mkdir(out)
        await git('init', '--quiet')
        // Git checks the content against the commit's hash.
        await git('fetch', '--quiet', '--depth', '1', repository, commit)
        await git('checkout', '--quiet', 'FETCH_HEAD')
        if ((await git('rev-parse', 'HEAD')).trim() !== commit) throw new Error('swiftui-web came with another commit than the pinned one')
        await git('apply', '--whitespace=nowarn', fileURLToPath(patch))
        await finish(out, frameworks)
      },
    },
  ]
}

export const isSetUp = () => steps().every(step => step.done())

/** Checks for what a build needs that setup doesn't install. */
async function checkTools() {
  for (const tool of ['curl', 'tar', 'git', 'python3']) {
    await run(tool, ['--version']).catch(() => { throw new Error(`${tool} is needed and isn’t installed`) })
  }
}

/** Removes the browser frameworks that earlier versions of this tool installed. Returns how many there were. */
export async function removeOldFrameworks(): Promise<number> {
  const { frameworks } = home(), all = dirname(frameworks)
  if (!existsSync(all)) return 0
  const old = readdirSync(all).filter(name => {
    // Named and checked out the way setup does it: anything else in there is somebody else's.
    const head = join(all, name, '.git/HEAD'), commit = /^([0-9a-f]{12})-[0-9a-f]{8}$/.exec(name)?.[1]
    return commit && name !== basename(frameworks) && existsSync(head) && readFileSync(head, 'utf8').startsWith(commit)
  })
  for (const name of old) await rm(join(all, name), { recursive: true })
  return old.length
}

export async function setup({ yes = false } = {}) {
  const { root, swift } = home()
  const missing = steps().filter(step => !step.done())
  if (missing.length) {
    await checkTools()
    toolchainDownload()
    console.log(`This installs into ${root}:`)
    for (const step of missing) console.log(`  ${step.what} (${step.size})`)
    if (!yes) {
      if (!process.stdin.isTTY) throw new Error('Run it again with --yes to go ahead')
      const terminal = createInterface({ input: process.stdin, output: process.stdout })
      const answer = await terminal.question('Go ahead? [y/N] ').finally(() => terminal.close())
      if (!/^y(es)?$/i.test(answer.trim())) return console.log('Nothing was installed.')
    }
    for (const step of missing) {
      console.log(`\n${step.what}`)
      const temporary = join(root, 'tmp')
      await rm(temporary, { recursive: true, force: true })
      await mkdir(temporary, { recursive: true })
      await step.install(temporary).finally(() => rm(temporary, { recursive: true, force: true }))
    }
  }
  const version = await run(swift, ['--version']).catch(error => {
    throw new Error(`The compiler is installed but doesn’t start. It may need system libraries: see https://www.swift.org/install/linux\n${error.message}`)
  })
  if (!version.includes(`Swift version ${runtime.swift} `)) throw new Error(`Expected Swift ${runtime.swift}, found: ${version.trim()}`)
  const removed = await removeOldFrameworks()
  if (removed) console.log(`Removed ${removed} older version${removed > 1 ? 's' : ''} of swiftui-web.`)
  console.log(`${missing.length ? '\n' : ''}Ready. To see what an app needs: mobile-on-web inspect <folder>`)
}
