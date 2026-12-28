// Real builds. They need `mobile-on-web setup` and Chrome (or CHROME_PATH), and take minutes: npm run test:build
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { build } from '../src/build.ts'

let folder: string, app: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  app = join(folder, 'Todo')
  cpSync(new URL('../fixtures/TodoSwiftUI', import.meta.url).pathname, app, { recursive: true })
  // Apart from the builds of a real user, and from nothing each time.
  process.env.MOBILE_ON_WEB_TEST_BUILDS = join(folder, 'builds')
})
afterAll(() => rmSync(folder, { recursive: true }))

const hashes = (path: string) => execFileSync('sh', ['-c', 'find . -type f -exec sha256sum {} + | sort'], { cwd: path, encoding: 'utf8' })

test('the same project gives the same demo, and stays as it was', async () => {
  const before = hashes(app)
  const first = await build(app)
  expect(first.check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const demo = hashes(join(first.out, 'site'))
  rmSync(join(folder, 'builds'), { recursive: true })
  await build(app)
  expect(hashes(join(first.out, 'site'))).toBe(demo)
  expect(hashes(app)).toBe(before)
}, 3_000_000)

test('stops at an API with no browser version, says where, and leaves the last demo alone', async () => {
  writeFileSync(join(app, 'Todo/Extra.swift'), 'import SwiftUI\n\nlet a = 1\nlet b = Text("Hi").notInAnyBrowser()\n')
  const report = readFileSync(join(folder, 'Todo-web/REPORT.md'), 'utf8')
  await expect(build(app, { fast: true })).rejects.toThrow(/Todo\/Extra\.swift:4:20\n.*notInAnyBrowser/)
  expect(readFileSync(join(folder, 'Todo-web/REPORT.md'), 'utf8')).toBe(report)
  expect(existsSync(join(folder, 'Todo-web/site/app/Todo.wasm'))).toBe(true)
}, 1_000_000)
