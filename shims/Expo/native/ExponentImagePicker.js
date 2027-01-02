import { allow, native } from './base'
import { compress, cut, pickPhotos, takePhoto, withDetails } from './system/pick'

const photosAllowed = allow({ accessPrivileges: 'all' })
/** What kinds are asked for, in the words of any version. */
function kinds(types) {
  const all = [types ?? 'images'].flat().map(one => one.toLowerCase())
  return { images: all.some(one => ['all', 'images', 'livephotos'].includes(one)), videos: all.some(one => ['all', 'videos'].includes(one)) }
}
async function finish(assets, options) {
  const done = []
  for (let one of assets) {
    if (one.type === 'image' && options.allowsEditing && !options.allowsMultipleSelection) {
      one = await cut(one, { round: options.shape === 'oval', quality: options.quality })
      if (!one) return { canceled: true, assets: null }
    } else if (one.type === 'image' && options.quality < 1) one = await compress(one, options.quality)
    done.push(withDetails(one, options))
  }
  return done.length ? { canceled: false, assets: done } : { canceled: true, assets: null }
}
export default native('ExponentImagePicker', {
  getCameraPermissionsAsync: allow(), requestCameraPermissionsAsync: allow(), getMediaLibraryPermissionsAsync: photosAllowed, requestMediaLibraryPermissionsAsync: photosAllowed,
  launchImageLibraryAsync: async (options = {}) => finish(await pickPhotos({ ...kinds(options.mediaTypes), limit: options.allowsMultipleSelection ? options.selectionLimit ?? 0 : 1 }), options),
  launchCameraAsync: async (options = {}) => finish(await takePhoto({ ...kinds(options.mediaTypes), front: options.cameraType === 'front', seconds: options.videoMaxDuration || undefined }), options),
})
