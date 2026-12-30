/** One element of an XML file. `text` is all the text directly inside it, with its spaces kept. */
export interface Element {
  name: string
  attributes: Map<string, string>
  children: Element[]
  text: string
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** Reads the XML that Xcode writes. Anything it can't read is an error with the file's name and line. */
export function readXML(text: string, file: string): Element {
  const root: Element = { name: '', attributes: new Map(), children: [], text: '' }
  const open = [root]
  const fail = (at: number, why: string) => new Error(`${file}:${text.slice(0, at).split('\n').length}: ${why}`)
  const plain = (raw: string, at: number) =>
    raw.replaceAll(/&([^;&\s]*);?/g, (whole, name: string) => {
      const number = /^#x([0-9a-f]+)$/i.exec(name)?.[1]
      const code = number ? parseInt(number, 16) : /^#\d+$/.test(name) ? Number(name.slice(1)) : undefined
      const found = code === undefined ? (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : undefined) : code <= 0x10ffff ? String.fromCodePoint(code) : undefined
      if (found === undefined || !whole.endsWith(';')) throw fail(at, `can't read "${whole}"`)
      return found
    })

  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0
  while (at < text.length) {
    const parent = open.at(-1)!
    const next = text.indexOf('<', at)
    const end = next < 0 ? text.length : next
    const between = plain(text.slice(at, end), at)
    if (parent === root && between.trim()) throw fail(at, 'text outside of the first element')
    parent.text += between
    if (next < 0) break
    at = next

    const special = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>'], ['<!', '>']].find(([start]) => text.startsWith(start!, at))
    if (special) {
      const [start, stop] = special as [string, string]
      const close = text.indexOf(stop, at + start.length)
      if (close < 0) throw fail(at, `"${start}" has no "${stop}"`)
      if (start === '<![CDATA[') parent.text += text.slice(at + start.length, close)
      at = close + stop.length
      continue
    }

    const tag = /<(\/?)([^\s<>/=]+)((?:\s+[^\s<>/=]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y
    tag.lastIndex = at
    const match = tag.exec(text)
    if (!match) throw fail(at, 'not XML')
    const [whole, closing, name, inside, empty] = match as unknown as [string, string, string, string, string]
    if (closing) {
      if (parent === root || parent.name !== name) throw fail(at, `"</${name}>" closes nothing`)
      open.pop()
    } else {
      const element: Element = { name, attributes: new Map(), children: [], text: '' }
      for (const [, key, double, single] of inside.matchAll(/([^\s<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) element.attributes.set(key!, plain(double ?? single!, at))
      parent.children.push(element)
      if (!empty) open.push(element)
    }
    at += whole.length
  }
  if (open.length > 1) throw fail(text.length, `"<${open.at(-1)!.name}>" has no end`)
  if (root.children.length !== 1) throw fail(text.length, 'not one element')
  return root.children[0]!
}
