// The camera as a view of an app: it sees the drawn scene, and what it takes is a real file.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { View as Box } from 'react-native'
import { allow, CodedError, Shared } from '../base'
import { addBlob, caches, endingOf, newName, toBase64 } from './disk'
import { toFile } from './photos'
import { View as Lens } from './pick'
import { film, takePicture } from './scene'
import { glass } from '../../made-for'
import { Glyph, Sheet, show, top } from './ui'

const folder = `${caches}Camera/`
const details = (width, height) => ({ PixelXDimension: width, PixelYDimension: height, Orientation: 1, ColorSpace: 1, LensMake: 'Apple', LensModel: 'iPhone 17 Pro back camera 6.765mm f/1.78', FNumber: 1.78, FocalLength: 6.765 })
async function keep(canvas, { quality = 1, base64, exif, imageType = 'jpg' } = {}) {
  const blob = await toFile(canvas, imageType === 'png' ? 'image/png' : 'image/jpeg', quality), { width, height } = canvas
  return { uri: await addBlob(folder, blob, newName(imageType)), width, height, format: imageType, ...base64 && { base64: toBase64(new Uint8Array(await blob.arrayBuffer())) }, ...exif && { exif: details(width, height) } }
}
/** A picture that wasn’t made a file yet. */
export class Picture extends Shared {
  nativeRefType = 'image'
  constructor(canvas) { super(); Object.assign(this, { canvas, width: canvas.width, height: canvas.height }) }
  savePictureAsync(options) { return keep(this.canvas, options) }
}

/** The one that an app uses, for older packages, which don’t say which one they mean. */
export let current
export const Camera = forwardRef(function Camera({ style, children, facing, type = facing, zoom = 0, active = true, mirror, mode, animateShutter = true, onCameraReady, onMountError, onPictureSaved, onAvailableLensesChanged, onRecordingProgress, pointerEvents, testID, onLayout }, ref) {
  const [paused, pause] = useState(false), [dark, blink] = useState(false), filming = useRef(null), front = type === 'front' || type === 1, now = useRef(), calls = useRef()
  now.current = { front, zoom: 1 + zoom * 7, mirror }
  calls.current ??= {
    async takePicture(options = {}) {
      if (animateShutter) { blink(true); setTimeout(() => blink(false), 90) }
      const made = await keep(takePicture({ ...now.current, mirror: now.current.mirror ?? options.mirror, width: 1206, height: 1608 }), options)
      if (!options.id) return made
      onSaved.current?.({ nativeEvent: { id: options.id, data: made } })
    },
    takePictureRef: async () => new Picture(takePicture({ ...now.current, width: 1206, height: 1608 })),
    async record({ maxDuration } = {}) {
      if (filming.current) throw new CodedError('E_RECORDING_FAILED', 'Camera is already recording')
      filming.current = film({ ...now.current, seconds: maxDuration || undefined })
      const started = Date.now(), timer = setInterval(() => progress.current?.({ nativeEvent: { duration: (Date.now() - started) / 1000, fileSize: (Date.now() - started) * 300, maxDuration } }), 500)
      try {
        const { blob } = await filming.current.done
        return { uri: await addBlob(folder, blob, newName(endingOf(blob.type))) }
      } finally { clearInterval(timer); filming.current = null }
    },
    stopRecording() { filming.current?.stop() }, async toggleRecording() {},
    pausePreview: async () => pause(true), resumePreview: async () => pause(false),
    getAvailablePictureSizes: async () => ['4032x3024', '3840x2160', '1920x1080', '1280x720', '640x480', '352x288', 'Photo', 'High', 'Medium', 'Low'],
    getAvailableLenses: async () => (now.current.front ? ['Front Camera'] : ['Back Camera', 'Back Ultra Wide Camera', 'Back Telephoto Camera', 'Back Triple Camera']),
  }
  const onSaved = useRef(), progress = useRef()
  onSaved.current = onPictureSaved
  progress.current = onRecordingProgress
  useImperativeHandle(ref, () => calls.current)
  useEffect(() => {
    const mine = calls.current
    current = mine
    const timer = setTimeout(() => { onCameraReady?.({ nativeEvent: {} }); mine.getAvailableLenses().then(lenses => onAvailableLensesChanged?.({ nativeEvent: { lenses } })) }, 150)
    return () => { clearTimeout(timer); filming.current?.stop(); if (current === mine) current = undefined }
  }, [])
  return (
    <Box style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]} {...{ pointerEvents, testID, onLayout }}>
      {active !== false && <Lens front={front} zoom={1 + zoom * 7} paused={paused} style={{ opacity: dark ? 0 : 1 }} />}
      {children}
    </Box>
  )
})

const round = { width: 44, height: 44, borderRadius: 22, background: 'rgba(40,40,44,.6)', color: '#fff', display: 'grid', placeItems: 'center' }
let leaveNow
/** iOS’s own scanner. It never finds anything, so it stays until someone closes it. */
export const scan = () => show(close => (
  <Sheet close={close} kind={glass ? 'page' : 'full'} style={{ background: '#000' }}>{leave => {
    leaveNow = leave
    return <div style={{ flex: 1, position: 'relative' }}><Lens /><button aria-label="Close" onClick={() => leave()} style={{ ...round, position: 'absolute', left: 16, top: glass ? 16 : `calc(${top} + 8px)` }}><Glyph name="close" /></button></div>
  }}</Sheet>
))
export const closeScan = () => leaveNow?.()

/** The same with a button: a page that was photographed, or null. */
export const scanPage = () => show(close => (
  <Sheet close={close} kind="full" otherwise={null} locked style={{ background: '#000' }}>{leave => (
    <div style={{ flex: 1, position: 'relative' }}>
      <Lens />
      <button aria-label="Cancel" onClick={() => leave(null)} style={{ ...round, position: 'absolute', left: 16, top: `calc(${top} + 8px)` }}><Glyph name="close" /></button>
      <button aria-label="Take Picture" onClick={async () => leave(await keep(takePicture()))} style={{ position: 'absolute', bottom: 60, left: '50%', marginLeft: -36, width: 72, height: 72, borderRadius: 36, border: '4px solid #fff', padding: 3 }}><span style={{ display: 'block', width: 58, height: 58, borderRadius: 29, background: '#fff' }} /></button>
    </div>
  )}</Sheet>
))

export const permissions = Object.fromEntries(['Camera', 'Microphone', ''].flatMap(kind => ['get', 'request'].map(verb => [`${verb}${kind}PermissionsAsync`, allow()])))
