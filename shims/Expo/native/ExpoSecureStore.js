import { CodedError, kept, native } from './base'
import { recognise } from './system/face'

const place = (key, { keychainService = 'app' } = {}) => `keychain/${keychainService}/${key}`
const get = (key, options) => kept.get(place(key, options), null)?.value ?? null
const set = (value, key, options) => {
  if (!key) throw new CodedError('ERR_SECURESTORE_INVALID_KEY', 'Invalid key')
  // As the keychain does, it keeps for whom a value is: whoever reads it is asked as well.
  kept.set(place(key, options), { value, asks: options?.requireAuthentication || undefined })
}
const asks = (key, options) => options?.requireAuthentication || kept.get(place(key, options), null)?.asks
export default native('ExpoSecureStore', {
  AFTER_FIRST_UNLOCK: 0, AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1, ALWAYS: 2, WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 3, ALWAYS_THIS_DEVICE_ONLY: 4, WHEN_UNLOCKED: 5, WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  canUseBiometricAuthentication: () => true,
  async getValueWithKeyAsync(key, options) {
    if (get(key, options) !== null && asks(key, options)) await recognise()
    return get(key, options)
  },
  getValueWithKeySync: get,
  setValueWithKeyAsync: async (value, key, options) => set(value, key, options),
  setValueWithKeySync: set,
  deleteValueWithKeyAsync: async (key, options) => kept.set(place(key, options)),
})
