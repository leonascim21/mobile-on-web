// Reads the old-style property list that Xcode uses for project.pbxproj.
export type Value = string | Value[] | { [key: string]: Value }
export type Dict = { [key: string]: Value }

export function parsePbxproj(text: string): Dict {
  let i = 0
  const fail = (what: string): never => {
    const line = text.slice(0, i).split('\n').length
    throw new Error(`project.pbxproj line ${line}: ${what}`)
  }
  const skip = () => {
    for (;;) {
      while (i < text.length && /\s/.test(text[i]!)) i++
      if (text.startsWith('//', i)) {
        const end = text.indexOf('\n', i)
        i = end < 0 ? text.length : end
      } else if (text.startsWith('/*', i)) {
        const end = text.indexOf('*/', i + 2)
        if (end < 0) fail('a comment is never closed')
        i = end + 2
      } else return
    }
  }
  const expect = (char: string) => {
    skip()
    if (text[i] !== char) fail(`expected "${char}", found "${text[i] ?? 'the end of the file'}"`)
    i++
  }
  const quoted = (): string => {
    let out = ''
    for (i++; text[i] !== '"'; i++) {
      if (i >= text.length) fail('a string is never closed')
      if (text[i] !== '\\') { out += text[i]; continue }
      const next = text[++i]!
      if (next === 'U' || next === 'u') {
        out += String.fromCharCode(parseInt(text.slice(i + 1, i + 5), 16))
        i += 4
      } else out += ({ n: '\n', t: '\t', r: '\r' } as Record<string, string>)[next] ?? next
    }
    i++
    return out
  }
  const word = (): string => {
    skip()
    if (text[i] === '"') return quoted()
    const match = /[^\s;,=(){}"]+/y
    match.lastIndex = i
    const found = match.exec(text)?.[0] ?? fail(`unexpected "${text[i] ?? 'end of the file'}"`)
    i += found.length
    return found
  }
  const value = (): Value => {
    skip()
    if (text[i] === '{') {
      i++
      const dict: Dict = Object.create(null)
      for (skip(); text[i] !== '}'; skip()) {
        const key = word()
        expect('=')
        dict[key] = value()
        expect(';')
      }
      i++
      return dict
    }
    if (text[i] === '(') {
      i++
      const list: Value[] = []
      for (skip(); text[i] !== ')'; skip()) {
        list.push(value())
        skip()
        if (text[i] === ',') i++
        else if (text[i] !== ')') fail('expected "," or ")"')
      }
      i++
      return list
    }
    return word()
  }
  const root = value()
  if (typeof root === 'string' || Array.isArray(root)) return fail('not a project')
  return root
}
