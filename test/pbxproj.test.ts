import { expect, test } from 'vitest'
import { parsePbxproj } from '../src/xcode/pbxproj.ts'

test('reads dictionaries, lists, strings and comments', () => {
  expect(parsePbxproj('// !$*UTF8*$!\n{ a /* x */ = b.swift; "c d" = (1, "two\\n\\"q\\"", ); e = { f = ""; }; }'))
    .toEqual({ a: 'b.swift', 'c d': ['1', 'two\n"q"'], e: { f: '' } })
})

test('says which line is wrong', () => {
  expect(() => parsePbxproj('{\n a = 1;\n b 2;\n}')).toThrow('line 3: expected "=", found "2"')
  expect(() => parsePbxproj('{ a = "open')).toThrow('a string is never closed')
})
