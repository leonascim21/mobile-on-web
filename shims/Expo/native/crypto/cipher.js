// Ciphers by OpenSSL's names. They take data piece by piece, and each piece gives what is ready of the answer.
import { join, same } from './bytes'
import { chacha20, ghash, poly1305, unsafe, xchacha20poly1305, xsalsa20, xsalsa20poly1305 } from './noble/ciphers'

const block = 16
/** One block at a time, with a key of 16, 24 or 32 bytes. */
function aes(key) {
  const forth = unsafe.expandKeyLE(key)
  let back
  const words = (run, keys, from) => {
    const input = new DataView(from.buffer, from.byteOffset, block), made = new Uint8Array(block), output = new DataView(made.buffer)
    const { s0, s1, s2, s3 } = run(keys, input.getUint32(0, true), input.getUint32(4, true), input.getUint32(8, true), input.getUint32(12, true))
    ;[s0, s1, s2, s3].forEach((word, index) => output.setUint32(index * 4, word, true))
    return made
  }
  return { encrypt: from => words(unsafe.encrypt, forth, from), decrypt: from => words(unsafe.decrypt, back ??= unsafe.expandKeyDecLE(key), from) }
}
const mix = (a, b) => { const made = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) made[i] = a[i] ^ b[i]; return made }
/** Counts the last `bytes` bytes of a block up by one. */
const count = (counter, bytes = block) => { for (let i = block - 1; i >= block - bytes; i--) if (++counter[i] & 255) break }

/** Data as a stream of bytes, where `next` gives the following 16 to mix in. */
function stream(next) {
  let keys, used = block
  return data => {
    const made = new Uint8Array(data.length)
    for (let i = 0; i < data.length; i++) { if (used === block) { keys = next(); used = 0 } made[i] = data[i] ^ keys[used++] }
    return made
  }
}
/** Whole blocks. The last one is filled up, unless the app says that there is nothing to fill. */
function blocks(isForth, work) {
  let rest = new Uint8Array(), isPadded = true
  return {
    padding(isOn) { isPadded = isOn },
    update(data) {
      const all = join(rest, data), keep = !isForth && isPadded ? 1 : 0, whole = Math.max(0, Math.floor((all.length - keep) / block)) * block, made = new Uint8Array(whole)
      for (let at = 0; at < whole; at += block) made.set(work(all.subarray(at, at + block)), at)
      rest = all.slice(whole)
      return made
    },
    final() {
      if (isForth) {
        if (!isPadded) { if (rest.length) throw new Error('wrong final block length'); return rest }
        const size = block - rest.length
        return work(join(rest, new Uint8Array(size).fill(size)))
      }
      if (!isPadded && !rest.length) return rest
      if (rest.length !== block) throw new Error('wrong final block length')
      const last = work(rest), size = last[block - 1]
      if (!isPadded) return last
      if (size < 1 || size > block || last.subarray(block - size).some(byte => byte !== size)) throw new Error('bad decrypt')
      return last.slice(0, block - size)
    },
  }
}
const isWrong = () => new Error('Unsupported state or unable to authenticate data')
const padded = size => new Uint8Array((block - size % block) % block)
const sizes = (a, b, isLittle) => { const made = new DataView(new ArrayBuffer(16)); made.setBigUint64(0, BigInt(a) * (isLittle ? 1n : 8n), isLittle); made.setBigUint64(8, BigInt(b) * (isLittle ? 1n : 8n), isLittle); return new Uint8Array(made.buffer) }

