import { existsSync, readFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { blank } from '../swift.ts'
import { applies } from './package.ts'
import type { DumpedTarget, Package } from './packages.ts'

/**
 * What a C target needs to be built for a browser, beside its own files. The rules, and the header with what the web's C
 * library leaves out, are those of swiftui-web's Tools/Coverage/sweep.py: such a call builds and fails when it is made.
 */
export interface CParts {
  /** The folder with the headers others see, from the target's own. */
  publicHeaders?: string
  /** Settings, written as in Package.swift. */
  settings: string[]
  /** Flags for C and for C++ alone, which only the package at the top can give. */
  flags: string[]
  cxxFlags: string[]
  libraries: string[]
}

const missingCalls = ['dup', 'pipe', 'socket', 'connect', 'bind', 'listen', 'sendto', 'recvfrom', 'getsockname', 'getpeername', 'setsockopt']
const missingConstants = /\b(?:SOL_IP|SOL_TCP|SOL_UDP|SOL_IPV6|SO_REUSEADDR|SO_ERROR|SO_SNDBUF|SO_RCVBUF|SO_KEEPALIVE|EHOSTDOWN)\b/
const emulated: Record<string, RegExp> = { pthread: /\bpthread_create\b/, mman: /\b(?:mmap|munmap|MAP_FAILED)\b|<sys\/mman\.h>/ }

const quote = (text: string) => JSON.stringify(text).replaceAll('\\/', '/')

/** `place` is where a file or folder is in the generated target. `helpers` is swiftui-web's folder with the header. */
export function cPartsOf(owner: Package, target: DumpedTarget, folder: string, files: string[], place: (path: string) => string, helpers: string): CParts {
  const settings: string[] = [], searched: string[] = []
  const publicFolder = join(folder, target.publicHeadersPath ?? 'include')
  const hasPublic = existsSync(publicFolder)
  if (hasPublic) searched.push(publicFolder)
  for (const { tool, kind, condition } of target.settings) {
    if (tool !== 'c' && tool !== 'cxx' || !applies(condition, owner.traits)) continue
    const [name, value] = Object.entries(kind)[0] ?? []
    if (typeof value?._0 !== 'string') continue
    let line: string | undefined
    if (name === 'headerSearchPath') {
      const path = resolve(folder, value._0)
      if (!existsSync(path)) continue
      searched.push(path)
      line = `.headerSearchPath(${quote(place(path))})`
    } else if (name === 'define') {
      const [key, ...rest] = value._0.split('=')
      line = `.define(${quote(key!)}${rest.length ? `, to: ${quote(rest.join('='))}` : ''})`
    }
    if (line && !settings.includes(line)) settings.push(line)
  }

  const texts = new Map(files.map(file => [file, readFileSync(file, 'latin1')]))
  const all = [...texts.values()], flags: string[] = [], libraries: string[] = []
  // Apple's SDK has some libraries' headers, so a package can name its own copy in a way that only works because of that.
  const quoted: string[] = []
  for (const [file, text] of texts) for (const [, name] of text.matchAll(/^[ \t]*#[ \t]*include[ \t]*"([^"\n]+\/[^"\n]+)"/gm)) {
    if ([dirname(file), ...searched, ...quoted].some(path => existsSync(join(path, name!)))) continue
    const own = files.find(path => path.endsWith(sep + name!.split('/').join(sep)))
    if (own) quoted.push(own.slice(0, -name!.length - 1))
  }
  flags.push(...quoted.flatMap(path => ['-iquote', `Sources/${target.name}/${place(path)}`]))

  const missing = missingCalls.filter(name => all.some(text => new RegExp(`(?<![A-Za-z0-9_.>])${name}[ \\t]*\\(`).test(text))
    && !all.some(text => new RegExp(`\\b(?:int|ssize_t)[ \\t*]+${name}[ \\t]*\\(`).test(text)))
  if (missing.length || all.some(text => missingConstants.test(text))) {
    flags.push('-include', join(helpers, 'wasi-posix-compat.h'), ...missing.map(name => `-DSWIFTUIWEB_WASI_${name}`))
  }
  for (const [name, pattern] of Object.entries(emulated)) if (all.some(text => pattern.test(text))) {
    flags.push(`-D_WASI_EMULATED_${name.toUpperCase()}`)
    libraries.push(`wasi-emulated-${name}`)
  }
  // Headers the web's C library hasn't got at all, after its own.
  flags.push('-idirafter', join(helpers, 'wasi-include'))
  const isCxx = files.some(file => ['.cc', '.cpp', '.cxx'].includes(extname(file))), standard = owner.dump.cxxLanguageStandard
  return {
    ...(hasPublic ? { publicHeaders: place(publicFolder) } : {}), settings, flags, libraries,
    cxxFlags: isCxx && standard ? [`-std=${standard}`] : [],
  }
}

/** The functions that a C header has whole, and not only says that there are. */
export function functionsIn(header: string): string[] {
  const code = blank(header).replace(/^[ \t]*#(?:.*\\\r?\n)*.*$/gm, '').replace(/\bextern\s*"[^"]*"\s*\{/g, ''), found = new Set<string>()
  // What stands outside of all brackets, since the last thing that ended.
  let head = '', braces = 0, round = 0
  for (const letter of code) {
    if (letter === '}') { braces = Math.max(0, braces - 1); head = '' } else if (letter === '{') {
      if (!braces++) for (const [, name] of head.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) found.add(name!)
      head = ''
    } else if (braces) continue
    else if (letter === ';') head = ''
    else {
      if (letter === ')') round = Math.max(0, round - 1)
      if (!round) head += letter
      if (letter === '(') round++
    }
  }
  return [...found]
}

/** A library of Apple's SDK that C code needs and a browser has no C version of. */
export function missingLibrary(files: string[]): string | undefined {
  for (const file of files) for (const [, path] of readFileSync(file, 'latin1').matchAll(/^[ \t]*#[ \t]*(?:include|import)[ \t]*<([^>\n]+)>/gm)) {
    const name = libraries.find(([pattern]) => pattern.test(path!))?.[1]
    // It can have its own copy, or ask for it on other systems only.
    if (name && !files.some(one => one.endsWith(sep + path!)) && !/__has_include|__APPLE__|_WIN32/.test(readFileSync(file, 'latin1'))) return name
  }
  return undefined
}
const libraries: [RegExp, string][] = [[/^(?:zlib|zconf)\.h$/, 'zlib'], [/^bzlib\.h$/, 'bzip2'], [/^libxml\//, 'libxml2'], [/^iconv\.h$/, 'iconv'], [/^compression\.h$/, 'Compression'],
  [/^(?:CoreFoundation|CommonCrypto|Security|Accelerate|objc|mach|os|dispatch)\//, 'a framework of Apple’s']]

/** A system library that is SQLite, as Apple's SDK has it. swiftui-web's own stands in, behind the target's headers. */
export function sqliteFor(folder: string, files: string[]): Map<string, string> | undefined {
  const map = files.find(file => file.endsWith('module.modulemap'))
  const text = map && readFileSync(map, 'utf8')
  if (!text || !/\blink\s+"sqlite3"/.test(text)) return undefined
  const out = new Map<string, string>([['empty.c', '\n']])
  for (const file of files) if (extname(file) === '.h') out.set(join('include', relative(folder, file)), readFileSync(file, 'utf8'))
  out.set('include/module.modulemap', text.replace(/\s*\[system\]/, '').replace(/^\s*link\s+"[^"]*"\s*$\n?/gm, '').replace(/header\s+"(\/[^"]+)"/g, (_, path: string) => {
    const name = path.split('/').at(-1)!
    out.set(`include/system-${name}`, `#include <${name}>\n`)
    return `header "system-${name}"`
  }))
  return out
}
