// The native halves of react-native-camera and react-native-camera-kit, of document scanners, and of what reads texts in pictures. The camera films a drawn scene.
import { forwardRef, useEffect, useRef } from 'react'
import { View } from 'react-native'
import { Camera, current, scanPage } from '../native/system/camera'
import { caches, disk, pathOf, toBase64 } from '../native/system/disk'
import { bytesOf, draw, keep, openPicture } from '../kit/canvas'
import { cssColor } from '../kit/style'
import { provide, provideViews, useCommands } from '../react-native/NativeModules'

const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%' }, coded = (code, message) => Object.assign(new Error(message), { code })

const Type = { front: 1, back: 2 }
const RNCameraView = forwardRef(function RNCameraView({ type, zoom = 0, onCameraReady, onMountError, onTouch, onPictureSaved, style, touchDetectorEnabled, mirrorVideo, ...rest }, ref) {
  const box = useRef(null), camera = useRef(null), last = useRef(0), isFilming = useRef(false)
  useCommands(ref, box, {
    async shoot({ width, quality = 1, base64, exif, mirrorImage, pauseAfterCapture, path, doNotSave } = {}) {
      const isFront = type === Type.front, made = await camera.current.takePicture({ quality, mirror: mirrorImage ?? false, exif }), old = made.uri
      if (pauseAfterCapture) camera.current.pausePreview()
      if (width && width !== made.width) { const other = await keep(draw(await openPicture(old), width, Math.round(made.height * width / made.width)), { folder: `${caches}Camera/`, quality }); Object.assign(made, { uri: other.uri, width: other.width, height: other.height }) }
      if (path) { disk.copy(pathOf(made.uri), pathOf(path)); made.uri = path }
      const answer = { ...!doNotSave && { uri: made.uri }, width: made.width, height: made.height, deviceOrientation: 1, pictureOrientation: 1, ...base64 && { base64: toBase64(await bytesOf(made.uri)) }, ...exif && { exif: { ...made.exif, Orientation: 1, isFront } } }
      onPictureSaved?.({ nativeEvent: { data: answer } })
      return answer
    },
    async film({ maxDuration } = {}) {
      isFilming.current = true
      rest.onRecordingStart?.({ nativeEvent: {} })
      try { const { uri } = await camera.current.record({ maxDuration }); return { uri, deviceOrientation: 1, videoOrientation: 1, codec: 'H264', isRecordingInterrupted: false } } finally { isFilming.current = false; rest.onRecordingEnd?.({ nativeEvent: {} }) }
    },
    endFilm: () => camera.current.stopRecording(), freeze: () => camera.current.pausePreview(), thaw: () => camera.current.resumePreview(), isFilming: () => isFilming.current,
  })
  const tap = ({ nativeEvent: { offsetX: x, offsetY: y }, timeStamp }) => { const isDoubleTap = timeStamp - last.current < 300; last.current = timeStamp; onTouch?.({ nativeEvent: { touchOrigin: { x, y }, isDoubleTap } }) }
  return <View ref={box} style={style}><Camera ref={camera} type={type === Type.front ? 'front' : 'back'} zoom={Math.min(Math.max(zoom, 0), 1)} onCameraReady={onCameraReady} style={fill} />{touchDetectorEnabled && <div onClick={tap} style={fill} />}</View>
})
const order = (...names) => Object.fromEntries(names.map((name, index) => [name, index])), yes = async () => true
const barcodes = { aztec: 'org.iso.Aztec', codabar: 'org.gs1.Codabar', code128: 'org.iso.Code128', code39: 'org.iso.Code39', code39mod43: 'org.iso.Code39Mod43', code93: 'com.intermec.Code93', datamatrix: 'org.iso.DataMatrix', ean13: 'org.gs1.EAN-13', ean8: 'org.gs1.EAN-8', interleaved2of5: 'org.ansi.Interleaved2of5', itf14: 'org.gs1.ITF14', pdf417: 'org.iso.PDF417', qr: 'org.iso.QRCode', upc_e: 'org.gs1.UPC-E' }
const RNCameraManager = {
  Type, FlashMode: order('off', 'on', 'auto', 'torch'), AutoFocus: { on: 2, off: 0 }, WhiteBalance: order('auto', 'sunny', 'cloudy', 'incandescent', 'fluorescent', 'shadow'), VideoQuality: { '2160p': 0, '1080p': 1, '720p': 2, '480p': 3, '4:3': 4, '288p': 5 }, Orientation: { auto: 0, landscapeLeft: 3, landscapeRight: 4, portrait: 1, portraitUpsideDown: 2 },
  VideoCodec: { H264: 'avc1', HEVC: 'hvc1', JPEG: 'jpeg', AppleProRes422: 'apcn', AppleProRes4444: 'ap4h' }, BarCodeType: barcodes, VideoStabilization: { off: 0, standard: 1, cinematic: 2, auto: -1 }, ImageType: order('jpg', 'png'),
  FaceDetection: { Mode: { fast: 0, accurate: 1 }, Landmarks: { all: 1, none: 0 }, Classifications: { all: 1, none: 0 } }, GoogleVisionBarcodeDetection: { BarcodeType: { ...order('ALL'), None: -1, QR_CODE: 256 }, BarcodeMode: order('NORMAL', 'ALTERNATE', 'INVERTED') },
  takePicture: (options, view) => view.shoot(options), record: (options, view) => view.film(options), stopRecording: view => view.endFilm(), pauseRecording() {}, resumeRecording() {}, pausePreview: view => view.freeze(), resumePreview: view => view.thaw(), isRecording: async view => view.isFilming(),
  checkVideoAuthorizationStatus: yes, checkRecordAudioAuthorizationStatus: yes, checkDeviceAuthorizationStatus: yes, hasTorch: yes, getAvailablePictureSizes: async () => ['AVCaptureSessionPresetPhoto', 'AVCaptureSessionPreset1920x1080', 'AVCaptureSessionPreset1280x720'],
  getCameraIds: async () => [{ id: 'com.apple.avfoundation.avcapturedevice.built-in_video:0', type: Type.back, deviceType: 'AVCaptureDeviceTypeBuiltInWideAngleCamera' }, { id: 'com.apple.avfoundation.avcapturedevice.built-in_video:1', type: Type.front, deviceType: 'AVCaptureDeviceTypeBuiltInWideAngleCamera' }],
}

