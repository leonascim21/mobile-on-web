import { Shared } from '../base'

/** One picture out of a film. */
export class Still extends Shared {
  nativeRefType = 'image'
  constructor(canvas, requestedTime, actualTime) { super(); Object.assign(this, { canvas, uri: canvas.toDataURL('image/jpeg', 0.9), width: canvas.width, height: canvas.height, requestedTime, actualTime }) }
}
/** Takes pictures at these seconds, without touching the film that plays. */
export async function picturesOf(uri, times, { maxWidth = Infinity, maxHeight = Infinity } = {}) {
  const film = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' }), heard = event => new Promise((done, fail) => { film.addEventListener(event, done, { once: true }); film.addEventListener('error', () => fail(new Error('The film can’t be read')), { once: true }) })
  const loaded = heard('loadeddata'), pictures = []
  film.src = uri
  await loaded
  for (const time of times) {
    const seeked = heard('seeked')
    film.currentTime = Math.min(Math.max(time, 0.001), film.duration || 0)
    await seeked
    const { videoWidth: width, videoHeight: height } = film, scale = Math.min(1, maxWidth / width, maxHeight / height), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) })
    canvas.getContext('2d').drawImage(film, 0, 0, canvas.width, canvas.height)
    pictures.push(new Still(canvas, time, film.currentTime))
  }
  film.removeAttribute('src')
  return pictures
}
