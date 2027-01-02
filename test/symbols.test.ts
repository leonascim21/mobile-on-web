import { readFileSync, readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { symbolModule, symbolsIn, type SymbolTable } from '../src/expo/symbols.ts'

const table: SymbolTable = {
  icons: { star: ['1 1 23 23', 'M1 1', ''], heart: ['1 2 23 22', 'M2 2', ''], x: ['5 5 19 19', 'M3 3', ''] },
  symbols: { 'star': 'star|0', 'star.fill': 'star|1', 'star.circle': 'star|0', 'heart': 'heart|0', 'heart.slash': 'heart|0', 'xmark': 'x|0' },
}

test('finds the names of symbols in code', () => {
  expect(symbolsIn([`<SymbolView name="star" />`, `const other = { toString: 'toString' }`], table)).toEqual(['star', 'star.fill', 'xmark'])
})

test('names that code puts together have all that they can end with', () => {
  expect(symbolsIn(["const name = `${chosen}.circle`", `['star', "heart"]`, "name + '.slash'"], table)).toEqual(['heart', 'heart.slash', 'star', 'star.circle', 'star.fill', 'xmark'])
})

test('a demo only gets the icons it uses', () => {
  expect(symbolModule(['star', 'star.fill'], table)).toBe('export const symbols = {"star":"star|0","star.fill":"star|1"}\nexport const icons = {"star":["1 1 23 23","M1 1",""]}\n')
})

test('every demo has the icons that our own controls draw', () => {
  const folder = new URL('../shims/Expo/', import.meta.url), real = JSON.parse(readFileSync(new URL('symbols/table.json', folder), 'utf8')) as SymbolTable
  const code = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(name => /\.js$/.test(name) && !name.includes('wasm')).map(name => readFileSync(new URL(name, folder), 'utf8')).join('\n')
  const drawn = [...code.matchAll(/<Icon name=(?:"([^"]+)"|\{[^}?]+\? '([^']+)' : '([^']+)'\})/g)].flatMap(([, ...names]) => names.filter(Boolean))
  expect(drawn.length).toBeGreaterThan(10)
  expect(drawn.filter(name => !symbolsIn([], real).includes(name))).toEqual([])
})
