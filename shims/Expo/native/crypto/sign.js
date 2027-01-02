// Signatures with any kind of key, and what two keys have in common.
import { curves, edwards, widthOf } from './keys'
import { signHash, signPss, verifyHash, verifyPss } from './rsa'

/** `isPss` and `salt` are for RSA keys, `isPlain` has both numbers of an EC one without DER, and `context` is for Ed448. */
export function sign(key, name, digest, { isPss, salt, isPlain } = {}) {
  if (!key.isPrivate) throw new Error('Invalid private key for signing')
  if (key.kind === 'rsa') return isPss ? signPss(key, name, digest, salt) : signHash(key, name, digest)
  if (key.kind !== 'ec') throw new Error('This key signs a message and not its hash')
  const made = curves[key.curve].sign(digest, key.secret, { lowS: false, prehash: false })
  return made.toBytes(isPlain ? 'compact' : 'der')
}
export function verify(key, name, digest, signature, { isPss, salt, isPlain } = {}) {
  if (key.kind === 'rsa') return isPss ? verifyPss(key, name, digest, signature, salt) : verifyHash(key, name, digest, signature)
  if (key.kind !== 'ec') throw new Error('This key signs a message and not its hash')
  const curve = curves[key.curve]
  try { return (!isPlain || signature.length === 2 * widthOf(key.curve)) && curve.verify(isPlain ? curve.Signature.fromCompact(signature) : curve.Signature.fromDER(signature), digest, key.point, { lowS: false, prehash: false }) } catch { return false }
}
const inContext = (kind, context) => { if (!context?.length) return undefined; if (kind !== 'ed448') throw new Error('Context parameter is unsupported'); return { context } }
export const signWhole = (key, data, context) => { if (!key.isPrivate) throw new Error('Invalid private key for signing'); return edwards[key.kind].sign(data, key.secret, inContext(key.kind, context)) }
export const verifyWhole = (key, data, signature, context) => { try { return edwards[key.kind].verify(signature, data, key.point, inContext(key.kind, context)) } catch { return false } }
export const isWhole = key => key.kind === 'ed25519' || key.kind === 'ed448'
/** What both get from their own private key and the other's public one. */
export const shared = (key, point) => (key.kind === 'ec' ? curves[key.curve].getSharedSecret(key.secret, point, true).slice(1) : edwards[key.kind].getSharedSecret(key.secret, point))
