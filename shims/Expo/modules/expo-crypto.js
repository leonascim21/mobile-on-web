import { digest as realDigest, digestStringAsync as realDigestString } from 'real:expo-crypto'
import { md5, toBytes } from '../native/system/disk'

export * from 'real:expo-crypto'

// Browsers have no MD5.
export const digestStringAsync = async (algorithm, text, options) => {
  if (algorithm !== 'MD5' || typeof text !== 'string') return realDigestString(algorithm, text, options)
  const hash = md5(toBytes(text))
  return options?.encoding === 'base64' ? btoa(String.fromCharCode(...bytesOf(hash))) : hash
}
export const digest = async (algorithm, data) => algorithm === 'MD5' ? bytesOf(md5(new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength))).buffer : realDigest(algorithm, data)
const bytesOf = hash => Uint8Array.from(hash.match(/../g), one => parseInt(one, 16))
