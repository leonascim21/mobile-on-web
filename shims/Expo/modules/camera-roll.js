// The native half of CameraRoll: the photos of the demo's phone.
import { disk, pathOf, toBase64, typeOf } from '../native/system/disk'
import { albums, fileOf, photos, ready, remove, save, setAlbums } from '../native/system/photos'
import { newId } from '../native/base'
import { bytesOf, draw, keep, openPicture } from '../kit/canvas'
import { provide, silent } from '../react-native/NativeModules'

const coded = (code, message) => Object.assign(new Error(message), { code }), idOf = text => String(text).replace(/^ph:\/\//, '').split('/')[0]
/** One by its id, or by any of its addresses. */
const find = text => photos().find(one => one.uri === text || idOf(one.id) === idOf(text)), isWanted = type => one => !type || type === 'All' || (type === 'Videos') === (one.type === 'video')
const albumsOf = one => albums().filter(({ ids }) => ids.includes(one.id)).map(({ title }) => title)
const answer = one => ({
  node: {
    id: one.id, type: one.type === 'video' ? 'video' : 'image', subTypes: [], sourceType: 'UserLibrary', group_name: albumsOf(one), timestamp: one.time / 1000, modificationTimestamp: one.time / 1000, location: null,
    image: { uri: one.uri, filename: one.name, filepath: pathOf(one.uri), extension: one.name.split('.').pop().toLowerCase(), width: one.width, height: one.height, fileSize: disk.isFile(pathOf(one.uri)) ? disk.size(pathOf(one.uri)) : null, playableDuration: one.duration ?? 0, orientation: 1 },
  },
})
export const RNCCameraRoll = {
  async saveToCameraRoll(uri, { album } = {}) {
    const bytes = await bytesOf(uri).catch(error => { throw coded('E_UNABLE_TO_LOAD', error.message) }), mime = typeOf(pathOf(uri)), type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0xff ? 'image/jpeg' : mime === 'application/octet-stream' ? 'image/jpeg' : mime, one = await save(bytes, type)
    if (album) setAlbums(all => (all.some(({ title }) => title === album) ? all.map(each => (each.title === album ? { ...each, ids: [...each.ids, one.id] } : each)) : [...all, { id: newId(), title: album, ids: [one.id] }]))
    return answer(one)
  },
  async getPhotos({ first = 20, after, assetType, groupName, groupTypes, fromTime, toTime, mimeTypes } = {}) {
    const isIn = groupName && groupTypes !== 'SmartAlbum' ? albums().find(({ title }) => title === groupName)?.ids ?? [] : undefined
    const all = photos().filter(isWanted(assetType)).filter(one => (!isIn || isIn.includes(one.id)) && (!fromTime || one.time > fromTime) && (!toTime || one.time <= toTime) && (!mimeTypes?.length || mimeTypes.includes(typeOf(one.name)))), from = after ? all.findIndex(one => one.id === after) + 1 : 0
    const page = await ready(all.slice(from, from + first)), hasMore = from + first < all.length
    return { edges: page.map(answer), page_info: { has_next_page: hasMore, ...page.length && { start_cursor: page[0].id }, ...page.length && { end_cursor: page.at(-1).id } }, limited: false }
  },
  async getAlbums({ assetType, albumType = 'Album' } = {}) {
    const all = photos().filter(isWanted(assetType)), own = albums().map(({ id, title, ids }) => ({ id, title, count: all.filter(one => ids.includes(one.id)).length, type: 'Album', subtype: 'AlbumRegular' }))
    return [...albumType === 'Album' ? [] : [['Recents', all], ['Favorites', all.filter(({ liked }) => liked)], ['Videos', all.filter(({ type }) => type === 'video')]].map(([title, list]) => ({ id: title, title, count: list.length, type: 'SmartAlbum', subtype: 'Unknown' })), ...albumType === 'SmartAlbum' ? [] : own]
  },
  async deletePhotos(uris) {
    const found = uris.map(find).filter(Boolean)
    if (!found.length) throw coded('E_UNABLE_TO_DELETE', 'Couldn’t delete assets, because they aren’t in the library.')
    remove(found.map(({ id }) => id))
    return true
  },
  async getPhotoByInternalID(id) { const one = find(id); if (!one) throw coded('E_UNABLE_TO_LOAD', 'There is no photo with this id.'); await fileOf(one); return answer(one) },
  async getPhotoThumbnail(id, { targetSize: { width, height } = { width: 200, height: 200 }, quality = 1 } = {}) {
    const one = find(id)
    if (!one) throw coded('E_UNABLE_TO_LOAD', 'There is no photo with this id.')
    const image = await openPicture(await fileOf(one)), scale = Math.min(1, Math.max(width / image.naturalWidth, height / image.naturalHeight)), { uri } = await keep(draw(image, image.naturalWidth * scale, image.naturalHeight * scale), { quality }), bytes = await bytesOf(uri)
    disk.remove(pathOf(uri))
    return { thumbnailBase64: toBase64(bytes) }
  },
}
const granted = async () => 'granted'
provide({ RNCCameraRoll, RNCCameraRollPermission: silent({ checkPermission: granted, requestReadWritePermission: granted, requestAddOnlyPermission: granted, refreshPhotoSelection: async () => true }) })
