import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { runtime } from '../src/runtime.ts'
import { download, platformKey } from '../src/setup.ts'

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
