// The native halves of react-native-vector-icons, old and new: an icon as a picture, for tab bars and headers.
import { PixelRatio } from 'react-native'
import { canvasOf } from '../kit/canvas'
import { cssColor } from '../kit/style'
import { provide } from '../react-native/NativeModules'

// A picture can be asked for at once, when its font has to be there already.
const loading = Promise.allSettled([...document.fonts].map(one => one.load()))

function draw(font, glyph, size, color) {
  const scale = PixelRatio.get(), c = canvasOf(1, 1).getContext('2d'), look = `${size * scale}px "${font}"`
  c.font = look
  const { width, fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = c.measureText(glyph), canvas = canvasOf(Math.ceil(width), Math.ceil(up + down)), pen = canvas.getContext('2d')
  Object.assign(pen, { font: look, fillStyle: cssColor(color) ?? '#000' })
  pen.fillText(glyph, 0, up)
  return { uri: canvas.toDataURL(), width: canvas.width / scale, height: canvas.height / scale, scale }
}
const later = async (...what) => { await loading; return draw(...what) }
const manager = {
  getImageForFontSync: (font, glyph, size, color) => draw(font, glyph, size, color).uri,
  getImageForFont(font, glyph, size, color, done) { const made = later(font, glyph, size, color).then(({ uri }) => uri); if (typeof done === 'function') made.then(uri => done(null, uri), done); else return made },
  loadFontWithFileName: async () => {},
}
provide({
  RNVectorIconsManager: manager, RNVectorIcons: manager,
  VectorIcons: { getImageForFont: (glyph, { fontFamily, size, color }) => later(fontFamily, glyph, size, color), getImageForFontSync: (glyph, { fontFamily, size, color }) => draw(fontFamily, glyph, size, color) },
})
// What the older package asks whether it is there, and then to do it. Its icons are imported one file at a time.
export default Object.assign(() => {}, manager)
