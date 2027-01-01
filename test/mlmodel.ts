/** Writes the bytes of small Core ML models, as the format of Protocol Buffers has them. */
type Part = Buffer
const varint = (value: number): Part => {
  const bytes: number[] = []
  let left = BigInt.asUintN(64, BigInt(value))
  do { bytes.push(Number(left & 127n) | (left > 127n ? 128 : 0)); left >>= 7n } while (left)
  return Buffer.from(bytes)
}
export const field = (number: number, value: number | string | Part[]): Part => {
  if (typeof value === 'number') return Buffer.concat([varint(number << 3), varint(value)])
  const bytes = typeof value === 'string' ? Buffer.from(value) : Buffer.concat(value)
  return Buffer.concat([varint(number << 3 | 2), varint(bytes.length), bytes])
}
export const packed = (number: number, values: number[]) => field(number, values.map(varint))
const feature = (type: Part, name: string, text = '', optional = false) => [field(1, name), ...text ? [field(2, text)] : [], field(3, [type, ...optional ? [field(1000, 1)] : []])]

export const int64 = field(1, []), double = field(2, []), string = field(3, []), byString = field(6, [field(2, [])]), byNumber = field(6, [field(1, [])])
export const image = (width: number, height: number, space = 20, ...more: Part[]) => field(4, [field(1, width), field(2, height), field(3, space), ...more])
export const array = (shape: number[], type: number, ...more: Part[]) => field(5, [packed(1, shape), field(2, type), ...more])
export const strings = field(7, [field(3, []), field(101, [field(1, 0), field(2, -1)])]), numbers = field(7, [field(1, []), field(101, [field(1, 2), field(2, 5)])])
export const state = (shape: number[]) => field(8, [field(1, [packed(1, shape), field(2, 65552)])])

type Named = [type: Part, name: string, text?: string, optional?: boolean]
interface About { version?: number, inputs: Named[], outputs: Named[], states?: Named[], training?: Named[], predicted?: string, probabilities?: string, about?: Part[], more?: Part[] }
export const model = ({ version = 4, inputs, outputs, states = [], training = [], predicted, probabilities, about = [], more = [] }: About): Buffer => Buffer.concat([
  field(1, version),
  field(2, [
    ...inputs.map(one => field(1, feature(...one))), ...outputs.map(one => field(10, feature(...one))), ...states.map(one => field(13, feature(...one))), ...training.map(one => field(50, feature(...one))),
    ...predicted ? [field(11, predicted)] : [], ...probabilities ? [field(12, probabilities)] : [], ...about.length ? [field(100, about)] : [],
  ]),
  ...more,
])
