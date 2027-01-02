import { deflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
// @ts-expect-error It is plain JavaScript, for the demo.
import { change, isAt, read, unzip } from '../shims/Expo/modules/lottie-file.js'

/** A zip archive, as far as anyone reads it here. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [], list: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(text), head = Buffer.alloc(30), entry = Buffer.alloc(46)
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 26)
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(text.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42)
    parts.push(head, Buffer.from(name), data)
    list.push(entry, Buffer.from(name))
    at += head.length + name.length + data.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(list.length / 2, 10); end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...parts, ...list, end]))
}

const data = { w: 10, h: 10, assets: [{ id: 'one', p: 'a.png' }], layers: [{ nm: 'Heart', ty: 4, shapes: [{ ty: 'gr', nm: 'Group 1', it: [{ ty: 'fl', nm: 'Fill 1', c: { a: 0, k: [1, 0, 0, 1] } }] }] }, { nm: 'Title', ty: 5, t: { d: { k: [{ s: { t: 'Hi' } }] } } }] }

test('reads an animation from JSON and from an archive with its pictures', async () => {
  const archive = zip({ 'manifest.json': '{"animations":[{"id":"second"}]}', 'animations/first.json': '{}', 'animations/second.json': JSON.stringify(data), 'images/a.png': 'png' })
  expect(Object.keys(await unzip(archive))).toHaveLength(4)
  expect(await read(archive)).toEqual({ ...data, assets: [{ id: 'one', u: '', e: 1, p: `data:image/png;base64,${btoa('png')}` }] })
  expect(await read(new TextEncoder().encode('{"v":"5"}'))).toEqual({ v: '5' })
  await expect(unzip(new Uint8Array(40))).rejects.toThrow('zip')
})

test('finds what a path in an animation means', () => {
  const names = ['Heart', 'Group 1', 'Fill 1']
  expect(['Heart', 'Heart.Group 1.Fill 1', '**.Fill 1', 'Heart.*.Fill 1', '**'].map(path => isAt(path.split('.'), names))).toEqual([true, true, true, true, true])
  expect(['Group 1', 'Heart.Fill 1', 'Star', '**.Fill 2'].map(path => isAt(path.split('.'), names))).toEqual([false, false, false, false])
})

test('changes colours and words, and leaves what it was given', () => {
  const made = change(data, [{ keypath: 'Heart.**.Color', color: [0, 0.5, 1] }], [{ keypath: 'Title', text: 'Hello' }])
  expect(made.layers[0].shapes[0].it[0].c.k).toEqual([0, 0.5, 1, 1])
  expect(made.layers[1].t.d.k[0].s.t).toBe('Hello')
  expect(data.layers[1]!.t!.d.k[0]!.s.t).toBe('Hi')
})
