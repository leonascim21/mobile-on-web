// CameraRoll before version 5: what was saved is only an address, and a photo is in one album.
import { provide } from '../react-native/NativeModules'
import { RNCCameraRoll } from './camera-roll'

provide({
  RNCCameraRoll: {
    ...RNCCameraRoll, saveToCameraRoll: async (uri, options) => (await RNCCameraRoll.saveToCameraRoll(uri, options)).node.image.uri, getAlbums: async options => (await RNCCameraRoll.getAlbums(options)).map(({ title, count }) => ({ title, count })).filter(({ count }) => count),
    async getPhotos(options) { const { edges, ...rest } = await RNCCameraRoll.getPhotos(options); return { ...rest, edges: edges.map(({ node }) => ({ node: { ...node, group_name: node.group_name[0] ?? 'Recents' } })) } },
  },
})
