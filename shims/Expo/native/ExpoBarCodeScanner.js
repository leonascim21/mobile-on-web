import { native } from './base'
import { Camera, permissions } from './system/camera'

const apple = name => `org.iso.${name}`
export default native('ExpoBarCodeScanner', {
  ...permissions, Type: { front: 1, back: 2 }, scanFromURLAsync: async () => [],
  BarCodeType: { aztec: apple('Aztec'), codabar: 'Codabar', code39: apple('Code39'), code93: 'com.intermec.Code93', code128: apple('Code128'), code39mod43: apple('Code39Mod43'), datamatrix: apple('DataMatrix'), ean13: 'org.gs1.EAN-13', ean8: 'org.gs1.EAN-8', interleaved2of5: 'org.ansi.Interleaved2of5', itf14: 'org.gs1.ITF14', maxicode: 'MaxiCode', pdf417: apple('PDF417'), qr: apple('QRCode'), rss14: 'RSS14', rssexpanded: 'RSSExpanded', upc_a: 'UPC-A', upc_e: 'org.gs1.UPC-E', upc_ean: 'UPC/EAN extension' },
})
export const views = { default: Camera }
