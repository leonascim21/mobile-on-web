import { blank } from '../swift.ts'
import { endOf } from './edits.ts'

/** Where a condition or a pattern in blanked code ends: at one of these letters that is in no bracket. */
function upTo(code: string, at: number, letters: string): number {
  for (let depth = 0; at < code.length; at++) {
    if (!depth && letters.includes(code[at]!)) return at
    if ('([{'.includes(code[at]!)) depth++
    else if (')]}'.includes(code[at]!) && depth-- === 0) break
  }
  return at
}

/** Where a pattern of a `catch` ends, with its condition: at a comma or at the body. What goes on behind it is a closure in the condition, as Swift sees it. */
function endOfPattern(code: string, at: number): number {
  for (;;) {
    at = upTo(code, at, ',{')
    if (code[at] !== '{') return at
    const close = endOf(code, at)
    if (!/^\s*(?:[{,]|where\b)|^[ \t]*(?:[-+*/%&|^<>=!?:.([]|(?:is|as)\b)/.test(code.slice(close))) return at
    at = close
  }
}

/** The brace that a place in blanked code is inside of, or -1. */
function braceAround(code: string, at: number): number {
  for (let depth = 0; --at >= 0;) if (code[at] === '}') depth++
  else if (code[at] === '{' && depth-- === 0) return at
  return -1
}

/** The next case of the same switch, or -1. */
function nextCase(code: string, at: number): number {
  const start = /(?<!\b(?:if|guard|while|for)\s+|,\s*|[.`])\b(?:case|default)\b/y
  for (let depth = 0; at < code.length; at++) {
    start.lastIndex = at
    if (!depth && start.test(code)) return at
    if ('([{'.includes(code[at]!)) depth++
    else if (')]}'.includes(code[at]!) && depth-- === 0) break
  }
  return -1
}

/** Blanks what stands in any brackets, with its line breaks. */
function flat(code: string): string {
  let depth = 0
  return [...code].map(letter => {
    if (')]}'.includes(letter)) depth--
    const now = depth > 0 ? ' ' : letter
    if ('([{'.includes(letter)) depth++
    return now
  }).join('')
}

/** Whether blanked code ends with the start of a function that has no result. */
function givesNothing(code: string): boolean {
  let at = code.length - 1
  for (let depth = 0; --at >= 0;) if (')]'.includes(code[at]!)) depth++
  else if ('(['.includes(code[at]!)) depth--
  else if (!depth && '{};'.includes(code[at]!)) break
  const head = flat(code.slice(at + 1, -1))
  return code.endsWith('{') && (/\b(?:willSet|didSet|set)\s*(?:\(\s*\)\s*)?$/.test(head) || /\b(?:func|init)\b(?![^]*\b(?:func|init)\b)(?![^]*->(?!\s*Void\b))/.test(head))
}

/**
 * Whether a case can be there for the value it gives. Then it has to be one expression, with no room for another line. That
 * can also be so for a switch that is all there is in its braces.
 */
function isValue(code: string, open: number, body: string): boolean {
  const before = code.slice(0, code.lastIndexOf('switch', open)).trimEnd()
  if (/(?:=|\breturn)$/.test(before)) return true
  if (!/(?:[{:]|\bin)$/.test(before) || !/^\s*(?:\}|$|(?:@unknown\s+)?(?:case|default)\b)/.test(code.slice(endOf(code, open)))) return false
  if (givesNothing(before)) return false
  // What a condition declares is only for its own braces. An `if` can be a value too, with an `else` at its end.
  const own = flat(body).replace(/(?<!#\s*)\bif\b[^{]*\{/g, 'if {')
  const isStatement = /\bif \{\s*\}(?!\s*else\b)|;\s*\S|(?<![=!<>])=(?!=)|\b(?:let|var|return|guard|for|while|repeat|do|break|continue|fallthrough|defer)\b/.test(own)
  const areSeveral = /[\w)\]}"`]\s*\n\s*(?!(?:is|as|else|catch|where|in)\b)[\w`@(["]/.test(own)
  return !isStatement && !areSeveral
}

/** Where code means a name, or nothing if something else in it gets the same name or it isn't clear. */
function usesOf(name: string, code: string): number[] | undefined {
  if (new RegExp(`\\{[^{}]*\\b${name}\\b[^{}]*\\bin\\b`).test(code)) return undefined
  const found: number[] = []
  for (const { index } of code.matchAll(new RegExp(`(?<![\\w.$#@])${name}\\b`, 'g'))) {
    const before = code.slice(0, index), after = code.slice(index + name.length)
    if (/(?<!&)&$|`$|\b(?:let|var|func|for)\b[^=;{}]*$/.test(before) || /^(?:\(|`|\s*(?::[^=,;\n]*)?=(?!=))/.test(after)) return undefined
    // `show(error: error)` and `["a": error]`, but not what stands between `?` and `:`.
    if (/^\s*:/.test(after) && /[(,]\s*$/.test(before)) {
      if (!isInRoundBrackets(before)) return undefined
      continue
    }
    found.push(index)
  }
  return found
}
function isInRoundBrackets(before: string): boolean {
  for (let depth = 0, at = before.length; --at >= 0;) if (')]}'.includes(before[at]!)) depth++
  else if ('([{'.includes(before[at]!) && depth-- === 0) return before[at] === '('
  return false
}

/** Whether code can have something else of this name. */
function declares(code: string, name: string): boolean {
  const one = `(?<![\\w.])${name.replaceAll('`', '')}(?!\\w)`
  // `let (code, error) =`, `guard case let .failure(error) =`, and behind a comma in a list.
  return new RegExp(`\\b(?:let|var)\\b[^=;{}]*${one}|\\bfunc\\s+\`?${one}|,\\s*\`?${one}\`?\\s*(?::[^=;{}]*)?=(?!=)`).test(code)
}

/**
 * On an iPhone every error is an `NSError`. In a browser only the compiler can make one of a Swift error, where it knows
 * that it has an error. As the app runs, none is ever found to be one: `catch let error as NSError` lets it through, which the
 * compiler doesn't expect, and the demo stops there. So this has the error found first and then made into an `NSError`:
 * `catch let error { let error = error as NSError; …`. Lines stay where they are. What can't be changed without knowing its
 * types stays as it is.
 */
export function withErrors(source: string): string {
  if (!/\bas[?!]?\s+NSError\b/.test(source)) return source
  const code = blank(source), changes: { at: number, length: number, text: string }[] = []
  const insert = (at: number, text: string) => changes.push({ at, length: 0, text })
  const remove = (at: number, length: number) => changes.push({ at, length, text: source.slice(at, at + length).replace(/[^\n]/g, '') })
  /** A condition that is about the `NSError`s, which only have their names in it. */
  const wrap = (from: number, to: number, names: string[], made: (name: string) => string) => {
    from += /^\s*/.exec(code.slice(from))![0].length
    to -= /\s*$/.exec(code.slice(from, to))![0].length
    insert(from, `({ (${names.map(name => `${name}: NSError`).join(', ')}) -> Bool in `)
    insert(to, ` }(${names.map(made).join(', ')}))`)
  }

  for (const { index, 0: { length } } of code.matchAll(/\bcatch\b(?=\s+(?:let|var)\s)/g)) {
    // All of its patterns give the error the same name and type, so either each of them is changed or none.
    const all: { word: string, name: string, cast: number, end: number, condition: number, to: number }[] = []
    const pattern = /\s*(let|var)\s+(`?\w+`?)(\s+as\s+NSError\b)\s*(?:(where)\b|(?=[{,]))/y
    let open = pattern.lastIndex = index + length
    do {
      const match = pattern.exec(code)
      if (!match) break
      const [found, word, name, cast, where] = match as unknown as [string, string, string, string, string | undefined], from = match.index + found.search(/\s+as\s+NSError\b/)
      open = where ? endOfPattern(code, pattern.lastIndex) : pattern.lastIndex
      all.push({ word, name, cast: from, end: from + cast.length, condition: where ? pattern.lastIndex : -1, to: open })
      pattern.lastIndex = open + 1
    } while (code[open] === ',')
    const { word, name } = all[0] ?? {}, made = `${name} as NSError`
    if (!word || !name || code[open] !== '{' || all.some(one => one.name !== name)) continue
    for (const { cast, end, condition, to } of all) {
      remove(cast, end - cast)
      if (condition >= 0) wrap(condition, to, [name], () => made)
    }
    insert(open + 1, ` ${word} ${name} = ${made};`)
    // One that has another thing of that name gets a place of its own for it.
    const close = endOf(code, open) - 1
    if (declares(code.slice(open, close), name)) { insert(open + 1, ' do {'); insert(close, '} ') }
  }

  // Without the `_`, Swift would call it `error`.
  for (const { index, 0: { length } } of code.matchAll(/(?<=\bcatch\s+_)\s+as\s+NSError\b(?=\s*\{)/g)) remove(index, length)

  // The same in a `switch`, also for an error inside a value: `case .failure(let error as NSError):`. As it takes `any Error`
  // for that, the compiler still sees whether all cases are there, and no error at all isn't taken for one.
  const mayFall = /\bfallthrough\b/.test(code), cases = new Map<number, { names: string[], change: () => void }>(), falls: { from: number, to: number }[] = []
  for (const match of code.matchAll(/(?<!\b(?:if|guard|while|for)\s+|,\s*)\bcase\b/g)) {
    const from = match.index + 4, colon = upTo(code, from, ':')
    if (code[colon] !== ':') continue
    if (mayFall) {
      const to = nextCase(code, colon + 1)
      if (to >= 0 && /\bfallthrough\b/.test(code.slice(colon, to))) falls.push({ from: match.index, to })
    }
    if (!/\bas\s+NSError\b/.test(code.slice(from, colon))) continue
    const wanted = code.slice(from, colon), where = /\swhere\b/.exec(wanted), pattern = wanted.slice(0, where?.index)
    const all = [...pattern.matchAll(/^\s*(?:let|var)\s*[.(]/.test(pattern) ? /()(\b\w+)(\s+as\s+)NSError\b(?![?!.])/g : /\b((?:let|var)\s+)(\w+)(\s+as\s+)NSError\b(?![?!.])/g)]
    // The other cases with a colon somewhere behind them are those an enum has.
    if (!all.length || pattern.includes('{') || where && upTo(code, from + where.index, ',') < colon) continue
    const names = [...new Set(all.map(one => one[2]!))]
    // Where several patterns share their names, each has to have the same type in all of them.
    let isShared = true
    for (let at = 0; at < pattern.length;) {
      const end = upTo(pattern, at, ',')
      isShared &&= names.every(name => all.some(one => one[2] === name && one.index >= at && one.index < end))
      at = end + 1
    }
    if (!isShared) continue
    const open = braceAround(code, match.index), next = nextCase(code, colon + 1)
    const body = code.slice(colon + 1, next < 0 ? endOf(code, open) - 1 : next).replace(/\s*(?:@unknown\s*)?$/, ''), isOne = isValue(code, open, body)
    const uses = names.map(name => isOne ? usesOf(name, body) : []), made = (name: string) => `${name} as NSError`, hasOther = !isOne && names.some(name => declares(body, name))
    if (uses.includes(undefined) || hasOther && /^\s*#/m.test(body)) continue
    cases.set(match.index, { names, change: () => {
      for (const one of all) changes.push({ at: from + one.index + one[0].length - 'NSError'.length, length: 'NSError'.length, text: 'any Swift.Error' })
      if (where) wrap(from + where.index + where[0].length, colon, names, made)
      if (!isOne) insert(colon + 1, names.map(name => ` ${/\bvar\b/.test(pattern) ? 'var' : 'let'} ${name} = ${made(name)};`).join(''))
      names.forEach((name, index) => uses[index]!.forEach(at => changes.push({ at: colon + 1 + at, length: name.length, text: `(${made(name)})` })))
      if (hasOther) { insert(colon + 1, ' do {'); insert(colon + 1 + body.length, ' }') }
    } })
  }
  // A case that falls through hands its names on, and they need the same type in both. Those that don't agree stay as they are,
  // which can set the case before them apart as well.
  for (let left = -1; left !== cases.size;) {
    left = cases.size
    for (const { from, to } of falls) {
      const [own = [], next = []] = [from, to].map(at => cases.get(at)?.names), wanted = code.slice(to, upTo(code, to, ':'))
      if ([...own, ...next].every(name => own.includes(name) && next.includes(name) || !new RegExp(`\\b${name}\\b`).test(wanted))) continue
      cases.delete(from)
      cases.delete(to)
    }
  }
  for (const { change } of cases.values()) change()

  for (const match of code.matchAll(/\bas([?!])(\s+)NSError\b(?![?!.]|\s*&(?!&))/g)) {
    changes.push({ at: match.index + 3, length: match[0].length - 3, text: `${match[2]}any Swift.Error as NSError${match[1] === '?' ? '?' : ''}` })
  }
  // Of those at one place, the first one also comes first.
  for (const { at, length, text } of changes.map((one, index) => ({ ...one, index })).sort((a, b) => b.at - a.at || b.index - a.index)) source = source.slice(0, at) + text + source.slice(at + length)
  return source
}
