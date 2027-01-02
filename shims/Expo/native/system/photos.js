// The photo library: a few pictures that are painted here, and what the app or the visitor adds to them.
import { Emitter, kept, newId, numbers } from '../base'
import { add, addBlob, disk, endingOf, lend, pathOf } from './disk'

const mix = (a, b, by) => { const [x, y] = [a, b].map(one => one.match(/\w\w/g).map(part => Number.parseInt(part, 16))); return `rgb(${x.map((part, index) => Math.round(part + (y[index] - part) * by))})` }
const fade = (c, colours, x0, y0, x1, y1) => { const all = c.createLinearGradient(x0, y0, x1, y1); colours.forEach((one, index) => all.addColorStop(index / (colours.length - 1), one)); return all }
const glow = (c, colour, x, y, size) => {
  const all = c.createRadialGradient(x, y, 0, x, y, size)
  all.addColorStop(0, colour)
  all.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = all
  c.fillRect(x - size, y - size, size * 2, size * 2)
}
const disc = (c, x, y, size, colour) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, size, 0, 7); c.fill() }

/** The line of a hill: waves of less and less size. */
function ridge(next, rough) {
  const waves = Array.from({ length: 7 }, (_, index) => [next() * 7, (index + 1) ** 1.6 * (1.3 + next()), 1 / (index + 1) ** rough])
  return x => waves.reduce((sum, [start, often, high]) => sum + Math.sin(start + x * often) * high, 0) / 2
}

