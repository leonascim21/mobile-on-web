import { rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { type Check, findChrome, tryOut } from './chrome.ts'
import type { Config } from './config.ts'
import { checkOut, swapIn } from './demo.ts'
import { serve } from './preview.ts'

/** Opens a finished demo once in Chrome. `unchecked` says why that didn't work, and both are empty where there is no Chrome. */
export async function openOnce(site: string, next: string, config: Config): Promise<{ check?: Check, unchecked?: string }> {
  const chrome = findChrome()
  if (!chrome) return {}
  const { url, server } = await serve(site)
  try {
    // Without its live servers: the same result each time, and nothing is ordered or deleted there.
    const check = await tryOut(chrome, `${url}app.html${config.live.length ? '?live=0' : ''}`, join(next, 'preview.png'))
    // The port is another one each time.
    check.errors = check.errors.map(text => text.replaceAll(url, ''))
    check.warnings = check.warnings.map(text => text.replaceAll(url, 'https://your-site/'))
    return { check }
  } catch (error) {
    // The demo itself is done, so a Chrome that doesn't work shouldn't cost it.
    return { unchecked: (error as Error).message }
  } finally {
    server.close()
  }
}

export const inShort = (unchecked: string | undefined) => unchecked?.split('\n')[0]!.replace(/:$/, '')

/** Puts a finished demo where it belongs, and says how it went. */
export function putInPlace({ out, root, next, started, check, unchecked }: { out: string, root: string, next: string, started: number, check?: Check, unchecked?: string }) {
  checkOut(out, root) // Again, because a build is long enough to put something there.
  swapIn(next, out)
  rmSync(next, { recursive: true })

  const minutes = (Date.now() - started) / 60_000
  console.log(`Done in ${minutes < 1 ? `${Math.round(minutes * 60)} seconds` : `${minutes.toFixed(1)} minutes`}: ${relative(process.cwd(), out) || out}`)
  if (unchecked) console.log(`The demo couldn’t be opened in Chrome to check it, so try it yourself first. ${unchecked}`)
  else if (!check) console.log('Chrome wasn’t found, so the demo hasn’t been opened yet. Try it yourself first.')
  else if (check.state !== 'ready') console.log(`The demo was opened in Chrome and ${check.state === 'failed' ? 'crashed' : 'didn’t finish loading, or stopped responding'}:\n${check.errors.map(line => `  ${line}`).join('\n')}`)
  else console.log(`The demo opens in Chrome${check.errors.length ? `, with ${check.errors.length} error message${check.errors.length > 1 ? 's' : ''} (see REPORT.md)` : ''}.`)
}
