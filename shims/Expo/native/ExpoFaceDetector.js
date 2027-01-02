import { native } from './base'

// Pictures here are drawn or the visitor's own, and nobody looks for faces in them.
export default native('ExpoFaceDetector', { detectFaces: async ({ uri }) => {
  const picture = new Image()
  picture.src = uri
  await picture.decode().catch(() => {})
  return { faces: [], image: { uri, width: picture.naturalWidth, height: picture.naturalHeight, orientation: 1 } }
} })
