import { allow, CodedError, native, newId } from './base'
import { load, typeOf } from './system/disk'
import { albums, fileOf, library, like, photos, ready, remove, save, setAlbums } from './system/photos'

const kind = { photo: 'image' }
const about = ({ id, name, type, width, height, duration, time, liked }) => ({ id, filename: name, mediaType: kind[type] ?? type, width, height, duration: type === 'photo' ? null : (duration ?? 0) * 1000, creationTime: time, modificationTime: time, isFavorite: liked, mediaSubtypes: [] })
const flat = one => (one ? [one].flat() : [])

class Asset {
  constructor(id) { this.id = id }
  #now() { const found = photos().find(({ id }) => id === this.id); if (!found) throw new CodedError('ERR_ASSET_NOT_FOUND', `Asset with id ${this.id} not found`); return found }
  async getCreationTime() { return this.#now().time }
  async getModificationTime() { return this.#now().time }
  async getDuration() { return about(this.#now()).duration }
  async getFilename() { return this.#now().name }
  async getHeight() { return this.#now().height }
  async getWidth() { return this.#now().width }
  async getShape() { const { width, height } = this.#now(); return { width, height } }
  async getMediaType() { return about(this.#now()).mediaType }
  async getMediaSubtypes() { return [] }
  async getLivePhotoVideoUri() { return null }
  async getIsInCloud() { return false }
  async getOrientation() { return 1 }
  async getUri() { return fileOf(this.#now()) }
  async getInfo() { const now = this.#now(); return { ...about(now), uri: await fileOf(now) } }
  async getAlbums() { return albums().filter(({ ids }) => ids.includes(this.id)).map(({ id }) => new Album(id)) }
  async getLocation() { return null }
  async getExif() { const { width, height } = this.#now(); return { PixelWidth: width, PixelHeight: height, Orientation: 1 } }
  async getFavorite() { return this.#now().liked }
  async setFavorite(isLiked) { like(this.id, isLiked) }
  async delete() { remove([this.id]) }
  static async create(uri, album) {
    const made = new Asset((await save((await load(uri)).bytes, typeOf(uri))).id)
    await album?.add(made)
    return made
  }
  static async delete(assets) { remove(assets.map(({ id }) => id)) }
}
class Album {
  constructor(id) { this.id = id }
  #now() { const found = albums().find(({ id }) => id === this.id); if (!found) throw new CodedError('ERR_ALBUM_NOT_FOUND', `Album with id ${this.id} not found`); return found }
  async getAssets() { return this.#now().ids.map(id => new Asset(id)) }
  async getAssetCount() { return this.#now().ids.length }
  async getTitle() { return this.#now().title }
  async getType() { return 'album' }
  async delete() { setAlbums(all => all.filter(({ id }) => id !== this.id)) }
  async add(assets) { const more = flat(assets).map(({ id }) => id); setAlbums(all => all.map(one => (one.id === this.id ? { ...one, ids: [...new Set([...one.ids, ...more])] } : one))) }
  async removeAssets(assets) { const less = assets.map(({ id }) => id); setAlbums(all => all.map(one => (one.id === this.id ? { ...one, ids: one.ids.filter(id => !less.includes(id)) } : one))) }
  static async create(title, assets) {
    const album = new Album(`${newId()}/L0/040`)
    setAlbums(all => [...all, { id: album.id, title, ids: [] }])
    for (const one of flat(assets)) await album.add(typeof one === 'string' ? await Asset.create(one) : one)
    return album
  }
  static async delete(list, withAssets) { for (const one of list) { if (withAssets) await Asset.delete(await one.getAssets()); await one.delete() } }
  static async get(title) { const found = albums().find(one => one.title === title); return found ? new Album(found.id) : null }
  static async getAll() { return albums().map(({ id }) => new Album(id)) }
  static async getAlbumsMetadata() { return albums().map(({ id, title }) => ({ id, title, type: 'album' })) }
  static async getSmartAlbums() { return [] }
}
class Query {
  #tests = []
  #sorts = []
  #from = 0
  #most = Infinity
  #test(test) { this.#tests.push(test); return this }
  eq(field, value) { return this.#test(one => one[field] === value) }
  within(field, values) { return this.#test(one => values.includes(one[field])) }
  contains(field, value) { return this.#test(one => one[field].includes(value)) }
  gt(field, value) { return this.#test(one => one[field] > value) }
  gte(field, value) { return this.#test(one => one[field] >= value) }
  lt(field, value) { return this.#test(one => one[field] < value) }
  lte(field, value) { return this.#test(one => one[field] <= value) }
  limit(count) { this.#most = count; return this }
  offset(count) { this.#from = count; return this }
  orderBy(by) { this.#sorts.push(typeof by === 'string' ? { key: by, ascending: true } : by); return this }
  album({ id }) { return this.#test(one => !!albums().find(other => other.id === id)?.ids.includes(one.id)) }
  async exeForMetadata() {
    const all = photos().map(about).filter(one => this.#tests.every(test => test(one)))
    for (const { key, ascending = true } of [...this.#sorts].reverse()) all.sort((a, b) => (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) * (ascending ? 1 : -1))
    return all.slice(this.#from, this.#from + this.#most)
  }
  async exe() { const found = await this.exeForMetadata(); await ready(photos().filter(({ id }) => found.some(one => one.id === id))); return found.map(({ id }) => new Asset(id)) }
}
const permissions = allow({ accessPrivileges: 'all' })
const module = native('ExpoMediaLibraryNext', { Asset, Album, Query, getPermissionsAsync: permissions, requestPermissionsAsync: permissions, presentPermissionsPicker: async () => {} })
library.addListener('change', () => module.emit('mediaLibraryDidChange', { hasIncrementalChanges: false }))
export default module
