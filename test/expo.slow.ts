// Real builds of Expo and React Native apps. They need Chrome (or CHROME_PATH) and the npm registry: npm run test:build
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { build } from '../src/build.ts'
import { findChrome } from '../src/chrome.ts'
import { serve } from '../src/preview.ts'

let folder: string, app: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  app = join(folder, 'Parks')
  cpSync(new URL('../fixtures/Parks', import.meta.url).pathname, app, { recursive: true })
  writeFileSync(join(app, '.env'), 'EXPO_PUBLIC_CITY=Olinda\nEXPO_PUBLIC_MAPS_KEY=abc123def456ghi\n')
  process.env.MOBILE_ON_WEB_TEST_BUILDS = join(folder, 'builds')
})
afterAll(() => rmSync(folder, { recursive: true }), 60_000)

const hashes = (path: string) => execFileSync('sh', ['-c', 'find . -type f -exec sha256sum {} + | sort'], { cwd: path, encoding: 'utf8' })

test('the same Expo project gives the same demo, sees an iPhone, and stays as it was', async () => {
  const before = hashes(app)
  const { out, check } = await build(app)
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const demo = hashes(join(out, 'site'))
  const { url, server } = await serve(join(out, 'site'), 0)
  const line = 'City Parks 2.3.4 in Olinda, ios, made for iOS, hello from Metro, Saved park'
  expect(await printed(`${url}app.html`, line)).toEqual(expect.arrayContaining([line, 'typed park']))
  server.close()
  // An app that reads its own app.json has nothing of this computer in it.
  expect(() => execFileSync('grep', ['-rlF', folder, join(out, 'site')])).toThrow()
  const report = readFileSync(join(out, 'REPORT.md'), 'utf8')
  expect(report).toContain('- `.env:2` (EXPO_PUBLIC_MAPS_KEY, which the code uses)')
  expect(readFileSync(join(out, 'site/NOTICES.txt'), 'utf8')).toContain('- react-native-web 0.21.0 (MIT)')
  await build(app)
  expect(hashes(join(out, 'site'))).toBe(demo)
  expect(hashes(app)).toBe(before)
}, 600_000)

test('says where an Expo app uses something that isn’t there, and leaves the last demo alone', async () => {
  writeFileSync(join(app, 'src/greeting.ts'), "export { greeting } from './not-there'\n")
  const before = hashes(join(folder, 'Parks-web'))
  await expect(build(app, { fast: true })).rejects.toThrow(/\.\/not-there[^]*src\/greeting\.ts/)
  expect(hashes(join(folder, 'Parks-web'))).toBe(before)
}, 600_000)

test('builds a React Native app without Expo', async () => {
  const bare = join(folder, 'Trails')
  cpSync(new URL('../fixtures/Trails', import.meta.url).pathname, bare, { recursive: true })
  const before = hashes(bare), { out, check } = await build(bare)
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const line = 'ios, React Native 0.89, hello from Metro, steps: null', { url, server } = await serve(join(out, 'site'), 0)
  expect(await printed(`${url}app.html`, line)).toContain(line)
  server.close()
  const demo = hashes(join(out, 'site')), report = readFileSync(join(out, 'REPORT.md'), 'utf8')
  expect(report).toContain('# City Trails on the web')
  expect(report).toContain('`NativeModules.StepCounter` is the app’s own native code (`ios/Trails/StepCounter.m:8`), which isn’t in the demo.')
  await build(bare)
  expect(hashes(join(out, 'site'))).toBe(demo)
  expect(hashes(bare)).toBe(before)
}, 600_000)

/** Opens a page until a line is in its console, and gives what the app printed there. */
async function printed(url: string, last: string): Promise<string[]> {
  const chrome = spawn(findChrome()!, ['--headless=new', '--enable-logging=stderr', `--user-data-dir=${mkdtempSync(join(folder, 'chrome-'))}`,
    '--window-size=402,874', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), url], { stdio: ['ignore', 'ignore', 'pipe'] })
  let lines: string[] = [], said = ''
  await new Promise<void>(resolve => {
    setTimeout(resolve, 30_000).unref()
    chrome.stderr.setEncoding('utf8').on('data', (text: string) => {
      lines = [...(said += text).matchAll(/CONSOLE[^\]]*\] "([^]*?)", source:/g)].map(([, line]) => line!)
      if (lines.includes(last)) resolve()
    })
  })
  chrome.kill()
  await new Promise(resolve => chrome.once('close', resolve))
  return lines
}
