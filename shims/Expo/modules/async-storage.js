import storage, * as all from 'real:@react-native-async-storage/async-storage'

// Its web version keeps things in the demo's own storage, where the phone's settings are too. Newer ones have a place of their own.
if (!all.createAsyncStorage) {
  const answer = (work, callback) => Promise.resolve().then(work).then(value => { callback?.(null, value); return value }, error => { callback?.(error); throw error })
  const keys = () => Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index)).filter(key => !key.startsWith('phone/'))
  storage.getAllKeys = callback => answer(keys, callback)
  storage.clear = callback => answer(() => { for (const key of keys()) window.localStorage.removeItem(key) }, callback)
}

export * from 'real:@react-native-async-storage/async-storage'
export { default } from 'real:@react-native-async-storage/async-storage'
