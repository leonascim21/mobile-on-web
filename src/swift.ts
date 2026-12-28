/** Swift source with comments and the contents of strings blanked out. Every line and column stays where it was. */
export function blank(source: string): string {
  const out = source.split('')
  const wipe = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '
  }
  let i = 0
  const comment = (): boolean => {
    const start = i
    if (source.startsWith('//', i)) {
      const end = source.indexOf('\n', i)
      i = end < 0 ? source.length : end
    } else if (source.startsWith('/*', i)) {
      let depth = 0
      do {
        if (source.startsWith('/*', i)) { depth++; i += 2 }
        else if (source.startsWith('*/', i)) { depth--; i += 2 }
        else i++
      } while (depth && i < source.length)
    } else return false
    wipe(start, Math.min(i, source.length))
    return true
  }
  const string = (): boolean => {
    const open = /(#*)("""|")/y
    open.lastIndex = i
    const match = open.exec(source)
    if (!match) return false
    const [all, hashes, quote] = match as unknown as [string, string, string]
    i += all.length
    let from = i
    while (i < source.length) {
      if (source.startsWith(quote + hashes, i)) {
        wipe(from, i)
        i += quote.length + hashes.length
        return true
      }
      if (source.startsWith(`\\${hashes}(`, i)) {
        // Interpolated code is code.
        wipe(from, i)
        i += hashes.length + 2
        code(')')
        from = i
      } else if (source.startsWith(`\\${hashes}`, i)) i += hashes.length + 2
      else if (quote === '"' && source[i] === '\n') break
      else i++
    }
    wipe(from, i)
    return true
  }
  function code(until?: string) {
    let depth = 0
    while (i < source.length) {
      if (comment() || string()) continue
      const char = source[i++]
      if (char === '(') depth++
      else if (char === ')' && until && depth-- === 0) return
    }
  }
  code()
  return out.join('')
}

const importLine = /^\s*(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:public|package|internal|fileprivate|private)\s+)?import\s+(?:(?:struct|class|enum|protocol|func|var|let|typealias)\s+)?(\w+)/

/** The module a line of blanked code imports. */
export const importedModule = (code: string): string | undefined => importLine.exec(code)?.[1]
