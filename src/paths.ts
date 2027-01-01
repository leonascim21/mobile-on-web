import { realpathSync } from 'node:fs'
import { sep } from 'node:path'

/** Whether a file or folder is in another folder, or is that folder, with all links followed. One that leads nowhere isn't. */
export function isWithin(path: string, folder: string): boolean {
  try {
    const whole = realpathSync(folder), real = realpathSync(path)
    return real === whole || real.startsWith(whole + sep)
  } catch { return false }
}
