import { native } from './base'
import { Camera, closeScan, permissions, Picture, scan, scanPage } from './system/camera'
import { addBlob, caches, disk, newName, pathOf } from './system/disk'
import { toPDF } from './system/pdf'

const same = (...names) => Object.fromEntries(names.map(name => [name, name]))
export default native('ExpoCamera', {
  ...permissions, Picture, Type: same('front', 'back'), FlashMode: same('off', 'on', 'auto', 'screen'), isAvailableAsync: async () => true, getAvailableVideoCodecsAsync: async () => ['avc1', 'hvc1', 'jpeg', 'apcn', 'ap4h'],
  isModernBarcodeScannerAvailable: true, toggleRecordingAsyncAvailable: true, isDocumentScannerAvailable: true,
  launchScanner: async () => { scan() }, dismissScanner: async () => closeScan(), scanFromURLAsync: async () => [],
  async scanDocumentAsync({ requestPdf } = {}) {
    const page = await scanPage()
    if (!page) return null
    const pdf = requestPdf && toPDF([{ bytes: disk.read(pathOf(page.uri)), width: page.width, height: page.height }], 612, 792)
    return { pages: [page.uri], ...pdf && { pdfUri: await addBlob(`${caches}Camera/`, new Blob([pdf]), newName('pdf')) } }
  },
})
export const views = { default: Camera, ExpoCamera: Camera }
