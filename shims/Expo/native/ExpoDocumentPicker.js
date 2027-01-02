import { native } from './base'
import { addBlob, caches, newName, toBase64, typeOf } from './system/disk'
import { pickFiles } from './system/files'

export default native('ExpoDocumentPicker', {
  async getDocumentAsync({ type, multiple, base64 }) {
    const files = await pickFiles({ types: [type ?? []].flat(), multiple })
    if (!files.length) return { canceled: true, assets: null }
    return {
      canceled: false,
      assets: await Promise.all(files.map(async file => ({
        name: file.name, size: file.size, uri: await addBlob(`${caches}DocumentPicker/${newName('picked')}/`, file, file.name), mimeType: file.type || typeOf(file.name), lastModified: file.lastModified,
        ...base64 && { base64: toBase64(new Uint8Array(await file.arrayBuffer())) },
      }))),
    }
  },
})
