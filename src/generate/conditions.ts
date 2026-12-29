import { available } from '../runtime.ts'
import { always } from './package.ts'

/** Yes, no, or undefined where only the compiler can say. */
type Answer = boolean | undefined

const not = (a: Answer): Answer => a === undefined ? undefined : !a
const and = (a: Answer, b: Answer): Answer => a === false || b === false ? false : a && b
const or = (a: Answer, b: Answer): Answer => not(and(not(a), not(b)))

/** Modules that come with the web SDK or what a demo is linked with, though an app has no use for them. */
export const inSdk = /^(?:_|Cxx$|Distributed$|Foundation|JavaScriptKit$|Swift|Testing$|WASI)/

/** Modules that no build has to have: the compiler's own, and one whose content is in the browser's Foundation. */
export const isGiven = (module: string) => module === 'Builtin' || module === 'ObjectiveC'

/**
 * Whether each line of a file is compiled for the browser. The lines are blanked code that went
 * through asOnPhone, which has already answered `os(iOS)`. `flags` are the conditions known to be
 * set, and `isOwn` says which modules may be in the app's own packages.
 */
export function compiledLines(lines: string[], flags: Set<string>, isOwn: (module: string) => boolean): Answer[] {
  const answer = (word: string): Answer => {
    const [, name, argument] = /^(\w+)(?:\s*\(\s*([^]*)\))?$/.exec(word) ?? []
    if (name === undefined) return undefined
    if (argument === undefined) return name === 'true' || flags.has(name) || (name === 'false' ? false : undefined)
    if (name === 'os') return argument.trim() === 'WASI'
    // The simulator is answered too, which leaves Mac Catalyst.
    if (name === 'targetEnvironment') return false
    if (name !== 'canImport') return undefined
    const module = /^\w+/.exec(argument)?.[0] ?? ''
    if (always.includes(module)) return true
    return available.has(module) || inSdk.test(module) || isOwn(module) ? undefined : false
  }
  const decide = (condition: string): Answer => {
    const words = condition.match(/\w+\s*\([^()]*\)|\w+|&&|\|\||\S/g) ?? []
    let i = 0
    const one = (): Answer => {
      const word = words[i++] ?? ''
      if (word === '!') return not(one())
      if (word !== '(') return answer(word)
      const inside = any()
      return words[i++] === ')' ? inside : undefined
    }
    const all = (): Answer => {
      let result = one()
      while (words[i] === '&&') { i++; result = and(result, one()) }
      return result
    }
    const any = (): Answer => {
      let result = all()
      while (words[i] === '||') { i++; result = or(result, all()) }
      return result
    }
    const result = any()
    return i === words.length ? result : undefined
  }

  // One for each #if that is open: what is around it, the branches before this one, and this one.
  const open: { around: Answer, before: Answer, now: Answer }[] = []
  return lines.map((line, index) => {
    const [, word, condition = ''] = /^\s*#\s*(if|elseif|else|endif)\b([^]*)$/.exec(line) ?? []
    if (word === 'if') open.push({ around: open.length ? open.at(-1)!.now : true, before: false, now: false })
    if (word === 'endif') open.pop()
    const last = open.at(-1)
    if (last && word && word !== 'endif') {
      // A condition can go on in the next line.
      const isWhole = !/^\s*(?:&&|\|\|)/.test(lines[index + 1] ?? '')
      const yes = word === 'else' ? true : isWhole ? decide(condition) : undefined
      last.now = and(last.around, and(not(last.before), yes))
      last.before = or(last.before, yes)
    }
    return last ? last.now : true
  })
}