const CKCamera = forwardRef(function CKCamera({ cameraType, zoom, maxZoom, scanBarcode, showFrame, laserColor = '#f00', frameColor = '#ff0', barcodeFrameSize, ratioOverlay, ratioOverlayColor, onOrientationChange, onZoom, style, children }, ref) {
  const box = useRef(null), camera = useRef(null), { width = 300, height = 150 } = barcodeFrameSize ?? {}, isZoomed = zoom > 0, most = maxZoom > 0 ? Math.min(maxZoom, 8) : 8
  useCommands(ref, box, { shoot: () => camera.current.takePicture({ quality: 1 }) })
  useEffect(() => { onOrientationChange?.({ nativeEvent: { orientation: 0 } }) }, [])
  useEffect(() => { if (isZoomed) onZoom?.({ nativeEvent: { zoom } }) }, [zoom])
  const [wide, high] = ratioOverlay?.split(':').map(Number) ?? []
  return (
    <View ref={box} style={[{ overflow: 'hidden' }, style]}>
      <Camera ref={camera} type={cameraType === 'front' ? 'front' : 'back'} zoom={isZoomed ? (Math.min(Math.max(zoom, 1), most) - 1) / 7 : 0} style={fill} />
      {high > 0 && <div style={{ ...fill, pointerEvents: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden' }}><div style={{ width: '100%', aspectRatio: `${wide} / ${high}`, boxShadow: `0 0 0 2000px ${cssColor(ratioOverlayColor) ?? 'rgba(0,0,0,.3)'}` }} /></div>}
      {scanBarcode && showFrame && <div style={{ ...fill, pointerEvents: 'none', display: 'grid', placeItems: 'center' }}>
        <style>{'@keyframes ck-laser { from { top: 2% } to { top: 97% } }'}</style>
        <div style={{ position: 'relative', width, height, maxWidth: '90%', background: ['top left', 'top right', 'bottom left', 'bottom right'].flatMap(corner => ['30px 3px', '3px 30px'].map(size => `linear-gradient(${cssColor(frameColor)},${cssColor(frameColor)}) ${corner} / ${size} no-repeat`)).join(',') }}><i style={{ position: 'absolute', left: '2%', right: '2%', height: 2, background: cssColor(laserColor), animation: 'ck-laser 1.6s ease-in-out infinite alternate' }} /></div>
      </div>}
      {children}
    </View>
  )
})
const RNCameraKitModule = {
  async capture(_, view) {
    const taken = await (view?.shoot?.() ?? current?.takePicture({ quality: 1 }))
    if (!taken) throw coded('capture_failed', 'The camera isn’t on the screen.')
    const { uri, width, height } = taken, path = pathOf(uri)
    return { uri, name: path.split('/').pop(), size: disk.size(path), width, height }
  },
  requestDeviceCameraAuthorization: yes, checkDeviceCameraAuthorizationStatus: yes,
}
provideViews({ RNCamera: RNCameraView, CKCamera })

const DocumentScanner = {
  async scanDocument({ croppedImageQuality = 100, responseType = 'imageFilePath', maxNumDocuments } = {}) {
    const page = await scanPage()
    if (!page || maxNumDocuments === 0) return { status: 'cancel' }
    const { uri } = await keep(await openPicture(page.uri).then(image => draw(image, image.naturalWidth, image.naturalHeight)), { quality: croppedImageQuality / 100 })
    return { status: 'success', scannedImages: [responseType === 'base64' ? toBase64(await bytesOf(uri)) : uri] }
  },
}
provide({
  RNCameraManager, RNCameraModule: RNCameraManager, RNCameraKitModule, CKCameraManager: RNCameraKitModule, CameraKit: RNCameraKitModule, DocumentScanner,
  // Nothing here reads. A picture that isn't there is still an error.
  TextRecognition: { async recognize(uri) { await openPicture(uri).catch(() => { throw coded('Text Recognition Failed', 'The image couldn’t be loaded.') }); return { text: '', blocks: [] } } },
})
