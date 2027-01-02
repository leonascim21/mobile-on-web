// Starts SQLite in the page itself. Expo’s own web version runs in a worker, and an app that doesn’t wait for an answer needs a
// page with special headers then. This way any host will do.
import wasm from './wasm'

const memory = new WebAssembly.Memory({ initial: 128, maximum: 32768 })
let bytes, view
const look = () => { bytes = new Uint8Array(memory.buffer); view = new DataView(memory.buffer) }
look()

const clock = (kind, _, out) => { view.setBigUint64(out, BigInt(Math.round((kind ? performance.now() : Date.now()) * 1e6)), true); return 0 }
const offset = (year, month) => new Date(year, month, 1).getTimezoneOffset()
const system = {
  memory, emscripten_date_now: () => Date.now(), emscripten_get_now: () => performance.now(), emscripten_get_heap_max: () => 2 ** 31,
  emscripten_resize_heap(size) {
    try { memory.grow(Math.ceil((Math.max(size, memory.buffer.byteLength * 1.2) - memory.buffer.byteLength) / 65536)) } catch { return 0 }
    look()
    return 1
  },
  _tzset_js() {},
  _localtime_js(time, out) {
    const date = new Date(Number(time) * 1000), year = date.getFullYear(), winter = offset(year, 0), summer = offset(year, 6), now = date.getTimezoneOffset()
    if (isNaN(date)) return 1
    const isSummer = winter !== summer && now === Math.min(winter, summer), day = Math.round((new Date(year, date.getMonth(), date.getDate()) - new Date(year, 0, 1)) / 864e5)
    for (const [index, value] of [date.getSeconds(), date.getMinutes(), date.getHours(), date.getDate(), date.getMonth(), year - 1900, date.getDay(), day, isSummer ? 1 : 0, now * -60].entries()) view.setInt32(out + index * 4, value, true)
    return 0
  },
}
// It never reaches for real files, because database.js has files of its own. Whatever it asks the system for isn’t there.
const nothing = more => new Proxy(more, { get: (all, name) => all[name] ?? (() => -52) })
const engine = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(wasm), one => one.charCodeAt(0))), {
  env: nothing(system), wasi_snapshot_preview1: nothing({ clock_time_get: clock, environ_sizes_get(count, size) { view.setInt32(count, 0, true); view.setInt32(size, 0, true); return 0 }, environ_get: () => 0 }),
}).exports
engine.__wasm_call_ctors()
export default engine

const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { ignoreBOM: true })
export const encode = text => encoder.encode(text)
export const read = (pointer, length) => bytes.subarray(pointer, pointer + length)
export const text = (pointer, length = bytes.indexOf(0, pointer) - pointer) => (pointer ? decoder.decode(read(pointer, length)) : '')
export const number = pointer => view.getInt32(pointer, true)
export const put = (pointer, value) => view.setInt32(pointer, value, true)
export const putLong = (pointer, value) => view.setBigInt64(pointer, BigInt(value), true)
export const putDouble = (pointer, value) => view.setFloat64(pointer, value, true)
export const reserve = size => engine.sqlite3_malloc(size)
export const free = pointer => engine.sqlite3_free(pointer)

/** Lends SQLite these bytes for as long as some work takes, with a 0 after them and then room for two numbers. */
export function lent(from, work) {
  const room = (from.length + 8) & ~7, pointer = reserve(room + 8)
  bytes.set(from, pointer)
  bytes.fill(0, pointer + from.length, pointer + room + 8)
  try { return work(pointer, pointer + room) } finally { free(pointer) }
}
export const lentText = (from, work) => lent(encode(from), work)

/**
 * Makes a function of ours one that SQLite can call, and gives back its number. It takes `types`: i for a number, l for a long
 * one. Most have to give a number back. The smallest WebAssembly program there is does that, one which only hands the function on.
 */
export function callable(types, work, isSilent) {
  const code = [0x60, types.length, ...[...types].map(type => (type === 'l' ? 0x7e : 0x7f)), ...isSilent ? [0] : [1, 0x7f]]
  const program = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, code.length + 1, 1, ...code, 2, 7, 1, 1, 0x65, 1, 0x66, 0, 0, 7, 5, 1, 1, 0x66, 0, 0]
  const index = engine.__indirect_function_table.grow(1)
  engine.__indirect_function_table.set(index, new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(program)), { e: { f: work } }).exports.f)
  return index
}