/** Encrypts and signs. `change` turns data into its other form, and `start` gives what the tag is made with. */
function signed(isForth, change, mac, seal, tagSize) {
  let more = 0, size = 0, tag, hasData = false
  const begin = () => { if (!hasData) { hasData = true; mac.update(padded(more)) } }
  return {
    extra(data) { mac.update(data); more += data.length },
    update(data) { begin(); size += data.length; const made = change(data); mac.update(isForth ? made : data); return made },
    final() {
      begin()
      mac.update(padded(size))
      const made = seal(more, size)
      if (isForth) tag = made.slice(0, tagSize); else if (!tag || !same(made.subarray(0, tag.length), tag)) throw isWrong()
      return new Uint8Array()
    },
    get tag() { return tag }, set tag(value) { tag = value.slice() },
  }
}
/** GHASH takes whole blocks only. */
function ghashed(secret) {
  const mac = ghash.create(secret)
  let rest = new Uint8Array()
  return { update(data) { const all = join(rest, data), whole = all.length - all.length % block; if (whole) mac.update(all.subarray(0, whole)); rest = all.slice(whole) }, digest: () => mac.digest() }
}
const modes = {
  ecb: (isForth, key) => { const one = aes(key); return blocks(isForth, isForth ? one.encrypt : one.decrypt) },
  cbc(isForth, key, iv) {
    const one = aes(key)
    let last = iv.slice()
    return blocks(isForth, isForth ? data => (last = one.encrypt(mix(data, last))) : data => { const made = mix(one.decrypt(data), last); last = data.slice(); return made })
  },
  ctr(_, key, iv) { const one = aes(key), counter = iv.slice(); return { update: stream(() => { const keys = one.encrypt(counter); count(counter); return keys }) } },
  ofb(_, key, iv) { const one = aes(key); let last = iv; return { update: stream(() => (last = one.encrypt(last))) } },
  cfb(isForth, key, iv) {
    const one = aes(key), last = iv.slice()
    let keys, used = block
    return { update(data) { const made = new Uint8Array(data.length); for (let i = 0; i < data.length; i++) { if (used === block) { keys = one.encrypt(last); used = 0 } made[i] = data[i] ^ keys[used]; last[used++] = isForth ? made[i] : data[i] } return made } }
  },
  cfb8(isForth, key, iv) { const one = aes(key); let last = iv.slice(); return { update: data => data.map(byte => { const made = byte ^ one.encrypt(last)[0]; last = join(last.subarray(1), [isForth ? made : byte]); return made }) } },
  gcm(isForth, key, iv, tagSize = block) {
    const one = aes(key), secret = one.encrypt(new Uint8Array(block)), first = new Uint8Array(block)
    if (!iv.length) throw new Error('Invalid initialization vector')
    if (iv.length === 12) { first.set(iv); first[15] = 1 } else { const mac = ghashed(secret); mac.update(iv); mac.update(padded(iv.length)); mac.update(sizes(0, iv.length)); first.set(mac.digest()) }
    const counter = first.slice(), mac = ghashed(secret)
    return signed(isForth, stream(() => { count(counter, 4); return one.encrypt(counter) }), mac, (more, size) => { mac.update(sizes(more, size)); return mix(mac.digest(), one.encrypt(first)) }, tagSize)
  },
  /** It has to know the size first, and takes its data in one piece. */
  ccm(isForth, key, iv, tagSize = block) {
    const one = aes(key), size = 15 - iv.length, number = value => { const made = new Uint8Array(size); for (let i = size - 1; value && i >= 0; i--) { made[i] = value & 255; value = Math.floor(value / 256) } return made }
    if (size < 2 || size > 8) throw new Error('Invalid initialization vector')
    const counter = join([size - 1], iv, new Uint8Array(size)), secret = one.encrypt(counter)
    let more = new Uint8Array(), tag, isDone
    const change = stream(() => { count(counter, size); return one.encrypt(counter) })
    const sign = text => {
      let last = one.encrypt(join([(more.length ? 64 : 0) + (tagSize - 2) / 2 * 8 + size - 1], iv, number(text.length)))
      const head = more.length ? join(more.length < 65280 ? [more.length >> 8, more.length & 255] : [255, 254, more.length >>> 24, more.length >> 16 & 255, more.length >> 8 & 255, more.length & 255], more) : more
      for (const part of [join(head, padded(head.length)), join(text, padded(text.length))]) for (let at = 0; at < part.length; at += block) last = one.encrypt(mix(part.subarray(at, at + block), last))
      return mix(last, secret).slice(0, tagSize)
    }
    return {
      extra(data) { more = join(more, data) },
      update(data) {
        if (isDone) throw isWrong()
        isDone = true
        const made = change(data), right = sign(isForth ? data : made)
        if (isForth) tag = right; else if (!tag || !same(right, tag)) throw isWrong()
        return made
      },
      final() { if (!isDone) this.update(new Uint8Array()); return new Uint8Array() },
      get tag() { return tag }, set tag(value) { tag = value.slice(); tagSize = tag.length },
    }
  },
}
/** ChaCha20, from some block on. It can go on in the middle of a block. */
function chacha(key, nonce, from) {
  let at = 0
  return data => {
    const skip = at % 64, made = chacha20(key, nonce, join(new Uint8Array(skip), data), undefined, from + Math.floor(at / 64))
    at += data.length
    return made.slice(skip)
  }
}
/** Only ready at the end, as in libsodium. */
function whole(isForth, run, hasTag = true) {
  let all = new Uint8Array(), more = new Uint8Array(), tag
  return {
    extra(data) { more = join(more, data) }, update(data) { all = join(all, data); return new Uint8Array() },
    final() {
      if (!hasTag) return run().encrypt(all)
      const one = run(more.length ? more : undefined)
      if (isForth) { const made = one.encrypt(all); tag = made.slice(-16); return made.slice(0, -16) }
      if (!tag) throw isWrong()
      try { return one.decrypt(join(all, tag)) } catch { throw isWrong() }
    },
    get tag() { return tag }, set tag(value) { tag = value.slice() },
  }
}

