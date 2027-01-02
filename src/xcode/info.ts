import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run } from '../run.ts'
import { type Element, readXML } from '../xml.ts'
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

/** What is in a property list that is written as XML, as they are in projects, without the dates and data in it. */
export function plistIn(text: string, file: string): Json {
  const value = (one: Element): Json | undefined => {
    switch (one.name) {
      case 'dict': return Object.fromEntries(one.children.flatMap((key, index, all) => {
        const found = key.name === 'key' && all[index + 1] ? value(all[index + 1]!) : undefined
        return found === undefined ? [] : [[key.text, found]]
      }))
      case 'array': return one.children.map(value).filter(one => one !== undefined)
      case 'true': case 'false': return one.name === 'true'
      case 'integer': case 'real': return Number.isFinite(Number(one.text)) ? Number(one.text) : undefined
      case 'string': return one.text
    }
  }
  const plist = readXML(text, file)
  return (plist.name === 'plist' && plist.children[0] && value(plist.children[0])) || {}
}

/** The same of one that is written as bytes, as some tools leave them. */
export function binaryPlistIn(bytes: Uint8Array): Json {
  const data = Buffer.from(bytes), end = data.length - 32, [wide, reference] = [data[end + 6]!, data[end + 7]!], [count, top, table] = [8, 16, 24].map(at => Number(data.readBigUInt64BE(end + at))) as [number, number, number]
  const number = (at: number, size: number) => data.subarray(at, at + size).reduce((sum, one) => sum * 256 + one, 0)
  const value = (index: number, depth: number): Json | undefined => {
    if (index >= count || depth > 50) throw new Error('it isn’t a property list that can be read')
    let at = number(table + index * wide, wide)
    const kind = data[at]! >> 4, low = data[at++]! & 15
    if (kind === 0) return low === 8 || low === 9 ? low === 9 : undefined
    if (kind === 1) return low === 3 ? Number(data.readBigInt64BE(at)) : number(at, 1 << low)
    if (kind === 2) return low === 2 ? data.readFloatBE(at) : data.readDoubleBE(at)
    let size = low
    if (low === 15 && kind > 3) { const more = 1 << (data[at]! & 15); size = number(at + 1, more); at += 1 + more }
    const part = (one: number) => value(number(at + one * reference, reference), depth + 1)
    if (kind === 5) return data.toString('latin1', at, at + size)
    if (kind === 6) return Buffer.from(data.subarray(at, at + size * 2)).swap16().toString('utf16le')
    if (kind === 10) return Array.from({ length: size }, (_, one) => part(one)).filter(one => one !== undefined)
    return kind !== 13 ? undefined : Object.fromEntries(Array.from({ length: size }, (_, one) => [part(one), part(one + size)]).filter(([, one]) => one !== undefined))
  }
  return value(top, 0) ?? {}
}

/** What an app finds in its Info.plist: the file the project names, and what Xcode adds from the build settings. */
export async function infoFor(base: string, target: AppTarget): Promise<{ info: Record<string, Json>, problem?: string }> {
  const { infoFile } = target
  let read: Record<string, Json> = {}, problem: string | undefined
  if (infoFile) {
    try {
      const [one] = await readPlists([readFileSync(join(base, infoFile))])
      if (one!.error) throw new Error(one!.error)
      read = one!.value as Record<string, Json>
    } catch {
      problem = `\`${infoFile}\` couldn’t be read, so the app doesn’t find its own values from it.`
    }
  }
  return { info: Object.fromEntries(Object.entries(infoFrom(target, read)).filter(([key]) => !forSystem.test(key))), problem }
}

/** The values of an Info.plist with the project's settings filled in, and what Xcode adds to them. */
export function infoFrom({ name: target, settings, infoFile }: AppTarget, read: Record<string, Json>): Record<string, Json> {
  const all = everySetting(target, settings)
  const fill = (value: Json): Json => {
    // A setting that isn't there is empty on a phone too.
    if (typeof value === 'string') return withoutUnknown(expand(value, all))
    if (Array.isArray(value)) return value.map(fill)
    return typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, fill(one)])) : value
  }
  const info = fill(read) as Record<string, Json>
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
  return info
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
