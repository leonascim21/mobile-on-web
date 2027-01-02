// Files to and from servers, for both file systems of Expo.
import { blobOf, disk } from './disk'

const running = new Map()
/** Ends what is under way with this name. */
export function stop(name) { running.get(name)?.abort(); running.delete(name) }

/** Loads a file to a path. `tell` gets how much there is so far, and how much there will be, or -1. */
export async function download(url, path, { headers, name = {}, tell } = {}) {
  const control = new AbortController()
  running.set(name, control)
  try {
    const response = await window.fetch(url, { headers, signal: control.signal }), all = Number(response.headers.get('content-length')) || -1, parts = []
    let size = 0
    const reader = response.body?.getReader()
    for (let part = await reader?.read(); part && !part.done; part = await reader.read()) {
      parts.push(part.value)
      tell?.(size += part.value.length, all)
    }
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer())
    if (typeof path === 'function') path = path(response)
    disk.write(path, bytes)
    return { status: response.status, headers: Object.fromEntries(response.headers), mimeType: response.headers.get('content-type')?.split(';')[0] ?? null, bytes, path }
  } finally {
    running.delete(name)
  }
}

export async function upload(url, path, { httpMethod = 'POST', headers, uploadType = 0, fieldName = 'file', mimeType, parameters = {}, name = {}, tell } = {}) {
  const control = new AbortController(), blob = new Blob([disk.read(path)], { type: mimeType ?? blobOf(path).type })
  let body = blob
  if (uploadType === 1) {
    body = new FormData()
    for (const [key, value] of Object.entries(parameters)) body.append(key, value)
    body.append(fieldName, blob, path.split('/').pop())
  }
  running.set(name, control)
  try {
    const response = await window.fetch(url, { method: httpMethod, headers, body, signal: control.signal })
    tell?.(blob.size, blob.size)
    return { status: response.status, headers: Object.fromEntries(response.headers), mimeType: response.headers.get('content-type')?.split(';')[0] ?? null, body: await response.text() }
  } finally {
    running.delete(name)
  }
}
