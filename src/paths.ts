import { realpathSync } from 'node:fs'
import { sep } from 'node:path'

/** Whether a file or folder is in another folder, or is that folder, with all links followed. One that leads nowhere isn't. */
export function isWithin(path: string, folder: string): boolean {
  try {
    const whole = realpathSync(folder), real = realpathSync(path)
    return real === whole || real.startsWith(whole + sep)
  } catch { return false }
}

/**
 * The file of the generated package that the compiler means by a path, by its place in `Sources`. Code can have it say any
 * path, with `#sourceLocation` or in a message of its own, so only the names of files that the build wrote count.
 */
export function builtFile(path: string, written: Set<string>): string | undefined {
  const folder = '/package/Sources/'
  for (let at = path.indexOf(folder); at >= 0; at = path.indexOf(folder, at + 1)) {
    const name = path.slice(at + folder.length)
    if (written.has(name)) return name
  }
  return undefined
}