const scenes = {
  mountains(c, w, h, next, { sky, far, near, sun = [0.68, 0.3], rough = 1.1 }) {
    c.fillStyle = fade(c, sky, 0, 0, 0, h * 0.75)
    c.fillRect(0, 0, w, h)
    glow(c, 'rgba(255,240,210,.85)', w * sun[0], h * sun[1], w * 0.5)
    disc(c, w * sun[0], h * sun[1], w * 0.035, 'rgba(255,252,240,.95)')
    for (let layer = 0; layer < 6; layer++) {
      const line = ridge(next, rough), base = h * (0.42 + layer * 0.095), high = h * (0.1 - layer * 0.008)
      c.beginPath()
      c.moveTo(0, h)
      for (let x = 0; x <= w; x += 3) c.lineTo(x, base - line((x / w) * 1.6) * high)
      c.lineTo(w, h)
      c.fillStyle = fade(c, [mix(far, near, layer / 5), mix(far, near, Math.max(0, layer / 5 - 0.28))], 0, base - high, 0, base + h * 0.22)
      c.fill()
    }
  },
  sea(c, w, h, next, { sky, water, sun = 0.5 }) {
    const line = h * 0.56
    c.fillStyle = fade(c, sky, 0, 0, 0, line)
    c.fillRect(0, 0, w, line)
    glow(c, 'rgba(255,225,170,.95)', w * sun, line - h * 0.07, w * 0.6)
    disc(c, w * sun, line - h * 0.07, w * 0.055, '#fff6dc')
    c.fillStyle = fade(c, water, 0, line, 0, h)
    c.fillRect(0, line, w, h)
    for (let index = 0; index < 900; index++) {
      const deep = next() ** 1.7, y = line + deep * (h - line), x = w * sun + (next() - 0.5) * w * (0.12 + deep * 0.8), long = w * (0.012 + deep * 0.09) * next()
      c.fillStyle = `rgba(255,${225 - deep * 50 | 0},${180 - deep * 60 | 0},${0.5 - deep * 0.35})`
      c.fillRect(x - long / 2, y, long, 1 + deep * 4)
    }
  },
  woods(c, w, h, next, { mist, tree }) {
    c.fillStyle = fade(c, [mist[0], mist[1]], 0, 0, 0, h)
    c.fillRect(0, 0, w, h)
    glow(c, 'rgba(255,250,220,.8)', w * 0.35, h * 0.2, w * 0.8)
    for (let layer = 0; layer < 5; layer++) {
      const by = layer / 4, ground = h * (0.72 + by * 0.14)
      c.fillStyle = mix(mist[2], tree, by)
      for (let index = 0; index < 15 - layer * 2; index++) {
        const x = next() * w, wide = w * (0.012 + by * 0.03) * (0.6 + next()), lean = (next() - 0.5) * w * 0.03
        c.beginPath(); c.moveTo(x, -5); c.lineTo(x + wide * 0.7, -5); c.lineTo(x + wide * 1.1 + lean, ground + 9); c.lineTo(x - wide * 0.2 + lean, ground + 9); c.fill()
        for (let twig = 0; twig < 26; twig++) {
          const y = next() * h * 0.5, long = w * 0.11 * next(), side = next() > 0.5 ? 1 : -1
          c.globalAlpha = 0.16
          c.beginPath(); c.ellipse(x + side * long, y + long * 0.3, long, long * 0.32, side * 0.35, 0, 7); c.fill()
          c.globalAlpha = 1
        }
      }
      const line = ridge(next, 1.4)
      c.beginPath(); c.moveTo(0, h)
      for (let x = 0; x <= w; x += 5) c.lineTo(x, ground - line(x / w) * h * 0.02)
      c.lineTo(w, h); c.fill()
      c.fillStyle = `rgba(255,255,240,${0.12 - by * 0.1})`
      c.fillRect(0, 0, w, h)
    }
  },
  city(c, w, h, next, { sky, house, light }) {
    const line = h * 0.68
    c.fillStyle = fade(c, sky, 0, 0, 0, line)
    c.fillRect(0, 0, w, line)
    for (let layer = 0; layer < 3; layer++) {
      for (let x = -10; x < w;) {
        const wide = w * (0.05 + next() * 0.07), high = h * (0.16 + next() ** 2 * 0.36) * (1 - layer * 0.17), top = line - high
        c.fillStyle = mix(house[0], house[1], layer / 2)
        c.fillRect(x, top, wide, high + 1)
        if (next() > 0.75) c.fillRect(x + wide / 2 - 1.5, top - h * 0.05, 3, h * 0.05)
        const step = w * 0.0125
        for (let y = top + step; y < line - step; y += step * 1.5) for (let at = x + step * 0.7; at < x + wide - step; at += step) {
          if (next() > 0.62 - layer * 0.12) { c.fillStyle = light[next() * light.length | 0]; c.globalAlpha = 0.25 + next() * 0.7 * (layer + 1) / 3; c.fillRect(at, y, step * 0.55, step * 0.75); c.globalAlpha = 1 }
        }
        x += wide + next() * w * 0.012
      }
    }
    // The river shows the same, upside down.
    c.save()
    c.translate(0, line * 2)
    c.scale(1, -1)
    c.filter = `blur(${w * 0.006}px) brightness(.6)`
    c.drawImage(c.canvas, 0, line - (h - line), w, h - line, 0, line - (h - line), w, h - line)
    c.restore()
    c.filter = 'none'
    for (let index = 0; index < 220; index++) { c.fillStyle = 'rgba(0,0,15,.18)'; c.fillRect(next() * w, line + next() * (h - line), w * 0.2 * next(), 2) }
  },
  dunes(c, w, h, next, { sky, lit, dark }) {
    c.fillStyle = fade(c, sky, 0, 0, 0, h * 0.5)
    c.fillRect(0, 0, w, h)
    for (let layer = 0; layer < 5; layer++) {
      const line = ridge(next, 2.6), base = h * (0.36 + layer * 0.13), at = x => base - line((x / w) * 0.9) * h * 0.075
      c.beginPath(); c.moveTo(0, h)
      for (let x = 0; x <= w; x += 4) c.lineTo(x, at(x))
      c.lineTo(w, h)
      c.fillStyle = fade(c, [lit, mix(lit, dark, 0.45)], 0, base - h * 0.07, w * 0.5, h)
      c.fill()
      c.beginPath(); c.moveTo(w, at(w))
      for (let x = w; x >= 0; x -= 4) c.lineTo(x, at(x))
      for (let x = 0; x <= w; x += 4) c.lineTo(x, at(x) + h * (0.02 + 0.16 * Math.max(0, Math.sin(x / w * 5 + layer * 2.1))))
      c.fillStyle = `rgba(70,25,20,${0.2 + layer * 0.05})`
      c.fill()
    }
  },
  flower(c, w, h, next, { ground, petal, heart }) {
    c.fillStyle = fade(c, ground, 0, 0, w, h)
    c.fillRect(0, 0, w, h)
    for (let index = 0; index < 46; index++) { c.globalAlpha = 0.07 + next() * 0.12; disc(c, next() * w, next() * h, w * (0.03 + next() * 0.11), index % 3 ? '#fffde0' : petal[0]) }
    c.globalAlpha = 1
    const x = w * 0.52, y = h * 0.46, size = Math.min(w, h) * 0.4
    c.strokeStyle = '#3f6b2c'; c.lineWidth = w * 0.018
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - w * 0.02, h * 0.8, x - w * 0.1, h * 1.05); c.stroke()
    for (let ring = 0; ring < 3; ring++) for (let index = 0; index < 15; index++) {
      c.save()
      c.translate(x, y)
      c.rotate((index + ring * 0.37) / 15 * Math.PI * 2 + next() * 0.06)
      const long = size * (1 - ring * 0.2) * (0.94 + next() * 0.1)
      c.fillStyle = fade(c, [petal[1], petal[0], petal[2]], 0, 0, long, 0)
      c.shadowColor = 'rgba(40,0,20,.3)'; c.shadowBlur = w * 0.012
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(long * 0.4, -long * 0.19, long * 0.9, -long * 0.17, long, 0); c.bezierCurveTo(long * 0.9, long * 0.17, long * 0.4, long * 0.19, 0, 0); c.fill()
      c.restore()
    }
    for (let index = 0; index < 420; index++) { const far = Math.sqrt(index / 420) * size * 0.25, turn = index * 2.39996; disc(c, x + Math.cos(turn) * far, y + Math.sin(turn) * far, size * 0.014, mix(heart[0], heart[1], index / 420)) }
  },
  coffee(c, w, h, next, { table, cup }) {
    c.fillStyle = table[0]
    c.fillRect(0, 0, w, h)
    for (let index = 0; index < 260; index++) { c.strokeStyle = mix(table[0], table[1], next()); c.globalAlpha = 0.25; c.lineWidth = 1 + next() * 4; const y = next() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 14 * next(), w * 0.7, y - 14 * next(), w, y + 6 * next()); c.stroke() }
    c.globalAlpha = 1
    const x = w * 0.5, y = h * 0.48, size = Math.min(w, h) * 0.36, all = [[1.02, cup[1]], [0.99, cup[0]], [0.7, cup[1]]]
    c.shadowColor = 'rgba(30,12,0,.5)'; c.shadowBlur = size * 0.2; c.shadowOffsetY = size * 0.08
    for (const [part, colour] of all) disc(c, x, y, size * part, colour)
    c.save(); c.translate(x, y); c.rotate(-0.5); c.fillStyle = cup[0]; c.fillRect(size * 0.5, -size * 0.075, size * 0.42, size * 0.15); c.restore()
    disc(c, x, y, size * 0.66, cup[0])
    c.shadowColor = 'transparent'
    const foam = c.createRadialGradient(x - size * 0.1, y - size * 0.1, size * 0.1, x, y, size * 0.58)
    foam.addColorStop(0, '#c98d55'); foam.addColorStop(0.8, '#a9693a'); foam.addColorStop(1, '#6f3e1e')
    disc(c, x, y, size * 0.58, foam)
    c.fillStyle = '#f6e7d2'
    for (let leaf = 0; leaf < 6; leaf++) { const up = size * (0.34 - leaf * 0.125), wide = size * (0.34 - Math.abs(leaf - 2) * 0.05); c.beginPath(); c.moveTo(x, y + up + size * 0.06); c.bezierCurveTo(x - wide, y + up, x - wide, y + up - size * 0.16, x, y + up - size * 0.03); c.bezierCurveTo(x + wide, y + up - size * 0.16, x + wide, y + up, x, y + up + size * 0.06); c.fill() }
  },
  balloons(c, w, h, next, { sky, colours }) {
    scenes.mountains(c, w, h, next, { sky, far: '#9fb7c9', near: '#3f6350', sun: [0.2, 0.34], rough: 1.5 })
    for (const [x, y, size] of [[0.66, 0.25, 0.15], [0.3, 0.16, 0.075], [0.86, 0.47, 0.055], [0.43, 0.4, 0.045]]) {
      const s = w * size, px = w * x, py = h * y
      c.save()
      c.beginPath(); c.moveTo(px - s * 0.3, py + s * 1.25); c.bezierCurveTo(px - s * 1.5, py + s * 0.1, px - s * 1.1, py - s * 1.1, px, py - s * 1.1); c.bezierCurveTo(px + s * 1.1, py - s * 1.1, px + s * 1.5, py + s * 0.1, px + s * 0.3, py + s * 1.25)
      c.clip()
      for (let part = 0; part < 8; part++) { c.fillStyle = colours[part % colours.length]; const from = Math.cos(part / 8 * Math.PI), to = Math.cos((part + 1) / 8 * Math.PI); c.fillRect(px - from * s * 1.3, py - s * 1.2, (from - to) * s * 1.3 + 1, s * 2.6) }
      c.fillStyle = fade(c, ['rgba(255,255,255,.35)', 'rgba(0,0,0,0)', 'rgba(20,0,40,.4)'], px - s, 0, px + s, 0)
      c.fillRect(px - s * 1.5, py - s * 1.3, s * 3, s * 3)
      c.restore()
      c.strokeStyle = '#4b3a2a'; c.lineWidth = Math.max(1, s * 0.03)
      for (const side of [-1, 1]) { c.beginPath(); c.moveTo(px + side * s * 0.28, py + s * 1.25); c.lineTo(px + side * s * 0.15, py + s * 1.6); c.stroke() }
      c.fillStyle = '#7a5330'; c.fillRect(px - s * 0.18, py + s * 1.58, s * 0.36, s * 0.26)
    }
  },
}

