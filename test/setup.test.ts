import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test, vi } from 'vitest'
import { home } from '../src/home.ts'
import { runtime } from '../src/runtime.ts'
import { download, platformKey, removeOldFrameworks } from '../src/setup.ts'

test('picks the compiler for this computer', () => {
  expect(platformKey('darwin', 'arm64')).toBe('macos')
  expect(platformKey('linux', 'x64', 'ID=ubuntu\nVERSION_CODENAME=noble\nUBUNTU_CODENAME=noble')).toBe('ubuntu24.04-x64')
  expect(platformKey('linux', 'arm64', 'ID=linuxmint\nVERSION_CODENAME=virginia\nUBUNTU_CODENAME=jammy')).toBe('ubuntu22.04-arm64')
  expect(() => platformKey('linux', 'x64', 'ID=arch')).toThrow('Ubuntu 24.04')
  expect(() => platformKey('win32', 'x64')).toThrow('WSL')
})

test('every compiler it can pick is pinned', () => {
  const keys = ['ubuntu24.04', 'ubuntu22.04', 'debian12'].flatMap(name => [`${name}-x64`, `${name}-arm64`])
  for (const key of [...keys, 'macos']) expect(runtime.toolchains[key]?.sha256, key).toMatch(/^[0-9a-f]{64}$/)
})

test('removes only the older frameworks that setup installed', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  vi.stubEnv('MOBILE_ON_WEB_HOME', folder)
  expect(await removeOldFrameworks()).toBe(0)
  const current = basename(home().frameworks), commit = current.slice(0, 12)
  const kept = [current, 'notes', `${commit}-0000000`, `${commit}-00000002`]
  for (const name of [...kept, `${commit}-00000001`]) mkdirSync(join(folder, 'swiftui-web', name, '.git'), { recursive: true })
  for (const name of [current, 'notes', `${commit}-00000001`]) writeFileSync(join(folder, 'swiftui-web', name, '.git/HEAD'), `${commit}0000\n`)
  writeFileSync(join(folder, `swiftui-web/${commit}-00000002/.git/HEAD`), 'ref: refs/heads/mine\n')
  expect(await removeOldFrameworks()).toBe(1)
  expect(readdirSync(join(folder, 'swiftui-web'))).toEqual(kept.sort())
  vi.unstubAllEnvs()
  rmSync(folder, { recursive: true })
})

test('refuses and deletes a download that isn’t the pinned one', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  const file = join(folder, 'sdk.tar.gz'), out = join(folder, 'out')
  writeFileSync(file, 'hello')
  const url = pathToFileURL(file).href
  await expect(download({ url, sha256: '0'.repeat(64) }, out)).rejects.toThrow('not the file it should be')
  expect(readdirSync(out)).toEqual([])
  await download({ url, sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824' }, out)
  expect(readdirSync(out)).toEqual(['sdk.tar.gz'])
  rmSync(folder, { recursive: true })
})
