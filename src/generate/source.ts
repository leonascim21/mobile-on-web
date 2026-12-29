import { blank } from '../swift.ts'

/**
 * An app's Swift file as an iPhone would compile it. The web SDK says no to every `os(...)`, so
 * without this an app would build its Mac or fallback code. Lines and columns stay where they are
 * for the compiler's messages, apart from what follows a change on the same line.
 *
 * The rules are those of swiftui-web's scripts/ios-conditions.py, plus the simulator: code an app
 * keeps for the simulator is there because the hardware is missing, which is true here as well.
 */
export function asOnPhone(original: string): string {
  const source = withoutObjectiveC(original)
  const masked = blank(source).split('\n'), hasDarwin = masked.some(line => /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s+(?:\w+\s+)?Darwin\b/.test(line))
  const result = source.split('\n').map((line, index) => {
    const code = masked[index]!
    if (/^\s*#\s*(?:if|elseif)\b/.test(code)) {
      const rules: [RegExp, string][] = [[/\bos\(\s*iOS\s*\)|\btargetEnvironment\(\s*simulator\s*\)/g, 'true']]
      // Asked for what came with Xcode 27: the browser's frameworks are those of iOS 26.
      rules.push([/\bcompiler\(\s*>=\s*6\.(?:[4-9]|\d\d)[\d.]*\s*\)/g, 'false'], [/\bcompiler\(\s*<\s*6\.(?:[4-9]|\d\d)[\d.]*\s*\)/g, 'true'])
      // This guard is about another Foundation than the one here, which has what it hides.
      if (/\bcanImport\(\s*Foundation\s*\)|\bFoundationNetworking\b/.test(code)) rules.push([/\bos\(\s*WASI\s*\)/g, 'false'])
      return replaceCode(line, code, rules)
    }
    // An iPhone has Foundation whole.
    return replaceCode(line, code, /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s/.test(code)
      // The browser's modules have no modules inside them: what is in Apple's is in the whole.
      ? [[/\bFoundation(?:Essentials|Internationalization)\b/g, 'Foundation'], [/(?<=\bimport\s+\w+)\.[\w.]+/g, '']]
      : [[/\bFoundation(?:Essentials|Internationalization)\.(?=[A-Za-z_])/g, 'Foundation.'],
        // The C library's name, as in `Darwin.open(…)`: Foundation brings it, so a file may not import it by name.
        ...(hasDarwin ? [] : [[/(?<![.\w])Darwin\.(?=[a-z_])/g, 'Foundation.'] as [RegExp, string]]),
        // `Double(1 << 53)` counts in `Int`, which has 32 bits in a browser: it would quietly be zero.
        [/\b\d+(?=\s*<<\s*(?:3[1-9]|[45]\d|6[0-3])\s*(?:\)\s*)?(?:[-+]\s*\d+\s*)?\))(?<=\b(?:Double|Float|CGFloat|TimeInterval|U?Int64)\(\s*(?:\(\s*)?\d+)/g, 'Int64($&)']])
  }).join('\n')
  // SwiftUI and UIKit bring Foundation on an iPhone. Here Swift turns an error into an `NSError` only when it is imported by
  // name, and the C library is found through that name as well. An import may stand last, where no line moves.
  const needsFoundation = masked.some(line => /\bas[?!]?\s+NSError\b|(?<![.\w])Foundation\./.test(line) || !hasDarwin && /(?<![.\w])Darwin\.(?=[a-z_])/.test(line))
  return needsFoundation && !masked.some(line => /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s+Foundation\b/.test(line)) ? `${result}\nimport Foundation\n` : result
}

/**
 * The web SDK has no Objective-C runtime. An app mostly needs it to hand UIKit a method, and Swift
 * can do that itself: `#selector(tapped(_:))` becomes `Selector("tapped:", Pad.tapped(_:))`, which
 * the browser's UIKit calls. Anything else that needs the runtime stays, for the compiler to refuse.
 */
export function withoutObjectiveC(source: string): string {
  if (!/@objc|#selector|@IB|#keyPath/.test(source)) return source
  const code = blank(source)
  const changes: { at: number, length: number, text: string }[] = []
  for (const match of code.matchAll(/@objc(?:Members)?\b(?:[ \t]*\([\w:]*\))?|@IB(?:Action|Inspectable|Designable)\b/g)) {
    // An optional requirement only exists in Objective-C.
    if (/^\s*(?:\w+\s+)*(?:protocol|optional)\b/.test(code.slice(match.index + match[0].length))) continue
    changes.push({ at: match.index, length: match[0].length, text: ' '.repeat(match[0].length) })
  }
  for (const match of code.matchAll(/#selector\(\s*(?:self\.)?((?:\w+\.)*)(\w+)(\([\w:]*\))?\s*\)/g)) {
    const [all, path, name, labels = ''] = match as unknown as [string, string, string, string | undefined]
    const owner = path || `${typeAround(code, match.index)}.`
    if (owner === '.') continue
    changes.push({ at: match.index, length: all.length, text: `Selector("${selectorName(name, labels)}", ${owner}${name}${labels})` })
  }
  // `#keyPath(CALayer.isHidden)` is only a text: the names after the type.
  for (const match of code.matchAll(/#keyPath\(\s*([\w.\s]+?)\s*\)/g)) {
    const names = match[1]!.split('.').map(name => name.trim()), first = names.findIndex(name => !/^(?:[A-Z]|self$)/.test(name))
    if (first < 0) continue
    // Apple's own classes have `isHidden` as `hidden` in Objective-C.
    const path = names.slice(first).map(name => (/^(?:CA|UI)[A-Z]/.test(names[0]!) ? name.replace(/^is([A-Z])/, (_, letter: string) => letter.toLowerCase()) : name)).join('.')
    changes.push({ at: match.index, length: match[0].length, text: JSON.stringify(path) })
  }
  for (const { at, length, text } of changes.sort((a, b) => b.at - a.at)) source = source.slice(0, at) + text + source.slice(at + length)
  return source
}

/** `move(_:with:)` as Objective-C writes it: `move:with:`. */
function selectorName(name: string, labels: string): string {
  const [first, ...rest] = labels.slice(1, -1).split(':').slice(0, -1)
  if (first === undefined) return name
  const start = first === '_' ? '' : /^(?:with|for|by|at|in|on|to|from)/.test(first) ? first[0]!.toUpperCase() + first.slice(1) : `With${first[0]!.toUpperCase()}${first.slice(1)}`
  return `${name}${start}:${rest.map(label => `${label === '_' ? '' : label}:`).join('')}`
}

/** The type a place in blanked code belongs to. */
function typeAround(code: string, at: number): string | undefined {
  const open: (string | undefined)[] = []
  let from = 0
  for (const match of code.slice(0, at).matchAll(/[{}]/g)) {
    if (match[0] === '}') open.pop()
    else open.push(/\b(?:class|struct|enum|actor|extension)\s+(?!func\b|var\b|let\b)([\w.]+)[^;{}]*$/.exec(code.slice(from, match.index))?.[1])
    from = match.index + 1
  }
  return open.findLast(name => name)
}

/** Replaces in a line only what is code. */
function replaceCode(line: string, code: string, rules: [RegExp, string][]): string {
  const changes = rules.flatMap(([pattern, text]) => [...code.matchAll(pattern)].map(match => ({ at: match.index, length: match[0].length, text })))
  for (const { at, length, text } of changes.sort((a, b) => b.at - a.at)) line = line.slice(0, at) + text.replace('$&', line.slice(at, at + length)) + line.slice(at + length)
  return line
}
