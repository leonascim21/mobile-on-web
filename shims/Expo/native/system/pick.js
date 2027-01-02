// Choosing photos and videos, and taking them, as iOS does it for an app.
import { useEffect, useMemo, useRef, useState } from 'react'
import { addBlob, caches, disk, endingOf, newName, pathOf, toBase64, typeOf } from './disk'
import { fileOf, measure, photos, thumbnail, toFile } from './photos'
import { film, see, shoot, takePicture } from './scene'
import { Bar, bottom, choose, Glyph, Sheet, show, top } from './ui'

const folder = `${caches}ImagePicker/`
/** Films that only exist once someone chooses them: making one takes as long as it is. */
const clips = [{ id: 'clip-1', type: 'video', film: {}, duration: 4 }, { id: 'clip-2', type: 'video', film: { front: true }, duration: 3 }]
const clipPicture = clip => (clip.picture ??= takePicture({ ...clip.film, width: 240, height: 320 }).toDataURL('image/jpeg'))

function Photos({ leave, images, videos, limit }) {
  const [chosen, set] = useState([]), [busy, setBusy] = useState(false), many = limit !== 1
  const all = useMemo(() => [...videos ? [...clips, ...photos().filter(one => one.type === 'video')] : [], ...images ? photos().filter(one => one.type === 'photo') : []], [])
  const end = list => { setBusy(true); Promise.all(list.map(toAsset)).then(leave, () => setBusy(false)) }
  const tap = one => {
    if (!many) return end([one])
    set(before => (before.includes(one) ? before.filter(other => other !== one) : limit && before.length >= limit ? before : [...before, one]))
  }
  const own = async () => {
    const files = await choose({ accept: [images && 'image/*', videos && 'video/*'].filter(Boolean).join(','), multiple: many })
    if (files.length) end((limit ? files.slice(0, limit) : files).map(file => ({ file })))
  }
  return (
    <>
      <Bar title="Photos" under={many && limit ? `Select up to ${limit}` : undefined} onCancel={() => leave([])} done={many ? 'Add' : undefined} disabled={!chosen.length || busy} onDone={() => end(chosen)} />
      <div className="body" style={{ paddingBottom: 96 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
          {all.map(one => (
            <button key={one.id} aria-label={one.type === 'video' ? 'Video' : 'Photo'} aria-pressed={chosen.includes(one)} onClick={() => tap(one)}
              style={{ position: 'relative', aspectRatio: '1', background: `center / cover url("${one.film ? clipPicture(one) : thumbnail(one)}")` }}>
              {one.type === 'video' && <span className="small" style={{ position: 'absolute', right: 6, bottom: 4, color: '#fff', fontWeight: 600, textShadow: '0 0 4px rgba(0,0,0,.6)' }}>0:{String(Math.round(one.duration ?? 0)).padStart(2, '0')}</span>}
              {chosen.includes(one) && <span style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,.25)' }}><i style={{ position: 'absolute', right: 6, bottom: 6, width: 24, height: 24, borderRadius: 12, background: 'var(--blue)', border: '1.5px solid #fff', color: '#fff', font: '600 13px/21px -apple-system, "Demo Sans", system-ui', textAlign: 'center' }}>{chosen.indexOf(one) + 1}</i></span>}
            </button>
          ))}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: `calc(${bottom} + 8px)`, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
        <button className="round" onClick={own} style={{ display: 'flex', gap: 8, padding: '0 20px', pointerEvents: 'auto' }}><Glyph name="folder" size={20} />Your Own Files</button>
      </div>
      {busy && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.25)', zIndex: 4 }}><Spinner /></div>}
    </>
  )
}

export const Spinner = ({ size = 37, colour = '#fff' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" stroke={colour} strokeWidth="3" strokeLinecap="round" role="progressbar" aria-label="Loading">
    <style>{'@keyframes over-turn { to { transform: rotate(360deg) } }'}</style>
    <g style={{ transformOrigin: '16px 16px', animation: 'over-turn .8s steps(8) infinite' }}>{Array.from({ length: 8 }, (_, index) => <path key={index} d="M16 3v6" opacity={0.15 + index * 0.12} transform={`rotate(${index * 45} 16 16)`} />)}</g>
  </svg>
)

/** The chosen thing as a file of its own, which the app may do with as it likes. */
async function toAsset(one) {
  if (one.file) {
    const mimeType = one.file.type || typeOf(one.file.name), type = /^video/.test(mimeType) ? 'video' : 'image'
    const uri = await addBlob(folder, one.file, newName(endingOf(mimeType) === 'bin' ? one.file.name.split('.').pop() : endingOf(mimeType)))
    const { width, height, duration } = await measure(uri, type)
    return { assetId: null, uri, width, height, duration: type === 'video' ? duration * 1000 : null, type, fileName: one.file.name, mimeType }
  }
  if (one.film) {
    const { blob, width, height, duration } = await film({ ...one.film, seconds: one.duration }).done
    return { assetId: one.id, uri: await addBlob(folder, blob, newName(endingOf(blob.type))), width, height, duration, type: 'video', fileName: `IMG_2130.${endingOf(blob.type).toUpperCase()}`, mimeType: blob.type }
  }
  const from = pathOf(await fileOf(one)), name = newName(one.name.split('.').pop().toLowerCase())
  disk.makeFolder(pathOf(folder), { all: true })
  disk.copy(from, pathOf(folder + name))
  return { assetId: one.id, uri: folder + name, width: one.width, height: one.height, duration: one.type === 'video' ? (one.duration ?? 0) * 1000 : null, type: one.type === 'video' ? 'video' : 'image', fileName: one.name, mimeType: typeOf(one.name) }
}

/** Lets someone choose: nothing of it if they close the sheet. `limit` is 1 for one, and 0 for as many as they like. */
export const pickPhotos = ({ images = true, videos = false, limit = 1 }) => show(close => <Sheet close={close} otherwise={[]}>{leave => <Photos {...{ leave, images, videos, limit }} />}</Sheet>)

/** What the camera sees, as long as it is there. */
export function View({ front, zoom = 1, paused, mirror = front, style }) {
  const canvas = useRef(null), now = useRef({})
  now.current = { front, zoom, paused }
  useEffect(() => {
    const c = canvas.current.getContext('2d')
    let frame
    const draw = () => {
      const { clientWidth, clientHeight } = c.canvas, by = Math.min(2, window.devicePixelRatio || 1)
      if (clientWidth && !(now.current.paused && frame)) {
        const width = Math.round(clientWidth * by), height = Math.round(clientHeight * by)
        if (c.canvas.width !== width || c.canvas.height !== height) Object.assign(c.canvas, { width, height })
        see(c, now.current)
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: mirror ? 'scaleX(-1)' : undefined, ...style }} />
}

const clock = seconds => `00:${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function Camera({ leave, images, videos, front: first, seconds }) {
  const [front, setFront] = useState(first), [isVideo, setVideo] = useState(!images), [taken, setTaken] = useState(), [since, setSince] = useState(0), filming = useRef(null), [, tick] = useState(0)
  useEffect(() => { if (!since) return; const timer = setInterval(() => tick(one => one + 1), 250); return () => clearInterval(timer) }, [since])
  const press = async () => {
    if (isVideo) {
      if (filming.current) return filming.current.stop()
      filming.current = film({ front, seconds })
      setSince(Date.now())
      const made = await filming.current.done.catch(() => undefined)
      filming.current = null
      setSince(0)
      if (made) setTaken({ ...made, url: URL.createObjectURL(made.blob), type: 'video' })
    } else {
      const made = await shoot({ front, mirror: front })
      setTaken({ ...made, url: URL.createObjectURL(made.blob), type: 'image' })
    }
  }
  const use = async () => {
    const { blob, width, height, duration, type } = taken
    leave([{ assetId: null, uri: await addBlob(folder, blob, newName(endingOf(blob.type))), width, height, duration: type === 'video' ? duration : null, type, fileName: null, mimeType: blob.type }])
  }
  const words = { color: '#fff', height: 44, padding: '0 8px', fontSize: 18 }
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#000', color: '#fff', paddingTop: top }}>
      <div style={{ height: 44, display: 'grid', placeItems: 'center' }}>{isVideo && !taken && <span style={{ padding: '2px 8px', borderRadius: 5, background: since ? '#ff3b30' : 'transparent', fontVariantNumeric: 'tabular-nums' }}>{clock(since ? (Date.now() - since) / 1000 : 0)}</span>}</div>
      <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
        {!taken ? <View front={front} /> : taken.type === 'video' ? <video src={taken.url} autoPlay loop muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <img src={taken.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
      {!taken && <div style={{ display: 'flex', justifyContent: 'center', gap: 20, height: 40, alignItems: 'center', fontSize: 13, fontWeight: 600, letterSpacing: 0 }}>{[videos && ['VIDEO', true], images && ['PHOTO', false]].filter(Boolean).map(([name, value]) => <button key={name} onClick={() => !since && setVideo(value)} style={{ color: isVideo === value ? '#ffd60a' : '#fff' }}>{name}</button>)}</div>}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `12px 20px calc(${bottom} + 16px)`, minHeight: 110 }}>
        {taken ? <><button style={words} onClick={() => setTaken()}>Retake</button><button style={words} onClick={use}>{taken.type === 'video' ? 'Use Video' : 'Use Photo'}</button></> : (
          <>
            <button style={{ ...words, width: 80, textAlign: 'left', visibility: since ? 'hidden' : 'visible' }} onClick={() => leave([])}>Cancel</button>
            <button aria-label={isVideo ? (since ? 'Stop' : 'Record') : 'Take Picture'} onClick={press} style={{ width: 72, height: 72, borderRadius: 36, border: '4px solid #fff', padding: 3, display: 'grid', placeItems: 'center' }}>
              <span style={{ width: since ? 30 : 58, height: since ? 30 : 58, borderRadius: since ? 7 : 29, background: isVideo ? '#ff3b30' : '#fff', transition: 'all .25s' }} />
            </button>
            <span style={{ width: 80, display: 'flex', justifyContent: 'flex-end' }}><button aria-label="Flip Camera" onClick={() => setFront(!front)} style={{ width: 48, height: 48, borderRadius: 24, background: 'rgba(120,120,128,.36)', display: 'grid', placeItems: 'center', color: '#fff' }}><Glyph name="turn" size={26} /></button></span>
          </>
        )}
      </div>
    </div>
  )
}
export const takePhoto = ({ images = true, videos = false, front = false, seconds }) => show(close => <Sheet close={close} kind="full" locked>{leave => <Camera {...{ leave, images, videos, front, seconds }} />}</Sheet>)

/** "Move and Scale": iOS itself always cuts out a square, and other packages any `ratio` of width to height. */
function Cutter({ leave, url, width, height, round, ratio }) {
  const side = useRef(null), [size, setSize] = useState(0), [at, set] = useState({ zoom: 1, x: 0, y: 0 }), held = useRef(new Map()), tall = size / ratio
  useEffect(() => setSize(Math.min(side.current.clientWidth, (side.current.parentNode.clientHeight - 180) * ratio)), [])
  const fits = Math.max(size / width, tall / height)
  const limit = ({ zoom, x, y }) => {
    const near = Math.min(6, Math.max(1, zoom)), w = Math.max(0, (width * fits * near - size) / 2), h = Math.max(0, (height * fits * near - tall) / 2)
    return { zoom: near, x: Math.min(w, Math.max(-w, x)), y: Math.min(h, Math.max(-h, y)) }
  }
  const move = event => {
    const before = held.current.get(event.pointerId)
    if (!before) return
    const others = [...held.current].filter(([id]) => id !== event.pointerId).map(([, one]) => one), next = { x: event.clientX, y: event.clientY }
    held.current.set(event.pointerId, next)
    const far = point => (others[0] ? Math.hypot(point.x - others[0].x, point.y - others[0].y) : 1)
    set(now => limit({ zoom: now.zoom * far(next) / far(before), x: now.x + (next.x - before.x) / (others.length + 1), y: now.y + (next.y - before.y) / (others.length + 1) }))
  }
  const letGo = event => held.current.delete(event.pointerId)
  const wide = width * fits * at.zoom, high = height * fits * at.zoom
  const done = () => { const by = fits * at.zoom; leave({ x: (wide / 2 - size / 2 - at.x) / by, y: (high / 2 - tall / 2 - at.y) / by, width: size / by, height: tall / by }) }
  return (
    <div style={{ flex: 1, position: 'relative', background: '#000', color: '#fff', overflow: 'hidden', touchAction: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
      onPointerDown={event => { if (!event.target.closest('button')) { event.currentTarget.setPointerCapture(event.pointerId); held.current.set(event.pointerId, { x: event.clientX, y: event.clientY }) } }} onPointerMove={move} onPointerUp={letGo} onPointerCancel={letGo}
      onWheel={event => set(now => limit({ ...now, zoom: now.zoom * Math.exp(-event.deltaY / 400) }))}>
      <div style={{ position: 'absolute', top: `calc(${top} + 14px)`, left: 0, right: 0, textAlign: 'center', fontWeight: 600, zIndex: 2 }}>Move and Scale</div>
      <div ref={side} style={{ position: 'relative', width: size || '100%', height: tall, alignSelf: 'center' }}>
        {size > 0 && <img src={url} alt="" draggable={false} style={{ position: 'absolute', maxWidth: 'none', width: wide, height: high, left: (size - wide) / 2 + at.x, top: (tall - high) / 2 + at.y }} />}
        <div style={{ position: 'absolute', inset: 0, boxShadow: '0 0 0 2000px rgba(0,0,0,.6)', border: '1px solid rgba(255,255,255,.7)', borderRadius: round ? '50%' : 0 }} />
      </div>
      <div style={{ position: 'absolute', bottom: `calc(${bottom} + 20px)`, left: 24, right: 24, display: 'flex', justifyContent: 'space-between', fontSize: 18 }}><button onClick={() => leave(null)}>Cancel</button><button onClick={done}>Choose</button></div>
    </div>
  )
}

/** Comes back with the part's place in the picture, as `cutAt`. `size` is how large it should be, if that matters. */
export async function cut(asset, { round, quality, ratio = 1, size }) {
  const blob = new Blob([disk.read(pathOf(asset.uri))], { type: asset.mimeType }), url = URL.createObjectURL(blob)
  const part = await show(close => <Sheet close={close} kind="full" otherwise={null} locked>{leave => <Cutter {...{ leave, url, round, ratio }} width={asset.width} height={asset.height} />}</Sheet>)
  if (!part) return null
  const image = await loadImage(url), canvas = Object.assign(document.createElement('canvas'), size ?? { width: Math.round(part.width), height: Math.round(part.height) })
  canvas.getContext('2d').drawImage(image, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height)
  return { ...await again(asset, canvas, quality), cutAt: part }
}
export async function loadImage(url) { const image = new window.Image(); image.src = url; await image.decode(); return image }
/** Saves it anew, as JPEG. */
export async function again(asset, canvas, quality = 1) {
  const blob = await toFile(canvas, 'image/jpeg', quality)
  return { ...asset, uri: await addBlob(folder, blob, newName('jpg')), width: canvas.width, height: canvas.height, mimeType: 'image/jpeg' }
}
export async function compress(asset, quality) {
  const image = await loadImage(URL.createObjectURL(new Blob([disk.read(pathOf(asset.uri))], { type: asset.mimeType }))), canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight })
  canvas.getContext('2d').drawImage(image, 0, 0)
  return again(asset, canvas, quality)
}
export const withDetails = (asset, { base64, exif }) => {
  const bytes = disk.read(pathOf(asset.uri))
  return { ...asset, fileSize: bytes.length, base64: base64 && asset.type === 'image' ? toBase64(bytes) : null, exif: exif ? { PixelXDimension: asset.width, PixelYDimension: asset.height, Orientation: 1, ColorSpace: 1 } : null, pairedVideoAsset: null }
}
