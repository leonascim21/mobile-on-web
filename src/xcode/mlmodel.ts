import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, extname, join, resolve, sep } from 'node:path'
import { isWithin } from '../paths.ts'

export interface Feature {
  name: string
  type: 'int64' | 'double' | 'string' | 'image' | 'multiArray' | 'dictionary' | 'sequence' | 'state'
  text?: string
  optional?: true
  /** The size of each axis, or the width and height of a picture. */
  shape?: number[]
  /** The type of the scalars, as `MLMultiArrayDataType` numbers them. */
  data?: number
  /** The only shapes it can have. */
  shapes?: number[][]
  /** The smallest and biggest size of each axis, or of a list. -1 stands for no end. */
  ranges?: number[][]
  /** How many bits a pixel of a grey picture has. */
  gray?: 8 | 16
  /** The type of a dictionary's keys or of what a list has. */
  of?: 'int64' | 'string'
}

/** What a Core ML model says about itself, which is all that is read of it. The Swift stand-in reads the same. */
export interface MLModelFile {
  name: string
  version: number
  inputs: Feature[]
  outputs: Feature[]
  states?: Feature[]
  training?: Feature[]
  predicted?: string
  probabilities?: string
  labels?: string[]
  numbers?: number[]
  updatable?: true
  metadata?: Record<string, string>
  own?: Record<string, string>
}

/** A message in the format of Protocol Buffers: numbers and bytes by the number of their field. */
class Message {
  readonly fields = new Map<number, (bigint | Buffer)[]>()

  constructor(bytes: Buffer) {
    let at = 0
    const number = () => {
      let value = 0n
      for (let shift = 0n; shift < 70n; shift += 7n) {
        const byte = bytes[at++]
        if (byte === undefined) break
        value |= BigInt(byte & 127) << shift
        if (byte < 128) return BigInt.asIntN(64, value)
      }
      throw new Error('it isn’t a Core ML model, or it is damaged')
    }
    const take = (size: number) => {
      if (size < 0 || at + size > bytes.length) throw new Error('it isn’t a Core ML model, or it is damaged')
      return bytes.subarray(at, at += size)
    }
    while (at < bytes.length) {
      const tag = Number(number()), kind = tag & 7, value = kind === 0 ? number() : take(kind === 2 ? Number(number()) : kind === 1 ? 8 : kind === 5 ? 4 : -1)
      const field = tag >>> 3, known = this.fields.get(field)
      if (known) known.push(value)
      else this.fields.set(field, [value])
    }
  }

  private bytes(field: number): Buffer[] { return (this.fields.get(field) ?? []).filter(one => typeof one !== 'bigint') }
  has(field: number) { return this.fields.has(field) }
  all(field: number): Message[] { return this.bytes(field).map(one => new Message(one)) }
  one(field: number): Message | undefined { return this.all(field).at(-1) }
  texts(field: number): string[] { return this.bytes(field).map(one => one.toString()) }
  text(field: number): string | undefined { return this.texts(field).at(-1) || undefined }
  /** A list of numbers is either one after the other in some bytes, or a field for each. */
  numbers(field: number): number[] {
    return (this.fields.get(field) ?? []).flatMap(one => typeof one === 'bigint' ? [Number(one)] : packed(one))
  }
  number(field: number): number { return this.numbers(field).at(-1) ?? 0 }
  map(field: number): Record<string, string> { return Object.fromEntries(this.all(field).map(one => [one.text(1) ?? '', one.text(2) ?? ''])) }
}
function packed(bytes: Buffer): number[] {
  const found: number[] = []
  let value = 0n, shift = 0n
  for (const byte of bytes) {
    // No number takes more than ten bytes.
    if (shift >= 70n) throw new Error('it isn’t a Core ML model, or it is damaged')
    value |= BigInt(byte & 127) << shift
    shift += 7n
    if (byte < 128) { found.push(Number(BigInt.asIntN(64, value))); value = shift = 0n }
  }
  return found
}

/** The smallest and biggest size. The format has a negative number for no end. */
const rangeOf = (range: Message | undefined): number[] => [range?.number(1) ?? 0, range ? Math.max(range.number(2), -1) : -1]

function arrayOf(array: Message): Partial<Feature> {
  const shapes = array.one(21)?.all(1).map(one => one.numbers(1)), ranges = array.one(31)?.all(1).map(rangeOf), shape = array.numbers(1)
  return { shape: shape.length ? shape : shapes?.[0] ?? ranges?.map(([least]) => least!) ?? [], data: array.number(2), ...(shapes ? { shapes } : {}), ...(ranges ? { ranges } : {}) }
}

