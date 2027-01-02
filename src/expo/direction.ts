import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppConfig } from './build.ts'
import { codeIn, type ExpoProject } from './project.ts'

const fromTheRight = ['ar', 'ckb', 'dv', 'fa', 'he', 'iw', 'ps', 'sd', 'ug', 'ur', 'yi']

/** Whether an app can be one that starts on the right, and when: always, or in which languages. An app that can't is left alone. */
export function directionOf(project: ExpoProject, exp: AppConfig, plugins: unknown[]): { canTurn: boolean, isForced: boolean, languages: string[] } {
  const extra = (exp.extra ?? {}) as Record<string, unknown>, [, given = {}] = (plugins.find(one => Array.isArray(one) && one[0] === 'expo-localization') ?? []) as [string, Record<string, unknown>?]
  const own = (value: unknown) => (value && typeof value === 'object' && 'ios' in value ? value.ios : value), says = (name: string) => [extra[name], given[name]].some(value => own(value) === true)
  const locales = own(given.supportedLocales), bundle = (exp.ios?.infoPlist as Record<string, unknown> | undefined)?.CFBundleLocalizations
  const named = [...Object.keys(exp.locales ?? {}), ...[locales, bundle].flatMap(all => (Array.isArray(all) ? all.map(String) : []))].map(name => name.split(/[-_]/)[0]!.toLowerCase())
  const isForced = says('forcesRTL'), languages = says('supportsRTL') ? fromTheRight : fromTheRight.filter(one => named.includes(one))
  return { isForced, languages, canTurn: isForced || languages.length > 0 || codeIn(project).some(file => /\bforceRTL\b/.test(readFileSync(join(project.root, file), 'utf8'))) }
}
