import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export type Setting = [name: string, value: string]

/** The settings of an `.xcconfig` file in their order, those of the files it includes among them. */
export function readXcconfig(file: string, open: string[] = []): Setting[] {
  // Files with secrets are often not in the repository, so one that isn't there says nothing.
  if (!existsSync(file) || open.includes(file)) return []
  return readFileSync(file, 'utf8').split(/\r?\n/).flatMap((line): Setting[] => {
    const include = /^\s*#include\??\s*"([^"]+)"/.exec(line)?.[1]
    if (include) return readXcconfig(resolve(dirname(file), include), [...open, file])
    const [, name, value] = /^\s*(\w+(?:\[[^\]]*\])*)\s*=(.*)$/.exec(line.replace(/\/\/.*/, '')) ?? []
    return name ? [[name, value!.trim()]] : []
  })
}

/** All that another setting or an Info.plist can name: a target's settings, and what Xcode sets by itself where they don't. */
export const everySetting = (target: string, settings: Record<string, string>): Record<string, string> => ({
  TARGET_NAME: target, PRODUCT_NAME: '$(TARGET_NAME)', PRODUCT_MODULE_NAME: '$(PRODUCT_NAME:c99extidentifier)', EXECUTABLE_NAME: '$(PRODUCT_NAME)',
  CONFIGURATION: 'Debug', PRODUCT_BUNDLE_PACKAGE_TYPE: 'APPL', ...settings,
})

/** Fills in `$(NAME)` and `${NAME}`. A setting that isn't there stays as it is written. */
export function expand(text: string, settings: Record<string, string>, rounds = 5): string {
  // One setting can name another, or itself by mistake.
  if (!rounds || !text.includes('$')) return text
  const next = text.replace(/\$(?:\((\w*)(?::(\w+))?\)|\{(\w*)(?::(\w+))?\})/g, (all, one, how, other, otherHow) => {
    const name = one ?? other, change = how ?? otherHow
    // An empty one is how an .xcconfig file writes `//`, which would start a comment.
    if (!name) return ''
    if (!Object.hasOwn(settings, name)) return all
    if (!change) return settings[name]!
    const value = expand(settings[name]!, settings, rounds - 1)
    if (value.includes('$')) return all
    if (change === 'c99extidentifier') return value.replace(/\W/g, '_')
    return change === 'rfc1034identifier' ? value.replace(/[^A-Za-z0-9.-]/g, '-') : all
  })
  return next === text ? text : expand(next, settings, rounds - 1)
}

/** The name of a target's module, which is what code imports. */
export const moduleNameOf = (target: string, settings: Record<string, string>): string =>
  ([settings.PRODUCT_MODULE_NAME, settings.PRODUCT_NAME].find(name => name && /[A-Za-z0-9]/.test(name) && !name.includes('$')) ?? target)
    .replace(/\W/g, '_').replace(/^(?=\d)/, '_')

/** What the conditions in `NAME[sdk=iphoneos*]` are compared with. */
const iPhone: Record<string, string> = { sdk: 'iphoneos', arch: 'arm64' }

/** Settings on top of others, the way Xcode does it: the last one that applies wins, and `$(inherited)` is what it replaces. */
export function withSettings(before: Record<string, string>, settings: Setting[], configuration: string): Record<string, string> {
  const all = { ...before }
  for (const [key, value] of settings) {
    const [, name, conditions] = /^(\w+)(.*)$/.exec(key) ?? []
    if (!name) continue
    const applies = [...conditions!.matchAll(/(\w+)=([^\],]*)/g)].every(([, what, pattern]) => {
      const wanted = new RegExp(`^${pattern!.replace(/[^\w*]/g, '\\$&').replaceAll('*', '.*')}$`)
      return wanted.test({ ...iPhone, config: configuration }[what!] ?? '')
    })
    if (applies) all[name] = value.replace(/\$[({]inherited[)}]/g, () => all[name] ?? '').trim()
  }
  return all
}
