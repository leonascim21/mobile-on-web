// The native halves of packages that have a way of their own to talk to a server. Here it is the browser's.
import { DeviceEventEmitter } from 'react-native'
import { cookiesFor, dropCookies } from '../native/system/cookies'
import { disk, pathOf, toBase64, typeOf } from '../native/system/disk'
import { stop, upload } from '../native/system/transfer'
import { provide } from '../react-native/NativeModules'

// What an app gives as a form, where a package wraps it.
const bodyOf = body => {
  const form = body?.formData ?? body
  if (!form?._parts || form instanceof FormData) return form
  const made = new FormData()
  for (const [name, value] of form._parts) made.append(name, value)
  return made
}
const unsent = 'A server with the specified hostname could not be found.'

const named = new Map()
let last = 0
provide({
  RNSslPinning: {
    async fetch(url, { method = 'GET', headers = {}, body, timeoutInterval, responseType } = {}, done) {
      try {
        const form = bodyOf(body), isForm = form instanceof FormData
        const response = await window.fetch(url, { method: isForm && method === 'GET' ? 'POST' : method, headers: Object.fromEntries(Object.entries(headers).filter(([name]) => !isForm || name.toLowerCase() !== 'content-type').map(([name, value]) => [name, String(value)])), ...form == null ? {} : { body: form }, ...timeoutInterval ? { signal: AbortSignal.timeout(timeoutInterval) } : {} })
        const bytes = new Uint8Array(await response.arrayBuffer()), answer = { status: response.status, headers: Object.fromEntries(response.headers), ...responseType === 'base64' && response.ok ? { data: toBase64(bytes) } : { bodyString: new TextDecoder().decode(bytes) } }
        if (response.ok) done(null, answer); else done(answer, null)
      } catch (error) { done(error.name === 'TimeoutError' ? 'The request timed out.' : unsent, null) }
    },
    async getCookies(address) {
      const all = cookiesFor(address)
      if (!all.length) throw Object.assign(new Error('There were no cookies'), { code: 'no_cookies' })
      return Object.fromEntries(all.map(one => [one.name, one.value]))
    },
    async removeCookieByName(name) { dropCookies(one => one.name === name); return null },
  },

  VydiaRNFileUploader: {
    addListener() {}, removeListeners() {},
    async getFileInfo(path) {
      const name = pathOf(path).split('/').pop(), exists = disk.isFile(pathOf(path)), at = name.lastIndexOf('.')
      return { name, extension: at < 0 ? '' : name.slice(at + 1), exists, ...exists ? { mimeType: typeOf(name), size: disk.size(pathOf(path)) } : {} }
    },
    async startUpload({ url, path, method = 'POST', type = 'raw', field, customUploadId, parameters, headers }) {
      if (type !== 'multipart' && Object.keys(parameters ?? {}).length) throw Object.assign(new Error('Parameters supported only in multipart type'), { code: 'RN Uploader' })
      const id = customUploadId ?? String(last++), key = {}, tell = (name, more) => DeviceEventEmitter.emit(`RNFileUploader-${name}`, { id, ...more })
      named.set(id, key)
      // Who starts it listens to it only once it has the number.
      setTimeout(async () => {
        try {
          const { status, headers: responseHeaders, body } = await upload(url, pathOf(path), { httpMethod: method, headers, uploadType: type === 'multipart' ? 1 : 0, fieldName: field, parameters, name: key, tell: (sent, all) => tell('progress', { progress: all ? 100 * sent / all : 100 }) })
          tell('completed', { responseCode: status, responseBody: body, responseHeaders })
        } catch (error) { tell(error.name === 'AbortError' ? 'cancelled' : 'error', { error: error.name === 'AbortError' ? 'cancelled' : disk.isFile(pathOf(path)) ? unsent : 'The file couldn’t be opened because there is no such file.' }) } finally { named.delete(id) }
      })
      return id
    },
    async cancelUpload(id) { stop(named.get(id)); return true },
  },
})
