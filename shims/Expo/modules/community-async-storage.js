// What @react-native-async-storage/async-storage was called before. Its web version uses the same storage, where the phone's own settings are too.
import storage from 'real:@react-native-community/async-storage'

const answer = (work, callback) => Promise.resolve().then(work).then(value => { callback?.(null, value); return value }, error => { callback?.(error); throw error })
const keys = () => Object.keys(window.localStorage).filter(key => !key.startsWith('phone/'))
storage.getAllKeys = callback => answer(keys, callback)
storage.clear = callback => answer(() => { for (const key of keys()) window.localStorage.removeItem(key) }, callback)

export * from 'real:@react-native-community/async-storage'
export { default } from 'real:@react-native-community/async-storage'
