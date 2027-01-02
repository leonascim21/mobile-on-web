import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'

/** All a build puts in a demo's folder. */
const files = ['.mobile-on-web', 'REPORT.md', 'embed.html', 'preview.png', 'site', 'site/NOTICES.txt', 'site/app', 'site/app.html', 'site/index.html']
/** Where a new demo waits until all of it is there. One that is left over is from a build that was stopped. */
const waiting = '.mobile-on-web-new'

export const isDemo = (folder: string) => existsSync(join(folder, 'site/app.html'))
  && existsSync(join(folder, 'REPORT.md')) && /^# .* on the web\n/.test(readFileSync(join(folder, 'REPORT.md'), 'utf8'))

/** The page to show for a folder: the demo itself, or the project it was made from. */
export function pageOf(folder: string): string {
  const root = resolve(folder)
  const demo = [root, join(root, '..', `${basename(root)}-web`)].find(isDemo)
  if (!demo) throw new Error('There is no demo here yet. Run: mobile-on-web build')
  return join(demo, 'site')
}

/** A folder's place on disk, also when it isn't there yet. */
const real = (path: string): string => (existsSync(path) || dirname(path) === path ? realpathSync(path) : join(real(dirname(path)), basename(path)))

/** A build replaces its whole folder, so that may only be a new or empty one, or one with a demo and nothing else. */
export function checkOut(out: string, project: string) {
  const no = (why: string) => new Error(`${out} ${why}. Choose another folder with --out.`)
  if (`${real(project)}${sep}`.startsWith(real(out).replace(/[\\/]?$/, sep))) throw no('has the project in it')
  if (!lstatSync(out, { throwIfNoEntry: false })) return
  if (!existsSync(out) || !statSync(out).isDirectory()) throw no('is not a folder')
  const all = readdirSync(out), names = all.filter(name => name !== '.DS_Store' && name !== waiting)
  if (!names.length) return
  // A build that was stopped while it swapped can leave a part of a demo.
  if (!isDemo(out) && !all.includes(waiting)) throw no('already exists and isn’t a demo')
  const site = existsSync(join(out, 'site')) ? readdirSync(join(out, 'site')) : []
  const list = join(out, '.mobile-on-web'), listed = existsSync(list) ? readFileSync(list, 'utf8').split('\n') : undefined
  const other = [...names, ...site.filter(name => name !== '.DS_Store').map(name => `site/${name}`)].find(name => !files.includes(name))
    // Demos from before there was a list only have the names above to go by.
    ?? (listed && filesIn(out).find(name => !listed.includes(name)))
  if (other) throw no(`also has ${other}, which a build would delete`)
}

/** Every file in a demo. A link is one too, wherever it goes. */
const filesIn = (folder: string): string[] => readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter(entry => !entry.isDirectory() && entry.name !== '.DS_Store')
  // Some disks give an accented letter back in another form than it was written in.
  .map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/').normalize())
  .filter(name => !name.startsWith(`${waiting}/`)).sort()

/**
 * Puts a new demo in place of the one in `out`, which `checkOut` has looked at. All of it is copied before anything is replaced,
 * so a failure leaves the old one alone. The folder itself stays, because one that is a disk of its own can't be moved.
 */
export function swapIn(made: string, out: string) {
  writeFileSync(join(made, '.mobile-on-web'), [...filesIn(made), '.mobile-on-web'].join('\n'))
  const isNew = !existsSync(out), place = join(out, waiting), next = join(place, 'new'), old = join(place, 'old')
  rmSync(place, { recursive: true, force: true })
  // The list goes first and comes back last, so that a build can replace what a stopped one left between two demos.
  const names = files.filter(name => !name.includes('/'))
  const undo: (() => void)[] = []
  const move = (from: string, to: string) => {
    if (!existsSync(from)) return
    try { renameSync(from, to) } catch (error) {
      // Docker can't move a folder that is part of an image.
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
      cpSync(from, to, { recursive: true, verbatimSymlinks: true })
      rmSync(from, { recursive: true })
    }
    undo.unshift(() => renameSync(to, from))
  }
  try {
    mkdirSync(old, { recursive: true })
    cpSync(made, next, { recursive: true })
    for (const name of names) move(join(out, name), join(old, name))
    for (const name of names.toReversed()) move(join(next, name), join(out, name))
  } catch (error) {
    for (const back of undo) back()
    rmSync(place, { recursive: true, force: true })
    if (isNew && existsSync(out) && !readdirSync(out).length) rmdirSync(out)
    throw new Error(`The demo couldn’t be put in ${out}, so nothing there was changed:\n${(error as Error).message}`)
  }
  rmSync(place, { recursive: true })
}
