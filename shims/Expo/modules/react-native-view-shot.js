import { PixelRatio } from 'react-native'
import { provide } from '../react-native/NativeModules'
import { addBlob, caches, fromBase64, newName, toBase64 } from '../native/system/disk'
import { pixels } from './snapshot'

async function capture(node, { format = 'png', quality = 1, result = 'tmpfile', width, height, fileName } = {}) {
  const by = PixelRatio.get(), ending = format === 'jpg' ? 'jpg' : 'png', bytes = fromBase64(await pixels(node, { format: ending, quality, width: (width || node.offsetWidth) * by, height: (height || node.offsetHeight) * by }))
  if (result === 'base64' || result === 'zip-base64') return toBase64(bytes)
  if (result === 'data-uri') return `data:image/${ending};base64,${toBase64(bytes)}`
  return addBlob(`${caches}ReactNative/`, new Blob([bytes], { type: `image/${ending}` }), fileName ? `${fileName}.${ending}` : newName(ending))
}
provide({
  RNViewShot: {
    captureRef: async (node, options) => { if (!node?.getBoundingClientRect) throw Object.assign(new Error(`No view found with reactTag: ${node}`), { code: 'RCTErrorUnspecified' }); return capture(node, options) },
    captureScreen: async options => capture(document.getElementById('root'), options), releaseCapture() {},
  },
})