/** Which scene, how large, and how many days ago. */
const pictures = [
  ['mountains', 1200, 1600, 1, { sky: ['#2b3a67', '#b0627a', '#f6b98c'], far: '#c98f9a', near: '#1f2340' }],
  ['coffee', 1200, 1600, 2, { table: ['#7b4f2e', '#4a2c17'], cup: ['#fbf8f2', '#dcd5c8'] }],
  ['sea', 1600, 1200, 5, { sky: ['#31416f', '#d9697a', '#ffc27d'], water: ['#b0606f', '#1c2545'], sun: 0.62 }],
  ['city', 1200, 1600, 9, { sky: ['#0c1230', '#34336b', '#c0637b'], house: ['#3c3b66', '#10122a'], light: ['#ffdf9e', '#ffc46b', '#fff3d6', '#9fd0ff'] }],
  ['flower', 1200, 1200, 14, { ground: ['#6f9a4a', '#2f5a33'], petal: ['#f48fb5', '#c43d78', '#fde3ee'], heart: ['#8a4b12', '#f7c443'] }],
  ['balloons', 1200, 1600, 21, { sky: ['#4f8fd0', '#a9d2ee', '#ffe9c9'], colours: ['#e4572e', '#f3b61f', '#f7f0e3', '#2e6f95'] }],
  ['woods', 1200, 1600, 33, { mist: ['#dfe8c9', '#8fab83', '#b9cba6'], tree: '#1d3324' }],
  ['dunes', 1600, 1200, 47, { sky: ['#5aa2d8', '#cfe5ef'], lit: '#f0b070', dark: '#8b3f24' }],
  ['mountains', 1600, 1200, 60, { sky: ['#4a8ccb', '#a8d3ef', '#eaf4f7'], far: '#a9c4d6', near: '#24505a', sun: [0.2, 0.2], rough: 0.95 }],
  ['flower', 1200, 1600, 78, { ground: ['#3b5f8a', '#22395c'], petal: ['#ffd84d', '#f39c12', '#fff3b0'], heart: ['#3a1d0a', '#a5601f'] }],
  ['sea', 1200, 1600, 96, { sky: ['#4f9bd9', '#a8dbf2', '#fdf3d0'], water: ['#4cb8c4', '#0d5c7d'], sun: 0.3 }],
  ['city', 1600, 1200, 120, { sky: ['#1a2a52', '#e08a6b', '#ffd59a'], house: ['#8a6a7d', '#2c2a44'], light: ['#ffe9b8', '#ffd27a'] }],
]

