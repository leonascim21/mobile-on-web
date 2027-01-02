import { CodedError, native } from './base'
import { addBlob, caches, newName } from './system/disk'
import { toFile } from './system/photos'
import { picturesOf } from './system/stills'

const getThumbnail = async (uri, { time = 0, quality = 1 } = {}) => {
  const [{ canvas, width, height }] = await picturesOf(uri, [time / 1000]).catch(({ message }) => { throw new CodedError('ERR_VIDEO_THUMBNAILS', message) })
  return { uri: await addBlob(`${caches}VideoThumbnails/`, await toFile(canvas, 'image/jpeg', quality), newName('jpg')), width, height }
}
export default native('ExpoVideoThumbnails', { getThumbnail, getThumbnailAsync: getThumbnail })
