import { expect, test } from 'vitest'
import { blank } from '../src/swift.ts'

test('keeps code and the shape of the file', () => {
  const source = 'let a = 1 // import Foo\n/* import /* nested */ Bar\n*/ let b = 2'
  const out = blank(source)
  expect(out.length).toBe(source.length)
  expect(out.split('\n').map(line => line.trim())).toEqual(['let a = 1', '', 'let b = 2'])
})

test('blanks strings but keeps the code inside them', () => {
  const out = blank(String.raw`f("import X \(call("deep \(inner)")) end", #"raw \(no) \#(yes)"#)`)
  for (const kept of ['call', 'inner', 'yes']) expect(out).toContain(kept)
  for (const gone of ['import', 'deep', 'end', 'raw', 'no']) expect(out).not.toMatch(new RegExp(`\\b${gone}\\b`))
})

test('multi-line strings and escaped quotes', () => {
  expect(blank('"""\nimport X "quoted"\n"""; code').replace(/\s+/g, ' ')).toBe('""" """; code')
  expect(blank(String.raw`"a\"b"; code`)).toMatch(/; code$/)
})