const key = { 128: 16, 192: 24, 256: 32 }, ids = { ecb: [418, 422, 426], cbc: [419, 423, 427], ofb: [420, 424, 428], cfb: [421, 425, 429], cfb8: [653, 654, 655], ctr: [904, 905, 906], gcm: [895, 898, 901], ccm: [896, 899, 902] }
const infos = new Map(Object.entries(ids).flatMap(([mode, numbers]) => [128, 192, 256].map((bits, index) => [`aes-${bits}-${mode}`, { name: `aes-${bits}-${mode}`, nid: numbers[index], mode: mode === 'cfb8' ? 'cfb' : mode, keyLength: key[bits], ...mode === 'ecb' ? { blockSize: 16 } : { ivLength: /[gc]cm/.test(mode) ? 12 : 16, ...mode === 'cbc' ? { blockSize: 16 } : {} } }])))
for (const one of [['chacha20', 1019, 'stream', 16], ['chacha20-poly1305', 1018, 'stream', 12], ['xchacha20-poly1305', 0, 'stream', 24], ['xsalsa20', 0, 'stream', 24], ['xsalsa20-poly1305', 0, 'stream', 24]]) infos.set(one[0], { name: one[0], nid: one[1], mode: one[2], keyLength: 32, ivLength: one[3] })
const aliases = { aes128: 'aes-128-cbc', aes192: 'aes-192-cbc', aes256: 'aes-256-cbc', 'id-aes128-gcm': 'aes-128-gcm', 'id-aes192-gcm': 'aes-192-gcm', 'id-aes256-gcm': 'aes-256-gcm', 'id-aes128-ccm': 'aes-128-ccm', 'id-aes192-ccm': 'aes-192-ccm', 'id-aes256-ccm': 'aes-256-ccm' }
export const cipherNames = [...infos.keys()]
export const infoOf = name => { const plain = String(name).toLowerCase(); return infos.get(aliases[plain] ?? plain) }

/** `update`, `final`, and where a cipher has them `extra` for what is only signed, and `tag`. */
export function cipher(name, isForth, key, iv = new Uint8Array(), tagSize) {
  const info = infoOf(name)
  iv = Uint8Array.from(iv)
  if (!info) throw new Error(`Unknown cipher ${name}`)
  if (key.length !== info.keyLength) throw new RangeError('Invalid key length')
  if (!/[gc]cm/.test(info.mode) && info.name.startsWith('aes') && iv.length !== (info.ivLength ?? 0) && info.mode !== 'ecb') throw new TypeError('Invalid initialization vector')
  const made = info.name.startsWith('aes') ? modes[info.name.split('-')[2]](isForth, key, iv, tagSize) : {
    // OpenSSL's has the number of the first block in front of the nonce.
    chacha20: () => { const low = new DataView(iv.buffer, iv.byteOffset).getUint32(0, true); return { update: chacha(key, iv.subarray(4), low) } },
    'chacha20-poly1305'() {
      const nonce = iv.length === 12 ? iv : join(new Uint8Array(12 - iv.length), iv), mac = poly1305.create(chacha20(key, nonce, new Uint8Array(32)))
      return signed(isForth, chacha(key, nonce, 1), mac, (more, size) => { mac.update(sizes(more, size, true)); return mac.digest() }, tagSize ?? 16)
    },
    'xchacha20-poly1305': () => whole(isForth, more => xchacha20poly1305(key, iv, more)),
    'xsalsa20-poly1305': () => whole(isForth, () => { const one = xsalsa20poly1305(key, iv), turned = (data, by) => join(data.subarray(by), data.subarray(0, by)); return { encrypt: data => turned(one.encrypt(data), 16), decrypt: data => one.decrypt(turned(data, data.length - 16)) } }),
    xsalsa20: () => { let at = 0; return { update(data) { const made = xsalsa20(key, iv, join(new Uint8Array(at), data)).slice(at); at += data.length; return made } } },
  }[info.name]()
  made.final ??= () => new Uint8Array()
  return made
}
/** All of it at once. */
export const through = (one, data) => join(one.update(data), one.final())
