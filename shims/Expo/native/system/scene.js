// What the camera sees: a landscape that moves as if someone held the phone, and a person in front of it.
import { paint, toFile } from './photos'

let far, near
const landscape = () => (far ??= paint(5, 960, 1280))

function person(c, w, h, time) {
  near ??= paint(10, 480, 640)
  const s = Math.min(w, h * 0.75), x = w / 2 + Math.sin(time * 0.7) * s * 0.012, y = h * 0.5 + Math.sin(time * 1.3) * s * 0.008
  c.save()
  c.filter = `blur(${s * 0.02}px)`
  cover(c, near, w, h, 1.15)
  c.restore()
  const shape = (colour, draw) => { c.fillStyle = colour; c.beginPath(); draw(); c.fill() }
  shape('#2f4858', () => { c.moveTo(x - s * 0.5, h); c.bezierCurveTo(x - s * 0.45, y + s * 0.44, x - s * 0.2, y + s * 0.4, x, y + s * 0.4); c.bezierCurveTo(x + s * 0.2, y + s * 0.4, x + s * 0.45, y + s * 0.44, x + s * 0.5, h) })
  shape('#33201a', () => c.ellipse(x, y - s * 0.06, s * 0.285, s * 0.33, 0, 0, 7))
  shape('#c98c66', () => c.roundRect(x - s * 0.085, y + s * 0.15, s * 0.17, s * 0.3, s * 0.08))
  shape('#e2a981', () => c.ellipse(x, y, s * 0.215, s * 0.275, 0, 0, 7))
  for (const side of [-1, 1]) shape('#d79b74', () => c.ellipse(x + side * s * 0.215, y + s * 0.015, s * 0.03, s * 0.052, 0, 0, 7))
  shape('#33201a', () => { c.moveTo(x - s * 0.225, y - s * 0.05); c.bezierCurveTo(x - s * 0.24, y - s * 0.34, x + s * 0.24, y - s * 0.36, x + s * 0.225, y - s * 0.05); c.bezierCurveTo(x + s * 0.17, y - s * 0.17, x + s * 0.02, y - s * 0.13, x - s * 0.07, y - s * 0.19); c.bezierCurveTo(x - s * 0.12, y - s * 0.12, x - s * 0.19, y - s * 0.13, x - s * 0.225, y - s * 0.05) })
  const open = time % 3.7 < 0.13 ? 0.1 : 1
  for (const side of [-1, 1]) {
    shape('#fff', () => c.ellipse(x + side * s * 0.088, y - s * 0.02, s * 0.033, s * 0.021 * open, 0, 0, 7))
    shape('#3a2317', () => c.ellipse(x + side * s * 0.088 + Math.sin(time * 0.5) * s * 0.006, y - s * 0.02, s * 0.016, s * 0.017 * open, 0, 0, 7))
    c.strokeStyle = '#33201a'; c.lineWidth = s * 0.012; c.lineCap = 'round'
    c.beginPath(); c.arc(x + side * s * 0.088, y - s * 0.01, s * 0.058, Math.PI * 1.25, Math.PI * 1.75); c.stroke()
  }
  c.strokeStyle = '#b87855'; c.lineWidth = s * 0.011
  c.beginPath(); c.arc(x, y + s * 0.045, s * 0.025, 0.4, 2.6); c.stroke()
  shape('#a4473f', () => { c.moveTo(x - s * 0.075, y + s * 0.125); c.quadraticCurveTo(x, y + s * 0.145, x + s * 0.075, y + s * 0.125); c.quadraticCurveTo(x, y + s * 0.215, x - s * 0.075, y + s * 0.125) })
}

/** Draws a picture so that it fills a canvas. */
export function cover(c, picture, w, h, zoom = 1, x = 0, y = 0) {
  const by = Math.max(w / picture.width, h / picture.height) * zoom, wide = picture.width * by, high = picture.height * by
  c.drawImage(picture, (w - wide) / 2 + x, (h - high) / 2 + y, wide, high)
}

/** One moment of it. `zoom` is 1 or more. */
export function see(c, { front = false, zoom = 1, time = performance.now() / 1000 } = {}) {
  const { width: w, height: h } = c.canvas
  if (!front) return cover(c, landscape(), w, h, 1.12 * zoom, (Math.sin(time * 0.43) * 0.032 + Math.sin(time * 1.9) * 0.002) * w * zoom, (Math.cos(time * 0.31) * 0.022 + Math.sin(time * 2.3) * 0.0015) * h * zoom)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(zoom, zoom)
  c.translate(-w / 2, -h / 2)
  person(c, w, h, time)
  c.restore()
}

/** A picture of it, as the phone takes them. */
export function takePicture({ front, zoom, width = 1200, height = 1600, mirror } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), c = canvas.getContext('2d')
  // Who is in front sees themselves as in a mirror, but the picture is as others see them.
  if (mirror) { c.translate(width, 0); c.scale(-1, 1) }
  see(c, { front, zoom })
  return canvas
}
export const shoot = async options => { const canvas = takePicture(options); return { blob: await toFile(canvas, 'image/jpeg', options?.quality), width: canvas.width, height: canvas.height } }

/** Films it until `stop` is called, or for some seconds. Gives back a promise of the film and what ends it. */
export function film({ front, zoom, seconds = 60, width = 720, height = 1280 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), c = canvas.getContext('2d'), Recorder = window.MediaRecorder
  const type = ['video/mp4', 'video/webm'].find(one => Recorder?.isTypeSupported(one))
  if (!type || !canvas.captureStream) return { stop() {}, done: Promise.reject(new Error('This browser can’t record')) }
  const recorder = new Recorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 3000000 }), parts = [], started = performance.now()
  const timer = setInterval(() => see(c, { front, zoom: typeof zoom === 'function' ? zoom() : zoom }), 33)
  see(c, { front })
  recorder.ondataavailable = ({ data }) => parts.push(data)
  const done = new Promise(finish => { recorder.onstop = () => { clearInterval(timer); finish({ blob: new Blob(parts, { type }), width, height, duration: performance.now() - started }) } })
  recorder.start()
  const stop = () => { if (recorder.state !== 'inactive') recorder.stop() }
  setTimeout(stop, Math.max(0.3, seconds) * 1000)
  return { stop, done }
}
