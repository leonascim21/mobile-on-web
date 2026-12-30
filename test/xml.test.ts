import { expect, test } from 'vitest'
import { readXML } from '../src/xml.ts'

test('reads elements, attributes, text and entities', () => {
  const root = readXML('\ufeff<?xml version="1.0"?>\n<!DOCTYPE a>\n<!-- <b> -->\n<a one="1 &amp; 2" two=\'"x"\'>x &lt; <b/> y<![CDATA[<&]]><c d="&#10;&#x1F600;"> </c></a>\n', 'a.xml')
  expect(root.name).toBe('a')
  expect([...root.attributes]).toEqual([['one', '1 & 2'], ['two', '"x"']])
  expect(root.text).toBe('x <  y<&')
  expect(root.children.map(child => child.name)).toEqual(['b', 'c'])
  expect(root.children[1]!.attributes.get('d')).toBe('\n\u{1F600}')
  expect(root.children[1]!.text).toBe(' ')
})

test.each([
  ['<a>\n<b></a>', 'x.xib:2: "</a>" closes nothing'],
  ['<a>\n<b>', 'x.xib:2: "<b>" has no end'],
  ['<a>&nope;</a>', 'x.xib:1: can\'t read "&nope;"'],
  ['<a b=c/>', 'x.xib:1: not XML'],
  ['bplist00', 'x.xib:1: text outside of the first element'],
  ['', 'x.xib:1: not one element'],
  ['<a/><b/>', 'x.xib:1: not one element'],
])('says where %j is wrong', (text, message) => {
  expect(() => readXML(text, 'x.xib')).toThrow(message)
})
