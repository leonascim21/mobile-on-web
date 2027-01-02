/** iOS writes the two numbers of a signature with their lengths, and browsers write them plain. */
const number = plain => { const from = plain.findIndex(one => one), cut = [...plain.slice(from < 0 ? plain.length - 1 : from)], all = cut[0] > 127 ? [0, ...cut] : cut; return [2, all.length, ...all] }
export const toDER = plain => { const both = [...number(plain.slice(0, 32)), ...number(plain.slice(32))]; return new Uint8Array([48, both.length, ...both]) }
export function fromDER(bytes) {
  const plain = new Uint8Array(64), first = bytes[3], parts = [bytes.slice(4, 4 + first), bytes.slice(6 + first, 6 + first + bytes[5 + first])]
  parts.forEach((part, index) => { const cut = part.slice(Math.max(0, part.length - 32)); plain.set(cut, 32 * (index + 1) - cut.length) })
  return plain
}
