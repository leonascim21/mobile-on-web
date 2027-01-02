// @aws-amplify/react-native: the sums of a password that never leaves the phone.
import { provide, silent } from '../react-native/NativeModules'

const N = BigInt('0xFFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3BE39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF')
const hex = text => (text.startsWith('-') ? -BigInt(`0x${text.slice(1)}`) : BigInt(`0x${text}`))
export function power(base, exponent, divisor) {
  let result = 1n
  for (let by = ((base % divisor) + divisor) % divisor, left = exponent; left > 0n; left >>= 1n, by = (by * by) % divisor) if (left & 1n) result = (result * by) % divisor
  return result
}
const read = (given, ...names) => names.map(name => { if (given[name] === undefined) throw Object.assign(new Error(`Payload is missing \`${name}\``), { code: 'ERROR' }); return hex(given[name]) })
export const sums = {
  async computeModPow(given) { return power(...read(given, 'base', 'exponent', 'divisor')).toString(16) },
  async computeS(given) { const [g, x, k, a, b, u] = read(given, 'g', 'x', 'k', 'a', 'b', 'u'); return power(b - k * power(g, x, N), a + u * x, N).toString(16) },
}
provide({ AmplifyRTNCore: silent({ ...sums, getDeviceName: async () => 'iPhone', multiply: async (a, b) => a * b }) })
