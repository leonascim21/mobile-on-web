import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run } from '../run.ts'
import type { AppTarget } from './project.ts'
import { everySetting, expand } from './settings.ts'

export type Json = string | number | boolean | Json[] | { [key: string]: Json }

/** What only iOS itself reads: how to start and turn the app. */
const forSystem = /^UI(?:Launch|SupportedInterfaceOrientations|RequiredDeviceCapabilities)/

/** Prints property lists of any kind as JSON, without the dates and data in them, which JSON doesn't have. */
const reader = `
import base64, json, math, plistlib, sys
def plain(value):
    if isinstance(value, dict):
        return {key: one for key, one in zip(value, map(plain, value.values())) if one is not None}
    if isinstance(value, list):
        return [one for one in map(plain, value) if one is not None]
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    return value if isinstance(value, (str, int)) else None
def read(text):
    try:
        return {'value': plain(plistlib.loads(base64.b64decode(text)))}
    except Exception:
        return {'error': 'it isn’t a property list that can be read'}
print(json.dumps([read(text) for text in json.load(sys.stdin)]))
`

/** Reads property lists, all at once because each start of Python takes time. One that can't be read has an `error`. */
export async function readPlists(files: Uint8Array[]): Promise<{ value?: Json, error?: string }[]> {
  if (!files.length) return []
  return JSON.parse(await run('python3', ['-I', '-c', reader], { input: JSON.stringify(files.map(bytes => Buffer.from(bytes).toString('base64'))) }))
}

/** What an app finds in its Info.plist: the file the project names, and what Xcode adds from the build settings. */
export async function infoFor(base: string, target: AppTarget): Promise<{ info: Record<string, Json>, problem?: string }> {
  const { settings, infoFile } = target
  const all = everySetting(target.name, settings)
  const fill = (value: Json): Json => {
    // A setting that isn't there is empty on a phone too.
    if (typeof value === 'string') return withoutUnknown(expand(value, all))
    if (Array.isArray(value)) return value.map(fill)
    return typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, fill(one)])) : value
  }

  let info: Record<string, Json> = {}, problem: string | undefined
  if (infoFile) {
    try {
      const [read] = await readPlists([readFileSync(join(base, infoFile))])
      if (read!.error) throw new Error(read!.error)
      info = fill(read!.value!) as Record<string, Json>
    } catch {
      problem = `\`${infoFile}\` couldn’t be read, so the app doesn’t find its own values from it.`
    }
  }
  // Xcode only adds these to a file when it is told to.
  if (!infoFile || settings.GENERATE_INFOPLIST_FILE === 'YES') {
    for (const [name, value] of Object.entries(settings)) {
      const key = /^INFOPLIST_KEY_(\w+)$/.exec(name)?.[1]
      if (key) info[key] = value === 'YES' || value === 'NO' ? value === 'YES' : withoutUnknown(value)
    }
  }
  const usual = {
    CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)', CFBundleName: '$(PRODUCT_NAME)',
    CFBundleShortVersionString: '$(MARKETING_VERSION)', CFBundleVersion: '$(CURRENT_PROJECT_VERSION)',
  }
  for (const [key, setting] of Object.entries(usual)) {
    const value = expand(setting, all)
    if (!info[key] && value && !value.includes('$(')) info[key] = value
  }
  return { info: Object.fromEntries(Object.entries(info).filter(([key]) => !forSystem.test(key))), problem }
}

export const withoutUnknown = (text: string) => text.replace(/\$(?:\(\w+(?::[^)]*)?\)|\{\w+(?::[^}]*)?\})/g, '')

/** The texts in a property list that is written as XML, with the line and the key each one has. */
export function textsIn(xml: string): { key: string, value: string, line: number }[] {
  let line = 1, counted = 0
  return [...xml.matchAll(/(?:<key>([^<]*)<\/key>\s*)?<string>([^<]*)<\/string>/g)].map(match => {
    // Counted on from the one before, because a list can be long.
    const at = match.index + match[0].lastIndexOf('<string>')
    line += xml.slice(counted, at).split('\n').length - 1
    counted = at
    return { key: match[1] ?? '', value: match[2]!, line }
  })
}
