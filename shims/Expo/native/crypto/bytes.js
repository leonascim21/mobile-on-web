// Bytes, in all the ways that cryptography writes them.
/** The browser's own. An app can put a package for cryptography in its place later, which would end up here again. */
export const web = globalThis.crypto
export const utf8 = text => new TextEncoder().encode(text)
export const textOf = bytes => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
export const view = data => (data instanceof Uint8Array ? data : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data))
/** The bytes in a buffer of their own, as native code gives them. */
export const own = bytes => (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer)
export const join = (...all) => { const made = new Uint8Array(all.reduce((sum, one) => sum + one.length, 0)); let at = 0; for (const one of all) { made.set(one, at); at += one.length } return made }
export const same = (a, b) => a.length === b.length && a.reduce((other, byte, index) => other | (byte ^ b[index]), 0) === 0
export const random = size => { const bytes = new Uint8Array(size); for (let at = 0; at < size; at += 65536) web.getRandomValues(bytes.subarray(at, at + 65536)); return bytes }

export const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
/** Like native code it stops at the first thing that isn't hex. */
export const fromHex = text => Uint8Array.from((/^(?:[\da-f]{2})*/i.exec(text)[0].match(/../g) ?? []), pair => Number.parseInt(pair, 16))
export const binary = bytes => { let text = ''; for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192)); return text }
export const fromBinary = text => Uint8Array.from(text, letter => letter.charCodeAt(0))
export const base64 = bytes => btoa(binary(bytes))
export const base64url = bytes => base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
export const fromBase64 = text => { const clean = String(text).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z\d+/]/g, ''); return fromBinary(atob(clean.length % 4 === 1 ? clean.slice(0, -1) : clean)) }

export const toNumber = bytes => (bytes.length ? BigInt(`0x${hex(bytes)}`) : 0n)
/** A number as bytes, as many as it needs or as told. */
export function fromNumber(value, size) {
  const text = value.toString(16), bytes = fromHex(text.length % 2 ? `0${text}` : text)
  if (size === undefined || bytes.length === size) return bytes
  if (bytes.length > size) return bytes.subarray(bytes.length - size)
  const made = new Uint8Array(size)
  made.set(bytes, size - bytes.length)
  return made
}