export function paint(index, width, height) {
  const [scene, w, h, , colours] = pictures[index], canvas = Object.assign(document.createElement('canvas'), { width: width ?? w, height: height ?? h }), c = canvas.getContext('2d')
  scenes[scene](c, canvas.width, canvas.height, numbers(index * 97 + 5), colours)
  // A lens lets less light in at its edges.
  const shade = c.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.35, canvas.width / 2, canvas.height / 2, canvas.height * 0.85)
  shade.addColorStop(0, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,.28)')
  c.fillStyle = shade
  c.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}
export const toFile = (canvas, type = 'image/jpeg', quality = 0.86) => new Promise(done => canvas.toBlob(done, type, quality))

const roll = 'file:///var/mobile/Media/DCIM/100APPLE/', day = 86400000
/** What each one is called, without drawing it. Those of the demo come first in time. */
const painted = pictures.map(([, width, height, ago], index) => ({ id: `${(index + 161).toString(16).toUpperCase()}E4D0C2-7B1F-4C36-9A85-D20F6B3C${(7000 + index * 13).toString()}/L0/001`, painted: index, name: `IMG_${2140 - index * 7}.JPG`, type: 'photo', width, height, ago }))

export const library = new Emitter()
const read = () => kept.get('photos', { added: [], removed: [], liked: [], albums: [] })
const write = now => { kept.set('photos', now); library.emit('change') }
const started = kept.get('photos-since') ?? Date.now()
kept.set('photos-since', started)

