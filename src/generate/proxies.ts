import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { home } from '../home.ts'
import { blank } from '../swift.ts'
import { compiledLines } from './conditions.ts'
import { argumentsAt, endOf, partsAt } from './edits.ts'
import { whereCompiled } from './extensions.ts'
import { asOnPhone, selectorName } from './source.ts'

interface Requirement { key: string, name: string, labels: string, parameters: { label: string, type: string }[], result: string, words: string }
interface Protocol { name: string, parents: string[], onMain: boolean, requirements: Requirement[], given: Set<string> }

const wordsBefore = String.raw`((?:@\w+(?:\([^)]*\))?\s+|(?:public|open|internal|private|fileprivate|final|nonisolated|static|class|override|mutating|optional)\s+)*)`

/** The functions right inside a block of blanked code, not those of types in it. */
function functionsIn(code: string, open: number): Requirement[] {
  const end = endOf(code, open), found: Requirement[] = []
  let depth = 0
  for (const match of code.slice(open + 1, end).matchAll(new RegExp(`[{}]|${wordsBefore}\\bfunc\\s+(\\w+)\\s*(?=[(<])`, 'g'))) {
    if (match[0] === '{') depth++
    else if (match[0] === '}') depth--
    else if (depth === 0) {
      const at = code.indexOf('(', open + 1 + match.index + match[0].length), { labels, end } = argumentsAt(code, at)
      const [, effects, result = 'Void'] = /^[ \t]*(async\b|throws\b)?[^{\n;}]*?(?:->[ \t]*([^{\n;}]+))?(?=[{\n;}]|$)/.exec(code.slice(end)) ?? []
      if (effects || /\b(?:static|class)\b/.test(match[1]!)) continue
      const parameters = partsAt(code, at).parts.map(({ text }) => ({ label: /^\s*`?(\w+)/.exec(text)?.[1] ?? '_', type: text.replace(/^[^:]*:/, '').trim() }))
      found.push({ key: `${match[2]}(${labels})`, name: match[2]!, labels, parameters, result: result.trim(), words: match[1]! })
    }
  }
  return found
}

let sources: string[] | undefined

/** Reads protocols of the browser's frameworks, with those they build on. */
function protocolsOf(names: Iterable<string>): Map<string, Protocol> {
  const found = new Map<string, Protocol>(), packages = join(home().frameworks, 'Packages')
  sources ??= readdirSync(packages).flatMap(name => {
    const folder = join(packages, name, 'Sources')
    try { return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.swift')).map(file => readFileSync(join(folder, file), 'utf8')).filter(text => /\bprotocol\b[^\n]*(?:Delegate|DataSource|Prefetching)/.test(text)) } catch { return [] }
  })
  const codeOf = new Map<string, string>()
  const compiled = (text: string) => {
    if (!codeOf.has(text)) {
      const lines = blank(text).split('\n'), isCompiled = compiledLines(lines, new Set(), () => false)
      codeOf.set(text, lines.map((line, index) => (isCompiled[index] === false || /^\s*#/.test(line) ? '' : line)).join('\n'))
    }
    return codeOf.get(text)!
  }
  const look = (name: string) => {
    if (found.has(name)) return
    const pattern = new RegExp(`((?:@\\w+\\s+)*)public\\s+protocol\\s+${name}\\s*(?::([^{]*))?\\{`)
    for (const text of sources!) {
      if (!text.includes(`protocol ${name}`)) continue
      const code = compiled(text), match = pattern.exec(code)
      if (!match) continue
      const requirements = functionsIn(code, match.index + match[0].length - 1), given = new Set<string>()
      for (const one of code.matchAll(new RegExp(`\\bextension\\s+${name}\\b[^{]*\\{`, 'g'))) for (const { key } of functionsIn(code, one.index + one[0].length - 1)) given.add(key)
      const parents = (match[2] ?? '').split(',').map(one => one.trim()).filter(Boolean)
      found.set(name, { name, parents, onMain: match[1]!.includes('@MainActor'), requirements, given })
      parents.forEach(look)
      return
    }
  }
  for (const name of names) look(name)
  return found
}

/**
 * RxCocoa puts an object of its own in the place of a delegate, which on an iPhone gets every message the delegate could,
 * passes it on and tells those who wait for it. Without Objective-C an object only has the methods it is written with, so
 * these are added here: all those of its protocol that it doesn't have itself.
 */
export function withDelegateProxies(modules: Map<string, string | Uint8Array>[]): void {
  const texts = modules.flatMap(files => [...files].flatMap(([file, text]) => (typeof text === 'string' && file.endsWith('.swift') ? [{ files, file, text }] : [])))
  if (!texts.some(({ text }) => /:\s*(?:RxCocoa\.)?DelegateProxy\s*</.test(text))) return
  interface Class { above: string, own: Set<string>, takes: { name: string, files: Map<string, string | Uint8Array>, file: string }[] }
  const classes = new Map<string, Class>(), codes = texts.map(one => { const code = blank(one.text); return { ...one, code, isCompiled: whereCompiled(code, asOnPhone) } })
  for (const { files, file, code, isCompiled } of codes) for (const match of code.matchAll(/\bclass\s+(\w+)\s*:\s*([\w.]+)\s*(<[^{]*?>)?\s*((?:,[^{]*)?)\{/g)) {
    if (isCompiled(match.index) === false) continue
    const own = new Set(functionsIn(code, match.index + match[0].length - 1).map(one => one.key))
    classes.set(match[1]!, { above: match[2]!.split('.').at(-1)!, own, takes: match[4]!.split(',').map(one => one.trim()).filter(Boolean).map(name => ({ name, files, file })) })
  }
  const isProxy = (name: string): boolean => name === 'DelegateProxy' || classes.has(name) && classes.get(name)!.above !== name && isProxy(classes.get(name)!.above)
  for (const name of [...classes.keys()].filter(name => !isProxy(name))) classes.delete(name)
  for (const { files, file, code, isCompiled } of codes) for (const match of code.matchAll(/\bextension\s+(\w+)\s*(?::([^{]*))?\{/g)) {
    const extended = classes.get(match[1]!)
    if (!extended || isCompiled(match.index) === false) continue
    functionsIn(code, match.index + match[0].length - 1).forEach(one => extended.own.add(one.key))
    for (const name of (match[2] ?? '').split(',').map(one => one.trim()).filter(Boolean)) extended.takes.push({ name, files, file })
  }
  // What they wait for goes by its name, also a method the browser's protocol doesn't have, which is never called.
  for (const { files, file, text } of texts) {
    const shorter = text.replace(/\b((?:methodInvoked|sentMessage)\(\s*)#selector\(\s*(?:\w+\.)*\w+(?:Delegate|DataSource|DataSourcePrefetching)\.(\w+)(\([\w:]*\))\s*\)/g, (_, before, name, labels) => `${before}Selector("${selectorName(name, labels)}")`)
    if (shorter !== text) files.set(file, shorter)
  }
  const known = protocolsOf(new Set([...classes.values()].flatMap(one => one.takes.map(({ name }) => name))))
  const whole = (name: string): Protocol[] => { const one = known.get(name); return one ? [one, ...one.parents.flatMap(whole)] : [] }
  const has = (name: string): Set<string> => { const one = classes.get(name); return one ? new Set([...one.takes.flatMap(({ name }) => whole(name).map(protocol => protocol.name)), ...has(one.above)]) : new Set() }
  for (const [type, { above, own, takes }] of classes) {
    const covered = has(above), written = new Set(own)
    for (const { name: taken, files, file } of takes) {
      const all = whole(taken).filter(one => !covered.has(one.name))
      all.forEach(one => covered.add(one.name))
      if (!all.length) continue
      // Answers as an object without any of these methods does.
      const none = `_No${taken}For${type}`, needed = new Map(whole(taken).flatMap(one => one.requirements.filter(({ key }) => !one.given.has(key)).map(one => [one.key, one])))
      const signature = ({ name, parameters, result }: Requirement) => `func ${name}(${parameters.map(({ label, type }, index) => `${label} a${index}: ${type}`).join(', ')})${result === 'Void' ? '' : ` -> ${result}`}`
      let text = `\nprivate final class ${none}: NSObject, ${taken} {\n${[...needed.values()].map(one => `    ${signature(one)} { fatalError() }\n`).join('')}}\n`
      for (const protocol of all) {
        const missing = protocol.requirements.filter(({ key }) => !written.has(key))
        if (!missing.length) continue
        text += `${protocol.onMain ? '@MainActor ' : ''}extension ${type} {\n`
        for (const one of missing) {
          written.add(one.key)
          const call = `((_forwardToDelegate as? any ${protocol.name}) ?? ${none}()).${one.name}(${one.parameters.map(({ label }, index) => `${label === '_' ? '' : `${label}: `}a${index}`).join(', ')})`
          const selector = `Selector(${JSON.stringify(selectorName(one.name, one.labels ? `(${one.labels})` : ''))})`, values = `[${one.parameters.map((_, index) => `Self._argument(a${index})`).join(', ')}]`
          text += `    ${/\bnonisolated\b/.test(one.words) ? 'nonisolated ' : ''}public ${signature(one)} {\n`
          text += one.result === 'Void' ? `        let values: [Any] = ${values}\n        _sentMessage(${selector}, withArguments: values)\n        ${call}\n        _methodInvoked(${selector}, withArguments: values)\n    }\n` : `        ${call}\n    }\n`
        }
        text += '}\n'
      }
      files.set(file, `${files.get(file) as string}${text}`)
    }
  }
}
