export interface Problem { file: string, line: number, column: number, message: string }

const crash = 'the Swift compiler crashes on this, most likely because something in it has no browser version'

const overflow = /^(integer literal '-?\w+' overflows when stored into '(?:Swift\.)?U?Int')$/

/**
 * The compiler's errors, with places in the app instead of in the copy that was compiled:
 * `<package>/Sources/<Module>/App/Home.swift` is `App/Home.swift` in the project.
 */
export function problemsIn(output: string): Problem[] {
  const found = new Map<string, Problem>()
  for (const line of output.replace(/\u001b\[[\d;]*m/g, '').split('\n')) {
    const match = /^(\/.*?\.swift):(\d+):(\d+): error: (.+)$/.exec(line.trim())
      // Where the compiler was when it crashed, which it sometimes does on code it can't make sense of.
      ?? /^\d+\.\s+While type-checking.*?(?:at |\[)(\/.*?\.swift):(\d+):(\d+)/.exec(line.trim())
    if (!match) continue
    const [, path, row, column, message = crash] = match
    const file = /\/package\/Sources\/[^/]+\/(.+)$/.exec(path!)?.[1]?.replaceAll('_up/', '../') ?? path!
    // The compiler can end a message with the kind of error it is, linked for a terminal.
    const text = message!.replace(/\u001b\]8;[^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '').trim()
      .replace(overflow, '$1: in a browser an Int has 32 bits, not 64. Int64 holds this')
    found.set(`${file}:${row}:${column}:${text}`, { file, line: Number(row), column: Number(column), message: text })
  }
  // Only the innermost of the places around a crash: a crash lists them from the outside in.
  const crashes = [...found].filter(([, one]) => one.message === crash).map(([key]) => key)
  for (const key of crashes.slice(0, -1)) found.delete(key)
  return [...found.values()].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column))
}

export function explain(output: string): string {
  const problems = problemsIn(output)
  if (problems.length) {
    const shown = problems.slice(0, 20).map(one => `  ${one.file}:${one.line}:${one.column}\n    ${one.message}`)
    if (problems.length > 20) shown.push(`  and ${problems.length - 20} more`)
    return [
      'The app doesn’t compile for the browser:', ...shown, '',
      'If the app builds in Xcode, these are most likely parts of Apple’s frameworks with no browser version yet.',
      'You can swap a file for a simpler one under "overrides" in mobile-on-web.json.',
    ].join('\n')
  }
  const symbols = [...new Set([...output.matchAll(/undefined symbol: (.+)/g)].map(match => match[1]!.trim()))]
  if (symbols.length) return `The app uses C functions a browser doesn’t have: ${symbols.join(', ')}`
  return `The build failed:\n${output.trim().split('\n').filter(line => !/^\[\d+ ?\/ ?\d+\]/.test(line)).slice(-15).join('\n')}`
}
