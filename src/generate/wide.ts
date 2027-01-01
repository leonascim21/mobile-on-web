import { builtFile } from '../paths.ts'
import { blank } from '../swift.ts'

/**
 * `Int` has 64 bits on an iPhone and 32 in a browser, so `seed &* 2654435761` doesn't compile here. The compiler says
 * where, and the calculation around that place is then done in `Int64`, which gives what an iPhone gives:
 * `UInt64(truncatingIfNeeded: seed &* 2654435761)` becomes `UInt64(truncatingIfNeeded: Int64(seed) &* 2654435761)`.
 */
export interface Place { line: number, column: number, type: string }
export interface Widened { text: string, /** Lines where the result goes back into an `Int`, which can't hold it. */ cut: number[] }

const overflow = /^(\/.+?\.swift):(\d+):(\d+): error: (?:integer literal '-?\w+' overflows when stored into '(?:Swift\.)?(U?Int)'|arithmetic operation '.+' \(on type '(U?Int)'\) results in an overflow)/

/** The places in a compiler's output where a number is too big for an `Int`, by file of the package. `written` has those the build wrote. */
export function overflowsIn(output: string, written: Set<string>): Map<string, Place[]> {
  const found = new Map<string, Map<string, Place>>()
  for (const line of output.replace(/\u001b\[[\d;]*m/g, '').split('\n')) {
    const match = overflow.exec(line.trim())
    const file = match && builtFile(match[1]!, written)
    if (!file) continue
    if (!found.has(file)) found.set(file, new Map())
    found.get(file)!.set(`${match[2]}:${match[3]}`, { line: Number(match[2]), column: Number(match[3]), type: (match[4] ?? match[5])! })
  }
  return new Map([...found].map(([file, places]) => [file, [...places.values()]]))
}

const arithmetic = new Set(['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>', '&+', '&-', '&*', '&<<', '&>>'])
const comparison = new Set(['<', '>', '<=', '>=', '==', '!='])
const bitwise = new Set(['&', '|', '^', '<<', '>>', '&+', '&-', '&*', '&<<', '&>>'])
const conversion = /(?<![.\w])(?:Swift\.)?(?:U?Int(?:8|16|32|64)?|Double|Float|CGFloat|TimeInterval)$/
/** Words that look like the start of a value and aren't. */
const keywords = new Set(['return', 'in', 'case', 'where', 'let', 'var', 'if', 'else', 'guard', 'while', 'switch', 'is', 'as', 'try', 'await', 'throw', 'yield', 'any', 'some', 'inout', 'default', 'do', 'for', 'func', 'then'])

interface Part { kind: 'value' | 'operator' | 'other', from: number, to: number }

/** The place after the bracket that closes the one at `at`. */
function after(code: string, at: number): number {
  let depth = 0
  for (let i = at; i < code.length; i++) {
    if ('([{'.includes(code[i]!)) depth++
    else if (')]}'.includes(code[i]!) && --depth === 0) return i + 1
  }
  return code.length
}

/** The innermost bracket around a place, as the range inside it. */
function around(code: string, at: number): [number, number] {
  let depth = 0
  for (let i = at - 1; i >= 0; i--) {
    if (')]}'.includes(code[i]!)) depth++
    else if ('([{'.includes(code[i]!) && depth-- === 0) return [i + 1, after(code, i) - 1]
  }
  return [0, code.length]
}

/** Splits code into values (`a.b(c)[d]`, `-1`, `(a + b)`), operators and whatever else there is. */
function parts(code: string, from: number, to: number): Part[] {
  const found: Part[] = []
  let i = from
  while (i < to) {
    const start = i, char = code[i]!
    if (/\s/.test(char)) {
      // A new line starts a new statement, unless an operator is before or after it.
      if (char === '\n' && found.at(-1)?.kind === 'value' && !/^\s*(?:[-+*/%&|^<>=!?.:,)\]}]|$)/.test(code.slice(i, Math.min(to, i + 200)))) {
        found.push({ kind: 'other', from: i, to: i })
      }
      i++
      continue
    }
    const before = found.at(-1), waits = before?.kind !== 'value'
    const word = /^(?:[A-Za-z_$`][\w`]*|\d(?:[\w.]*\w)?)/.exec(code.slice(i, i + 200))?.[0]
    const isMember = char === '.' && /[A-Za-z_]/.test(code[i + 1] ?? '')
    const isNegative = (char === '-' || char === '~') && waits && /[\w(.$]/.test(code[i + 1] ?? '')
    if ((word && !keywords.has(word)) || (waits && isMember) || (waits && char === '(') || (waits && char === '[') || isNegative) {
      if (isNegative) i++
      if (/\d/.test(code[i]!)) i += /^\d(?:\w|\.(?=\d))*/.exec(code.slice(i, i + 200))![0].length
      else if ('(['.includes(code[i]!)) i = after(code, i)
      else i += /^\.?[\w`$]+/.exec(code.slice(i, i + 200))![0].length
      // Members, calls and subscripts of it.
      for (;;) {
        const rest = code.slice(i, Math.min(to, i + 200))
        if ('(['.includes(code[i] ?? ' ')) i = after(code, i)
        else if (/^[!?](?=[.([])/.test(rest) || /^!(?![=\w])/.test(rest)) i++
        else if (/^\s*\.[\w`]/.test(rest)) i += /^\s*\.[\w`]+/.exec(rest)![0].length
        else if (/^ ?\{/.test(rest) && /[\w)]/.test(code[i - 1]!) && /\.\w+(?:\([^{}]*\))?$/.test(code.slice(start, i))) i = after(code, i + (rest[0] === ' ' ? 1 : 0))
        else break
      }
      found.push({ kind: 'value', from: start, to: Math.min(i, to) })
    } else if (word) {
      i += word.length
      found.push({ kind: 'other', from: start, to: i })
    } else if ('([{'.includes(char)) {
      i = after(code, i)
      found.push({ kind: 'other', from: start, to: i })
    } else {
      const text = /^[-+*/%&|^<>=!?.~]+/.exec(code.slice(i, i + 8))?.[0] ?? char
      i += text.length
      found.push({ kind: arithmetic.has(text) || comparison.has(text) ? 'operator' : 'other', from: start, to: i })
    }
  }
  return found
}

/** One calculation in `Int64`. */
class Calculation {
  private source: string
  private code: string
  private type: string
  constructor(source: string, code: string, type: string) {
    this.source = source
    this.code = code
    this.type = type
  }

  private get wide() { return `${this.type}64` }
  text(from: number, to: number) { return this.source.slice(from, to) }
  operator(part: Part) { return this.code.slice(part.from, part.to) }

  /** The values and operators from one place to another, with every value but plain numbers made 64 bits wide. */
  widen(chain: Part[]): string {
    let out = '', at = chain[0]!.from, typed = chain.some(part => part.kind === 'value' && !this.isPlain(part))
    for (const part of chain) {
      out += this.text(at, part.from)
      at = part.to
      if (part.kind !== 'value') out += this.text(part.from, part.to)
      else if (!typed) {
        out += `${this.wide}(${this.text(part.from, part.to)})`
        typed = true
      } else out += this.isPlain(part) ? this.text(part.from, part.to) : this.value(part)
    }
    return out
  }

  private isPlain(part: Part) { return /^-?\d\w*$/.test(this.code.slice(part.from, part.to)) }

  private value(part: Part): string {
    const code = this.code.slice(part.from, part.to), sign = /^[-~]/.exec(code)?.[0] ?? '', from = part.from + sign.length
    // What is only in parentheses is part of the calculation.
    if (this.code[from] === '(' && after(this.code, from) === part.to) {
      const inside = parts(this.code, from + 1, part.to - 1)
      if (inside.length && this.isCalculation(inside)) return `${sign}(${this.text(from + 1, inside[0]!.from)}${this.widen(inside)}${this.text(inside.at(-1)!.to, part.to - 1)})`
    }
    return `${sign}${this.wide}(${this.code[from] === '.' ? this.type : ''}${this.text(from, part.to)})`
  }

  isCalculation(chain: Part[]) {
    return chain.every((part, index) => index % 2 ? part.kind === 'operator' && arithmetic.has(this.operator(part)) : part.kind === 'value') && chain.length % 2 === 1
  }
}

/** Does the calculations at these places in 64 bits. A place it has no rule for stays, for the compiler to refuse. */
export function widen(source: string, places: Place[]): Widened | undefined {
  const code = blank(source), lines = source.split('\n'), starts = [0]
  for (const line of lines) starts.push(starts.at(-1)! + line.length + 1)
  // The compiler counts columns in bytes.
  const spots = places.map(({ line, column, type }) => ({ type, line, at: starts[line - 1]! + Buffer.from(lines[line - 1] ?? '').subarray(0, column - 1).toString().length }))
  let end = Infinity
  const cut = new Set<number>()
  const changes: { from: number, to: number, text: string }[] = []
  for (const { at, type, line } of spots.sort((a, b) => b.at - a.at)) {
    if (at >= end) continue
    const change = calculationAt(source, code, at, type)
    if (!change || changes.some(one => change.from < one.to && one.from < change.to)) continue
    changes.push(change)
    end = change.from
    if (change.cut) cut.add(line)
  }
  if (!changes.length) return undefined
  let text = source
  for (const { from, to, text: put } of changes.sort((a, b) => b.from - a.from)) text = text.slice(0, from) + put + text.slice(to)
  return { text, cut: [...cut].sort((a, b) => a - b) }
}

function calculationAt(source: string, code: string, at: number, type: string) {
  const calculation = new Calculation(source, code, type)
  for (let place = at; ;) {
    const [from, to] = around(code, place), all = parts(code, from, to)
    const index = all.findIndex(part => part.from <= place && place < part.to)
    if (index < 0 || (all[index]!.kind === 'other')) return undefined
    const counts = (part?: Part) => part?.kind === 'value' || (part?.kind === 'operator' && arithmetic.has(calculation.operator(part)))
    let first = index, last = index
    while (counts(all[first - 1]) && all[first - 1]!.kind !== all[first]!.kind) first--
    while (counts(all[last + 1]) && all[last + 1]!.kind !== all[last]!.kind) last++
    const chain = all.slice(first, last + 1)
    if (!calculation.isCalculation(chain)) return undefined
    const before = all[first - 1], next = all[last + 1]
    const open = code[from - 1], callee = code.slice(0, Math.max(0, from - 1))
    const isWhole = first === 0 && last === all.length - 1
    // Only in parentheses: the calculation goes on outside them.
    if (open === '(' && isWhole && (!/[\w)\]>}!?`]$/.test(callee) || /\b(?:return|in)$/.test(callee))) {
      place = from - 1
      continue
    }
    const range = { from: chain[0]!.from, to: chain.at(-1)!.to }, wide = calculation.widen(chain)
    // Going into a type with a size of its own: nothing else to do.
    const label = all.slice(0, first).map(part => code.slice(part.from, part.to)).join('')
    if (open === '(' && last === all.length - 1 && conversion.test(callee) && /^(?:(?:truncatingIfNeeded|clamping|exactly):)?$/.test(label)) return { ...range, text: wide, cut: false }
    // Compared with something: that side has to be as wide.
    const sides = [before, next].map(part => part?.kind === 'operator' && comparison.has(calculation.operator(part)))
    if (sides[0] || sides[1]) {
      const other: Part[] = [], step = sides[1] ? 1 : -1
      for (let i = sides[1] ? last + 2 : first - 2; counts(all[i]) && all[i]!.kind !== other.at(-1)?.kind; i += step) other.push(all[i]!)
      if (step < 0) other.reverse()
      if (!other.length || !calculation.isCalculation(other)) return undefined
      const ordered = sides[1] ? [chain, other] : [other, chain]
      return {
        from: ordered[0]![0]!.from, to: ordered[1]!.at(-1)!.to, cut: false,
        text: calculation.widen(ordered[0]!) + source.slice(ordered[0]!.at(-1)!.to, ordered[1]![0]!.from) + calculation.widen(ordered[1]!),
      }
    }
    // The value of an enum's case has to be a plain number.
    if (/\bcase\s+[\w`]+\s*=\s*$/.test(code.slice(0, range.from))) return undefined
    // Back into an `Int`. A hash keeps its low bits, a limit stays as high as it can be.
    const isHash = chain.some(part => part.kind === 'operator' && bitwise.has(calculation.operator(part))) || /^0x/i.test(code.slice(range.from, range.to))
    const cut = chain.length === 1 || !chain.some(part => part.kind === 'operator' && '%/&>>'.includes(calculation.operator(part)))
    return { ...range, text: `${type}(${isHash ? 'truncatingIfNeeded' : 'clamping'}: ${wide})`, cut }
  }
}
