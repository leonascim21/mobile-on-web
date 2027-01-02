import { allow, CodedError, native, newId } from './base'
import { disk, load, pathOf, typeOf } from './system/disk'
import { albums, fileOf, library, like, photos, ready, remove, save, setAlbums } from './system/photos'

const permissions = allow({ accessPrivileges: 'all' })
const asset = ({ id, name, type, width, height, duration = 0, time, uri }) => ({ id, filename: name, uri, mediaType: type, mediaSubtypes: [], width, height, creationTime: time, modificationTime: time, duration, isFavorite: false })
const smart = [
  { id: 'all', title: 'Recents', subtype: 'smartAlbumUserLibrary', has: () => true }, { id: 'liked', title: 'Favorites', subtype: 'smartAlbumFavorites', has: one => one.liked }, { id: 'videos', title: 'Videos', subtype: 'smartAlbumVideos', has: one => one.type === 'video' },
]
const inside = album => { const own = albums().find(one => one.id === album), found = smart.find(one => one.id === album); return photos().filter(one => (own ? own.ids.includes(one.id) : found?.has(one))) }
const shown = ({ id, title, subtype }) => { const all = inside(id); return { id, title, type: subtype ? 'smartAlbum' : 'album', assetCount: all.length, startTime: all.at(-1)?.time ?? 0, endTime: all[0]?.time ?? 0, approximateLocation: null, locationNames: [] } }
const one = id => photos().find(other => other.id === id)

async function make(uri, album) {
  if (!/^(?:file:|\/)/.test(uri) || !disk.isFile(pathOf(uri))) throw new CodedError('E_UNABLE_TO_SAVE', `This URL does not contain a valid asset: ${uri}`)
  const { bytes } = await load(uri), made = await save(bytes, typeOf(uri))
  if (album) setAlbums(all => all.map(other => (other.id === album ? { ...other, ids: [...other.ids, made.id] } : other)))
  return asset(made)
}
const change = (ids, album, by) => { setAlbums(all => all.map(other => (other.id === album ? { ...other, ids: by(other.ids, ids) } : other))); return true }
const module = native('ExpoMediaLibrary', {
  MediaType: { audio: 'audio', photo: 'photo', video: 'video', unknown: 'unknown' }, SortBy: { default: 'default', creationTime: 'creationTime', modificationTime: 'modificationTime', mediaType: 'mediaType', width: 'width', height: 'height', duration: 'duration' }, CHANGE_LISTENER_NAME: 'mediaLibraryDidChange',
  getPermissionsAsync: permissions, requestPermissionsAsync: permissions, presentPermissionsPickerAsync: async () => {},
  createAssetAsync: make, saveToLibraryAsync: async uri => { await make(uri) },
  deleteAssetsAsync: async ids => { remove(ids); return true },
  async getAssetInfoAsync(id) { const found = one(id); return found ? { ...asset(found), isFavorite: found.liked, localUri: await fileOf(found), location: null, exif: { PixelWidth: found.width, PixelHeight: found.height, Orientation: 1 }, orientation: 1, isNetworkAsset: false } : null },
  setAssetFavoriteAsync: async (id, isLiked) => { like(id, isLiked); return true },
  getAlbumsAsync: async ({ includeSmartAlbums } = {}) => [...albums(), ...includeSmartAlbums ? smart : []].map(shown),
  getAlbumAsync: async title => { const found = [...albums(), ...smart].find(other => other.title === title); return found ? shown(found) : null },
  async createAlbumAsync(title, id) { const made = { id: `${newId()}/L0/040`, title, ids: id ? [id] : [] }; setAlbums(all => [...all, made]); return shown(made) },
  async deleteAlbumsAsync(ids, withAssets) { if (withAssets) remove(albums().filter(other => ids.includes(other.id)).flatMap(other => other.ids)); setAlbums(all => all.filter(other => !ids.includes(other.id))); return true },
  addAssetsToAlbumAsync: async (ids, album) => change(ids, album, (before, more) => [...new Set([...before, ...more])]), removeAssetsFromAlbumAsync: async (ids, album) => change(ids, album, (before, less) => before.filter(id => !less.includes(id))),
  getMomentsAsync: async () => [],
  async getAssetsAsync({ first = 20, after, album, sortBy = [], mediaType = ['photo'], createdAfter, createdBefore }) {
    const names = { creationTime: 'time', modificationTime: 'time', mediaType: 'type' }
    const all = (album ? inside(album) : photos()).filter(({ type, time }) => mediaType.includes(type) && (!createdAfter || time > createdAfter) && (!createdBefore || time < createdBefore))
    for (const text of [...sortBy].reverse()) { const [key, way] = text.split(' '), by = names[key] ?? key; if (key !== 'default') all.sort((a, b) => (a[by] > b[by] ? 1 : a[by] < b[by] ? -1 : 0) * (way === 'ASC' ? 1 : -1)) }
    const from = after ? all.findIndex(({ id }) => id === after) + 1 : 0, page = await ready(all.slice(from, from + first))
    return { assets: page.map(found => ({ ...asset(found), isFavorite: found.liked })), endCursor: page.at(-1)?.id ?? '', hasNextPage: from + first < all.length, totalCount: all.length }
  },
})
library.addListener('change', () => module.emit('mediaLibraryDidChange', { hasIncrementalChanges: false }))
export default module