function featureOf(message: Message): Feature {
  const name = message.text(1) ?? '', type = message.one(3), text = message.text(2)
  const typed = (): Pick<Feature, 'type'> & Partial<Feature> => {
    if (type?.has(1)) return { type: 'int64' }
    if (type?.has(2)) return { type: 'double' }
    if (type?.has(3)) return { type: 'string' }
    const image = type?.one(4), array = type?.one(5), dictionary = type?.one(6), sequence = type?.one(7), state = type?.one(8)
    if (image) {
      const shapes = image.one(21)?.all(1).map(one => [one.number(1), one.number(2)]), limits = image.one(31), space = image.number(3)
      return { type: 'image', shape: [image.number(1), image.number(2)], ...(space === 10 ? { gray: 8 } : space === 40 ? { gray: 16 } : {}), ...(shapes ? { shapes } : {}), ...(limits ? { ranges: [rangeOf(limits.one(1)), rangeOf(limits.one(2))] } : {}) }
    }
    if (array) return { type: 'multiArray', ...arrayOf(array) }
    if (dictionary) return { type: 'dictionary', of: dictionary.has(1) ? 'int64' : 'string' }
    if (sequence) return { type: 'sequence', of: sequence.has(1) ? 'int64' : 'string', ranges: [rangeOf(sequence.one(101))] }
    if (state) return { type: 'state', ...arrayOf(state.one(1) ?? new Message(Buffer.alloc(0))) }
    throw new Error(`“${name}” has a type that isn’t known`)
  }
  return { name, ...typed(), ...(text ? { text } : {}), ...(type?.number(1000) ? { optional: true as const } : {}) }
}

/** The names of what a classifier can say, which are in the classifier itself or in the last part of a pipeline. */
function labelsOf(model: Message): Pick<MLModelFile, 'labels' | 'numbers'> {
  const parts = (model.one(200)?.one(1) ?? model.one(202))?.all(1)
  if (parts?.length) return parts.map(labelsOf).findLast(one => one.labels || one.numbers) ?? {}
  for (const field of [400, 401, 402, 403, 404]) {
    const classifier = model.one(field), labels = classifier?.one(100), numbers = classifier?.one(101)
    if (labels) return { labels: labels.texts(1) }
    if (numbers) return { numbers: numbers.numbers(1) }
  }
  return {}
}

/** Reads what an `.mlmodel` file or an `.mlpackage` folder says about its model. Nothing of it is from outside of `whole`, the folder of a package or pod. */
export function readMLModel(path: string, whole?: string): MLModelFile {
  const read = (file: string) => { if (whole && !isWithin(file, whole)) throw new Error('it leads to a file that isn’t its own'); return readFileSync(file) }
  let file = path
  if (extname(path) === '.mlpackage') {
    const manifest = join(path, 'Manifest.json')
    if (!existsSync(manifest)) throw new Error('it has no Manifest.json')
    const text = read(manifest).toString()
    let place: unknown
    try {
      const { rootModelIdentifier, itemInfoEntries } = JSON.parse(text)
      place = itemInfoEntries[rootModelIdentifier].path
    } catch { throw new Error('its Manifest.json names no model') }
    file = resolve(path, 'Data', String(place))
    if (!file.startsWith(resolve(path) + sep)) throw new Error('its Manifest.json names a file outside of it')
  }
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error('the file isn’t there')
  const bytes = read(file)
  if (bytes.subarray(0, 100).toString().startsWith('version https://git-lfs')) throw new Error('only a note from Git LFS is there. Get the file with “git lfs pull”')
  const model = new Message(bytes), about = model.one(2)
  if (!about || !model.number(1)) throw new Error('it isn’t a Core ML model, or it is damaged')
  // A model with several functions has its inputs and outputs in them.
  const functions = about.all(20), main = functions.find(one => one.text(1) === about.text(21)) ?? functions[0]
  const at = main ? { from: main, inputs: 2, outputs: 3, predicted: 4, probabilities: 5, states: 6 } : { from: about, inputs: 1, outputs: 10, predicted: 11, probabilities: 12, states: 13 }
  const features = (from: Message, field: number) => from.all(field).map(featureOf)
  const states = features(at.from, at.states), training = features(about, 50), metadata = about.one(100), own = metadata?.map(100)
  const predicted = at.from.text(at.predicted), probabilities = at.from.text(at.probabilities)
  const said = Object.fromEntries([['description', 1], ['version', 2], ['author', 3], ['license', 4]].flatMap(([name, field]) => { const text = metadata?.text(field as number); return text ? [[name, text]] : [] }))
  return {
    name: basename(path, extname(path)), version: model.number(1), inputs: features(at.from, at.inputs), outputs: features(at.from, at.outputs),
    ...(states.length ? { states } : {}), ...(training.length ? { training } : {}), ...(predicted ? { predicted } : {}), ...(probabilities ? { probabilities } : {}),
    ...labelsOf(model), ...(model.number(10) ? { updatable: true as const } : {}), ...(Object.keys(said).length ? { metadata: said } : {}), ...(own && Object.keys(own).length ? { own } : {}),
  }
}
