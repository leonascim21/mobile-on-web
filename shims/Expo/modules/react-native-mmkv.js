// Keeps its values in the browser's storage, each with its kind. Has what versions 2 to 4 have.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

export const Mode = { SINGLE_PROCESS: 1, MULTI_PROCESS: 2 }
// What starts with "phone/" isn't in AsyncStorage, which uses the same storage and can be cleared.
const place = id => `phone/mmkv/${id}/`
const stores = new Map()

const toText = bytes => btoa(Array.from(new Uint8Array(bytes), one => String.fromCharCode(one)).join(''))
const toBuffer = text => Uint8Array.from(atob(text), one => one.charCodeAt(0)).buffer
export const pack = value => (typeof value === 'string' ? `s${value}` : typeof value === 'number' ? `n${value}` : typeof value === 'boolean' ? `b${value ? 1 : ''}`
  : value instanceof ArrayBuffer ? `x${toText(value)}` : ArrayBuffer.isView(value) ? `x${toText(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))}` : undefined)

/** Everything with the same id is the same store. */
function storeOf(id) {
  if (!stores.has(id)) {
    const values = new Map(), { localStorage } = window
    for (const key of Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))) if (key.startsWith(place(id))) values.set(key.slice(place(id).length), localStorage.getItem(key))
    stores.set(id, { values, listeners: new Set() })
  }
  return stores.get(id)
}

export class MMKV {
  constructor({ id = 'mmkv.default', encryptionKey, readOnly = false } = {}) {
    Object.assign(this, { id, isReadOnly: readOnly, isEncrypted: !!encryptionKey })
    Object.defineProperty(this, 'store', { value: storeOf(id) })
  }
  get length() { return this.store.values.size }
  get size() { return [...this.store.values].reduce((sum, [key, value]) => sum + key.length + value.length, 0) }
  get byteSize() { return this.size }
  get name() { return 'MMKV' }
  write(key, packed) {
    if (this.isReadOnly) throw new Error('MMKV: Cannot write to a read-only instance!')
    if (packed === undefined) { this.store.values.delete(key); window.localStorage.removeItem(place(this.id) + key) }
    else { this.store.values.set(key, packed); window.localStorage.setItem(place(this.id) + key, packed) }
    for (const listener of [...this.store.listeners]) listener(key)
  }
  read(key, kind) {
    const packed = this.store.values.get(key)
    return packed?.[0] === kind ? packed.slice(1) : undefined
  }
  set(key, value) {
    if (key === '') throw new Error('Cannot set a value for an empty key!')
    const packed = pack(value)
    if (packed === undefined) throw new Error(`MMKV: Cannot set a value of type ${typeof value}!`)
    this.write(key, packed)
  }
  getString(key) { return this.read(key, 's') }
  getNumber(key) { const text = this.read(key, 'n'); return text === undefined ? undefined : Number(text) }
  getBoolean(key) { const text = this.read(key, 'b'); return text === undefined ? undefined : text === '1' }
  getBuffer(key) { const text = this.read(key, 'x'); return text === undefined ? undefined : toBuffer(text) }
  contains(key) { return this.store.values.has(key) }
  getAllKeys() { return [...this.store.values.keys()] }
  remove(key) { const had = this.contains(key); if (had) this.write(key); return had }
  delete(key) { this.remove(key) }
  clearAll() { for (const key of this.getAllKeys()) this.write(key) }
  recrypt(key) { this.isEncrypted = !!key }
  encrypt() { this.isEncrypted = true }
  decrypt() { this.isEncrypted = false }
  trim() {}
  checkContentChanged() {}
  dispose() {}
  equals(other) { return other?.store === this.store }
  importAllFrom(other) { const keys = other.getAllKeys(); for (const key of keys) this.write(key, other.store.values.get(key)); return keys.length }
  addOnValueChangedListener(listener) { this.store.listeners.add(listener); return { remove: () => this.store.listeners.delete(listener) } }
  toString() { return `MMKV (${this.id}): [${this.getAllKeys().join(', ')}]` }
  toJSON() { return { [this.id]: this.getAllKeys() } }
}

export const createMMKV = config => new MMKV(config)
export const existsMMKV = id => storeOf(id).values.size > 0
export const deleteMMKV = id => { const had = existsMMKV(id); new MMKV({ id }).clearAll(); return had }

let standard
const common = () => standard ??= new MMKV()
/** One for each of the same settings, as long as the component is there. */
export function useMMKV({ id, path, encryptionKey, ...rest } = {}) {
  const settings = JSON.stringify(rest)
  return useMemo(() => (id ? new MMKV({ id, path, encryptionKey, ...JSON.parse(settings) }) : common()), [id, path, encryptionKey, settings])
}

const hook = read => (key, instance) => {
  const store = instance ?? common(), known = useRef({})
  // The same object as long as the value is the same, or React would go on forever.
  const now = () => {
    const packed = store.store.values.get(key), { current } = known
    if (!('packed' in current) || current.packed !== packed || current.key !== key) known.current = { key, packed, value: read(store, key) }
    return known.current.value
  }
  const value = useSyncExternalStore(useCallback(tell => store.addOnValueChangedListener(changed => { if (changed === key) tell() }).remove, [store, key]), now)
  const set = useCallback(next => {
    const to = typeof next === 'function' ? next(read(store, key)) : next
    if (to === undefined || to === null) store.remove(key)
    else store.set(key, to)
  }, [store, key])
  return [value, set]
}
export const useMMKVString = hook((store, key) => store.getString(key))
export const useMMKVNumber = hook((store, key) => store.getNumber(key))
export const useMMKVBoolean = hook((store, key) => store.getBoolean(key))
export const useMMKVBuffer = hook((store, key) => store.getBuffer(key))
export function useMMKVObject(key, instance) {
  const [json, setJson] = useMMKVString(key, instance)
  const value = useMemo(() => (json === undefined ? undefined : JSON.parse(json)), [json])
  const set = useCallback(next => setJson(before => {
    const to = typeof next === 'function' ? next(before === undefined ? undefined : JSON.parse(before)) : next
    return to === undefined || to === null ? undefined : JSON.stringify(to)
  }), [setJson])
  return [value, set]
}
export function useMMKVListener(listener, instance) {
  const latest = useRef(listener), store = instance ?? common()
  latest.current = listener
  useEffect(() => { const { remove } = store.addOnValueChangedListener(key => latest.current(key)); return remove }, [store])
}
export function useMMKVKeys(instance) {
  const store = instance ?? common(), [keys, set] = useState(() => store.getAllKeys())
  useEffect(() => { set(store.getAllKeys()); const { remove } = store.addOnValueChangedListener(() => set(store.getAllKeys())); return () => { remove() } }, [store])
  return keys
}