/** All photos and videos, newest first. */
export function photos() {
  const { added, removed, liked } = read()
  return [...added, ...painted.map(({ ago, ...one }) => ({ ...one, time: started - ago * day + 3600000 * (ago % 7), uri: roll + one.name }))]
    .filter(one => !removed.includes(one.id)).map(one => ({ ...one, liked: liked.includes(one.id) })).sort((a, b) => b.time - a.time)
}
/** The file of one, which is painted the first time that someone wants to have it. */
export async function fileOf(photo) {
  if (!disk.isFile(pathOf(photo.uri)) && photo.painted !== undefined) await addBlob(roll, await toFile(paint(photo.painted)), photo.name)
  return photo.uri
}
export const ready = async list => { for (const one of list) await fileOf(one); return list }

/** How large a picture or video is, and how long. */
export function measure(uri, type) {
  const address = /^file:/.test(uri) ? lend(uri) : uri
  return new Promise(done => {
    const nothing = () => done({ width: 0, height: 0, duration: 0 })
    setTimeout(nothing, 8000)
    if (type === 'video' || type === 'audio') {
      const video = Object.assign(document.createElement('video'), { preload: 'metadata', muted: true, onerror: nothing })
      video.onloadedmetadata = () => done({ width: video.videoWidth, height: video.videoHeight, duration: Number.isFinite(video.duration) ? video.duration : 0 })
      video.src = address
    } else {
      const image = Object.assign(new window.Image(), { onerror: nothing })
      image.onload = () => done({ width: image.naturalWidth, height: image.naturalHeight, duration: 0 })
      image.src = address
    }
  })
}

let saving = Promise.resolve()
/** One after the other, as each is named after those that are there. */
export function save(...what) {
  const made = saving.then(() => keep(...what))
  saving = made.catch(() => {})
  return made
}
async function keep(bytes, mime, more) {
  const { added, removed } = read(), type = /^video/.test(mime) ? 'video' : /^audio/.test(mime) ? 'audio' : 'photo', name = `IMG_${2141 + added.length + removed.length}.${endingOf(mime).toUpperCase().replace('JPEG', 'JPG')}`
  const uri = add(roll, bytes, name), id = `${newId()}/L0/001`
  const one = { id, name, type, ...await measure(uri, type), time: Date.now(), uri, ...more }, now = read()
  write({ ...now, added: [one, ...now.added] })
  return one
}
export function remove(ids) {
  const now = read()
  for (const one of now.added) if (ids.includes(one.id)) disk.remove(pathOf(one.uri))
  write({ ...now, added: now.added.filter(one => !ids.includes(one.id)), removed: [...now.removed, ...ids], albums: now.albums.map(one => ({ ...one, ids: one.ids.filter(id => !ids.includes(id)) })) })
}
export function like(id, isLiked) { const now = read(); write({ ...now, liked: isLiked ? [...new Set([...now.liked, id])] : now.liked.filter(one => one !== id) }) }
/** Albums of the app's own: `{ id, title, ids }`. `change` gets them and gives back what they are then. */
export const albums = () => read().albums
export const setAlbums = change => { const now = read(); write({ ...now, albums: change(now.albums) }) }

const small = new Map()
/** A small picture of one, for a grid. */
export function thumbnail(photo) {
  if (photo.painted === undefined) return lend(photo.uri)
  if (!small.has(photo.id)) small.set(photo.id, paint(photo.painted, Math.round(photo.width / 5), Math.round(photo.height / 5)).toDataURL('image/jpeg', 0.8))
  return small.get(photo.id)
}
