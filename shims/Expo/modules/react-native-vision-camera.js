// The camera films a drawn scene, and sees no codes. Version 5 is made with Nitro Modules, and the ones before have a native view and module.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'
import { provide, provideViews } from '../react-native/NativeModules'
import { addBlob, disk, pathOf, temporary } from '../native/system/disk'
import { View as Scene } from '../native/system/pick'
import { film, shoot } from '../native/system/scene'
import { provideHybrids } from './nitro'

const isFront = id => id === 'com.apple.avfoundation.avcapturedevice.built-in_video:1'
const allowed = { Camera: false, Microphone: false, Location: false }
/** Keeps a picture or film, and gives back its path. */
const keep = async (blob, ending) => pathOf(await addBlob(temporary, blob, `${crypto.randomUUID?.() ?? Date.now()}.${ending}`))
const endingOf = blob => (blob.type.includes('webm') ? 'webm' : 'mov')

/** Films until it is told to stop. */
function record({ front, zoom, seconds }) {
  const filming = film({ front, zoom, seconds: seconds ?? 3600 })
  let isCancelled = false
  return { stop: () => filming.stop(), cancel: () => { isCancelled = true; filming.stop() }, done: filming.done.then(async ({ blob, ...more }) => (isCancelled ? undefined : { ...more, blob, path: await keep(blob, endingOf(blob)) })) }
}

// Up to version 4.
const range = (photoWidth, photoHeight, videoWidth, videoHeight, maxFps, supportsPhotoHdr) => ({ photoWidth, photoHeight, videoWidth, videoHeight, maxFps, minFps: 1, minISO: 54, maxISO: 12768, fieldOfView: 68.7, maxZoom: 123.75, supportsVideoHdr: true, supportsPhotoHdr, supportsPhotoHDR: supportsPhotoHdr, supportsVideoHDR: true, supportsDepthCapture: false, autoFocusSystem: 'phase-detection', videoStabilizationModes: ['off', 'standard', 'cinematic', 'auto'], pixelFormats: ['yuv', 'rgb'] })
const formats = [range(4032, 3024, 3840, 2160, 60, true), range(4032, 3024, 1920, 1080, 120, true), range(4032, 3024, 1920, 1080, 60, true), range(1920, 1080, 1920, 1080, 240, false), range(1280, 720, 1280, 720, 60, false), range(640, 480, 640, 480, 60, false)]
const camera = (number, position, name, physicalDevices, neutralZoom, maxZoom) => ({
  id: `com.apple.avfoundation.avcapturedevice.built-in_video:${number}`, position, name, physicalDevices, devices: physicalDevices, hasFlash: true, hasTorch: position === 'back', minZoom: 1, neutralZoom, maxZoom, minExposure: -8, maxExposure: 8, minFocusDistance: 20, isMultiCam: physicalDevices.length > 1,
  formats, supportsLowLightBoost: false, supportsRawCapture: false, supportsFocus: position === 'back', supportsParallelVideoProcessing: true, hardwareLevel: 'full', sensorOrientation: 'portrait',
})
const cameras = [
  camera(0, 'back', 'Back Camera', ['wide-angle-camera'], 1, 123.75), camera(1, 'front', 'Front Camera', ['wide-angle-camera'], 1, 61.875),
  camera(2, 'back', 'Back Triple Camera', ['ultra-wide-angle-camera', 'wide-angle-camera', 'telephoto-camera'], 2, 189), camera(5, 'back', 'Back Ultra Wide Camera', ['ultra-wide-angle-camera'], 1, 123.75), camera(6, 'back', 'Back Telephoto Camera', ['telephoto-camera'], 1, 123.75),
]
const zoomOf = (id, zoom = 1) => Math.max(1, zoom / (cameras.find(one => one.id === id)?.neutralZoom ?? 1))

const CameraView = forwardRef(function CameraView(props, ref) {
  const { cameraId, isActive, zoom, style, testID, children, resizeMode, preview = true, isMirrored } = props
  const box = useRef(null), latest = useRef(), filming = useRef(null), [isShut, setShut] = useState(false)
  latest.current = props
  const tell = (name, nativeEvent = {}) => latest.current[name]?.({ nativeEvent }), id = cameraId ?? cameras[0].id, front = isFront(id)
  useEffect(() => { tell('onViewReady'); setTimeout(() => { tell('onInitialized'); tell('onOutputOrientationChanged', { outputOrientation: 'portrait' }); tell('onPreviewOrientationChanged', { previewOrientation: 'portrait' }) }, 50) }, [])
  useEffect(() => () => filming.current?.stop(), [])
  const isOn = useRef(false)
  useEffect(() => {
    if (!isActive === !isOn.current) return
    const timer = setTimeout(() => { isOn.current = isActive; for (const name of isActive ? ['onStarted', 'onPreviewStarted'] : ['onPreviewStopped', 'onStopped']) tell(name) }, 60)
    return () => clearTimeout(timer)
  }, [isActive])
  useImperativeHandle(ref, () => Object.assign(box.current, {
    async shoot({ quality, flash } = {}, isSnapshot) {
      if (!latest.current.isActive) throw Object.assign(new Error('The camera isn’t active.'), { code: 'session/camera-not-ready' })
      if (!isSnapshot) { tell('onShutter', { type: 'photo' }); setShut(true); setTimeout(setShut, 90, false) }
      const size = isSnapshot ? { width: 1080, height: 1920 } : { width: 3024, height: 4032 }, { blob, width, height } = await shoot({ front, zoom: zoomOf(id, latest.current.zoom), mirror: latest.current.isMirrored ?? front, ...size, quality: quality > 1 ? quality / 100 : quality })
      return { path: await keep(blob, 'jpg'), width, height, orientation: 'portrait', isRawPhoto: false, isMirrored: latest.current.isMirrored ?? front, metadata: { Orientation: 1, DPIHeight: 72, DPIWidth: 72, '{Exif}': { PixelXDimension: width, PixelYDimension: height, FNumber: 1.78, ISOSpeedRatings: [64], ExposureTime: 1 / 120 }, '{TIFF}': { Make: 'Apple', Model: 'iPhone 17 Pro', DateTime: new Date().toISOString().slice(0, 19).replace('T', ' ').replaceAll('-', ':') } } }
    },
    film(options, done) {
      if (filming.current) return done(null, { code: 'capture/recording-in-progress', message: 'There is already an active video recording in progress!' })
      const one = filming.current = record({ front, zoom: () => zoomOf(id, latest.current.zoom) })
      tell('onShutter', { type: 'video' })
      one.done.then(film => { if (film) done({ path: film.path, duration: film.duration / 1000, width: film.width, height: film.height, size: film.blob.size }); else done(null, { code: 'capture/recording-canceled', message: 'The active recording was canceled.' }) }, error => done(null, { code: 'capture/recorder-error', message: error.message })).finally(() => { filming.current = null })
    },
    stop() { if (!filming.current) throw Object.assign(new Error('There was no active video recording in progress! Did you call stopRecording() twice?'), { code: 'capture/no-recording-in-progress' }); filming.current.stop() },
    cancel: () => filming.current?.cancel(),
  }), [cameraId])
  return (
    <View ref={box} testID={testID} style={[{ overflow: 'hidden', backgroundColor: preview ? '#000' : undefined }, style]}>
      {preview && <Scene front={front} zoom={zoomOf(id, typeof zoom === 'object' ? zoom?.value : zoom)} paused={!isActive} mirror={isMirrored ?? front} style={{ objectFit: resizeMode, visibility: isShut ? 'hidden' : undefined }} />}
      {children}
    </View>
  )
})
provideViews({ CameraView })
const stateOf = kind => (allowed[kind] ? 'granted' : 'not-determined'), ask = kind => async () => { allowed[kind] = true; return 'granted' }
provide({
  CameraDevices: { getConstants: () => ({ availableCameraDevices: cameras, userPreferredCameraDevice: cameras[2] }), addListener() {}, removeListeners() {} },
  CameraView: {
    getAvailableCameraDevices: async () => cameras, takePhoto: async (view, options) => view.shoot(options), takeSnapshot: async (view, options) => view.shoot(options, true),
    startRecording: (view, options, done) => view.film(options, done), stopRecording: async view => view.stop(), cancelRecording: async view => view.cancel(), pauseRecording: async () => {}, resumeRecording: async () => {}, focus: async () => {},
    ...Object.fromEntries(Object.keys(allowed).flatMap(kind => [[`get${kind}PermissionStatus`, () => stateOf(kind)], [`request${kind}Permission`, ask(kind)]])),
    // What an app does with each picture of the camera needs pictures of a real one: it is never called.
    installFrameProcessorBindings: () => { globalThis.VisionCameraProxy ??= { setFrameProcessor() {}, removeFrameProcessor() {}, initFrameProcessorPlugin: () => ({ call: () => null }), workletContext: { runAsync: run => run() } }; return true },
  },
})

// Version 5.
const listening = () => { const all = new Set(); return [listener => { all.add(listener); return { remove: () => all.delete(listener) } }, (...told) => { for (const one of [...all]) one(...told) }] }
const hybrid = (name, members = {}) => Object.create(Object.prototype, { toString: { value: () => `[HybridObject ${name}]` }, equals: { value(one) { return one === this } }, dispose: { value() {} }, __type: { value: name }, ...Object.getOwnPropertyDescriptors(members) })
const never = () => ({ remove() {} })
const sizes = { photo: [{ width: 4032, height: 3024 }, { width: 8064, height: 6048 }, { width: 1920, height: 1080 }], video: [{ width: 3840, height: 2160 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 640, height: 480 }] }
const types = { 'wide-angle-camera': 'wide-angle', 'ultra-wide-angle-camera': 'ultra-wide-angle', 'telephoto-camera': 'telephoto' }
const devices = cameras.map(({ id, position, name, physicalDevices, neutralZoom, maxZoom, hasTorch }) => hybrid('CameraDevice', {
  id, position, localizedName: name, modelID: 'iPhone18,1', manufacturer: 'Apple Inc.', type: physicalDevices.length > 1 ? 'triple' : types[physicalDevices[0]], isVirtualDevice: physicalDevices.length > 1, physicalNames: physicalDevices, supportedPixelFormats: ['yuv-420-8-bit-video', 'yuv-420-8-bit-full', 'rgb-bgra-8-bit'], getSupportedResolutions: kind => (kind === 'photo' ? sizes.photo : sizes.video), supportsOutput: () => true,
  supportsPhotoHDR: true, supportedVideoDynamicRanges: [], supportedFPSRanges: [{ min: 1, max: 30 }, { min: 1, max: 60 }, { min: 1, max: 120 }], supportsFPS: fps => fps <= 120, supportsVideoStabilizationMode: () => true, supportsPreviewStabilizationMode: () => true, supportsPreviewImage: true, supportsSpeedQualityPrioritization: true, focalLength: 24, lensAperture: 1.78, isContinuityCamera: false, mediaTypes: ['video'],
  supportsFocusMetering: true, supportsFocusLocking: true, supportsSmoothAutoFocus: true, supportsExposureMetering: true, supportsExposureLocking: true, supportsExposureBias: true, minExposureBias: -8, maxExposureBias: 8, supportsWhiteBalanceMetering: true, maxWhiteBalanceGain: 4, supportsWhiteBalanceLocking: true, hasFlash: true, hasTorch, supportsTorchStrength: hasTorch, minTorchStrength: 0, maxTorchStrength: 1, supportsLowLightBoost: false, minZoom: 1, maxZoom, zoomLensSwitchFactors: neutralZoom > 1 ? [2, 8] : [], supportsDistortionCorrection: true, isSessionConfigSupported: () => true, neutralZoom,
}))
for (const one of devices) one.physicalDevices = one.isVirtualDevice ? one.physicalNames.map(name => devices.find(other => !other.isVirtualDevice && other.position === one.position && other.type === types[name])) : [one]
const best = position => devices.find(one => one.position === position) ?? devices[0]

/** What one camera sees at the moment: its outputs all show the same. */
class Lens {
  constructor(device) { this.device = device; this.zoom = device.neutralZoom; this.isRunning = false; [this.onChange, this.changed] = listening() }
  get front() { return this.device.position === 'front' }
  get seen() { return Math.max(1, this.zoom / this.device.neutralZoom) }
}
const controllerOf = lens => hybrid('CameraController', {
  device: lens.device, isConnected: true, isSuspended: false, isUsedByAnotherApp: false, isLowLightBoostEnabled: false, isSmoothAutoFocusEnabled: false, isDistortionCorrectionEnabled: false, configure: async () => {}, focusTo: async () => {}, resetFocus: async () => {}, addSubjectAreaChangedListener: never,
  zoom: lens.zoom, minZoom: 1, maxZoom: lens.device.maxZoom, displayableZoomFactor: lens.zoom / lens.device.neutralZoom,
  async setZoom(zoom) { lens.zoom = this.zoom = Math.max(1, Math.min(lens.device.maxZoom, zoom)); this.displayableZoomFactor = lens.zoom / lens.device.neutralZoom; lens.changed() },
  async startZoomAnimation(zoom, rate) {
    clearInterval(this.timer)
    this.timer = setInterval(() => { const next = lens.zoom * 2 ** ((Math.sign(zoom - lens.zoom) * (Math.abs(rate) || 1)) / 60), isThere = Math.sign(zoom - lens.zoom) !== Math.sign(zoom - next); this.setZoom(isThere ? zoom : next); if (isThere) clearInterval(this.timer) }, 16)
  },
  async cancelZoomAnimation() { clearInterval(this.timer) },
  torchStrength: 0, torchMode: 'off', async setTorchMode(mode) { this.torchMode = mode }, async enableTorchWithStrength(strength) { this.torchMode = 'on'; this.torchStrength = strength }, exposureBias: 0, async setExposureBias(bias) { this.exposureBias = bias },
  focusMode: 'continuous-auto-focus', lensPosition: 0.8, setFocusLocked: async () => {}, lockCurrentFocus: async () => {}, exposureMode: 'continuous-auto-exposure', minExposureDuration: 1 / 50000, maxExposureDuration: 1, minISO: 54, maxISO: 12768, exposureDuration: 1 / 120, iso: 64, setExposureLocked: async () => {}, lockCurrentExposure: async () => {},
  whiteBalanceMode: 'continuous-auto-white-balance', whiteBalanceGains: { redGain: 2, greenGain: 1, blueGain: 2 }, convertWhiteBalanceTemperatureAndTintValues: () => ({ redGain: 2, greenGain: 1, blueGain: 2 }), setWhiteBalanceLocked: async () => {}, lockCurrentWhiteBalance: async () => {},
})
const output = (name, members) => { const one = hybrid(name, { mediaType: 'video', outputOrientation: 'up', ...members }); [one.onLens, one.lensChanged] = listening(); one.attach = (lens, mirror) => { one.lens = lens; one.mirror = mirror; one.lensChanged() }; return one }
const needed = one => one.lens ?? (() => { throw new Error('The output isn’t connected to a camera that is running.') })()

const photoOutput = ({ targetResolution, containerFormat, quality = 0.9 } = {}) => output('CameraPhotoOutput', {
  currentResolution: targetResolution, supportsDepthDataDelivery: false, supportsCameraCalibrationDataDelivery: false, prepareSettings: async () => {},
  async capturePhoto(_, calls = {}) {
    const lens = needed(this), long = Math.max(targetResolution?.width ?? 4032, targetResolution?.height ?? 3024), short = Math.min(targetResolution?.width ?? 4032, targetResolution?.height ?? 3024), isMirrored = this.mirror ?? lens.front
    calls.onWillBeginCapture?.()
    calls.onWillCapturePhoto?.()
    const { blob, width, height } = await shoot({ front: lens.front, zoom: lens.seen, mirror: isMirrored, width: short, height: long, quality }), bytes = new Uint8Array(await blob.arrayBuffer())
    calls.onDidCapturePhoto?.()
    const save = async () => `${await keep(blob, 'jpg')}`, image = () => hybrid('Image', { width, height, toRawPixelData: () => { throw new Error('The pixels of a photo aren’t available in this demo.') }, blob })
    return hybrid('Photo', { width, height, isMirrored, orientation: 'up', timestamp: performance.now() / 1000, isRawPhoto: false, containerFormat: containerFormat === 'native' ? 'heic' : containerFormat ?? 'jpeg', hasPixelBuffer: false, getPixelBuffer: () => { throw new Error('This photo has no pixel buffer.') }, saveToFileAsync: async path => disk.write(pathOf(path), bytes), saveToTemporaryFileAsync: save, getFileData: () => bytes.buffer, getFileDataAsync: async () => bytes.buffer, toImage: image, toImageAsync: async () => image() })
  },
  async capturePhotoToFile(settings, calls) { const { width, height, orientation, isMirrored, timestamp, isRawPhoto, containerFormat: format, ...photo } = await this.capturePhoto(settings, calls); return { filePath: await photo.saveToTemporaryFileAsync(), width, height, orientation, isMirrored, timestamp, isRawPhoto, containerFormat: format } },
})
const videoOutput = ({ targetResolution } = {}) => output('CameraVideoOutput', {
  currentResolution: targetResolution, getSupportedVideoCodecs: () => ['h264', 'h265'], setOutputSettings: async () => {},
  async createRecorder({ maxDuration, filePath } = {}) {
    const from = this
    let one, since = 0
    return hybrid('Recorder', {
      get recordedDuration() { return since ? (performance.now() - since) / 1000 : 0 },
      isPaused: false, recordedFileSize: 0, filePath: filePath ?? '', isRecording: false,
      async startRecording(onDone, onError) {
        const lens = needed(from)
        since = performance.now()
        this.isRecording = true
        one = record({ front: lens.front, zoom: () => lens.seen, seconds: maxDuration })
        one.done.then(film => {
          this.isRecording = false
          if (!film) return
          this.filePath = film.path
          this.recordedFileSize = film.blob.size
          onDone(film.path, maxDuration && film.duration >= maxDuration * 1000 - 50 ? 'max-duration-reached' : 'stopped')
        }, error => { this.isRecording = false; onError(error) })
      },
      stopRecording: async () => one?.stop(), cancelRecording: async () => one?.cancel(), async pauseRecording() { this.isPaused = true }, async resumeRecording() { this.isPaused = false },
    })
  },
})
const thread = hybrid('NativeThread', { id: 'camera', runOnThread: run => run() })
const quiet = name => output(name, { thread, setOnFrameCallback() {}, setOnFrameDroppedCallback() {}, setOnDepthFrameCallback() {}, setOnDepthFrameDroppedCallback() {}, setOnObjectsScannedCallback() {} })

function session() {
  const [onStarted, started] = listening(), [onStopped, stopped] = listening()
  let lenses = []
  return hybrid('CameraSession', {
    isRunning: false,
    async configure(connections) {
      lenses = connections.map(({ input, outputs, initialZoom, onSessionConfigSelected, constraints }) => {
        const lens = new Lens(typeof input === 'string' ? best(input) : input)
        if (initialZoom > 0) lens.zoom = initialZoom
        for (const { output: one, mirrorMode } of outputs) one.attach?.(lens, mirrorMode === 'on' ? true : mirrorMode === 'off' ? false : undefined)
        onSessionConfigSelected?.(hybrid('CameraSessionConfig', { selectedFPS: constraints?.find(({ fps }) => fps)?.fps }))
        return lens
      })
      this.run()
      return lenses.map(controllerOf)
    },
    run() { for (const lens of lenses) { lens.isRunning = this.isRunning; lens.changed() } },
    async start() { if (this.isRunning) return; this.isRunning = true; this.run(); started() }, async stop() { if (!this.isRunning) return; this.isRunning = false; this.run(); stopped() },
    addOnStartedListener: onStarted, addOnStoppedListener: onStopped, addOnErrorListener: never, addOnInterruptionStartedListener: never, addOnInterruptionEndedListener: never,
  })
}

const Preview = ({ previewOutput, resizeMode = 'cover', hybridRef, onPreviewStarted, onPreviewStopped, gestureControllers = [], style, children, testID, onLayout, pointerEvents, nativeID }) => {
  const box = useRef(null), [, draw] = useState(0), lens = previewOutput?.lens, mirror = previewOutput?.mirror ?? lens?.front, wasOn = useRef(false)
  useEffect(() => previewOutput?.onLens(() => draw(one => one + 1)).remove, [previewOutput])
  useEffect(() => lens?.onChange(() => draw(one => one + 1)).remove, [lens])
  useEffect(() => { if (wasOn.current !== !!lens?.isRunning) { wasOn.current = !!lens?.isRunning; (wasOn.current ? onPreviewStarted : onPreviewStopped)?.() } })
  useEffect(() => {
    const inside = (x, y, size) => hybrid('MeteringPoint', { relativeX: x, relativeY: y, relativeSize: size, normalizedX: x / (box.current?.offsetWidth || 1), normalizedY: y / (box.current?.offsetHeight || 1), normalizedSize: size })
    hybridRef?.(hybrid('PreviewView', {
      createMeteringPoint: inside, convertScannedObjectCoordinatesToViewCoordinates: one => one,
      takeSnapshot: async () => { const now = previewOutput.lens, { blob, width, height } = await shoot({ front: now.front, zoom: now.seen, mirror: now.front, width: 1206, height: 1608 }); return hybrid('Image', { width, height, blob }) },
      convertCameraPointToViewPoint: ({ x, y }) => ({ x: x * box.current.offsetWidth, y: y * box.current.offsetHeight }), convertViewPointToCameraPoint: ({ x, y }) => ({ x: x / box.current.offsetWidth, y: y / box.current.offsetHeight }),
    }))
  }, [previewOutput])
  // Two fingers, or a trackpad, for who asks for that.
  const pinch = gestureControllers.find(one => one.isZoom)
  useEffect(() => {
    if (!pinch || !lens) return
    const fingers = new Map(), { current: node } = box
    let from
    const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }, zoomTo = next => pinch.controller?.setZoom(next)
    const move = event => {
      if (event.type === 'pointerdown' || fingers.has(event.pointerId)) fingers.set(event.pointerId, [event.clientX, event.clientY])
      if (fingers.size !== 2) return
      if (event.type === 'pointerdown') from = { apart: apart(), zoom: lens.zoom }; else zoomTo((from.zoom * apart()) / from.apart)
    }
    const end = event => fingers.delete(event.pointerId), wheel = event => { if (event.ctrlKey) { event.preventDefault(); zoomTo(lens.zoom * Math.exp(-event.deltaY / 100)) } }
    const calls = [['pointerdown', move], ['pointermove', move], ['pointerup', end], ['pointercancel', end], ['wheel', wheel]]
    for (const [name, call] of calls) node.addEventListener(name, call, { passive: false })
    node.style.touchAction = 'none'
    return () => { for (const [name, call] of calls) node.removeEventListener(name, call) }
  }, [pinch, lens])
  return <View ref={box} testID={testID} nativeID={nativeID} onLayout={onLayout} pointerEvents={pointerEvents} style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>{lens && <Scene front={lens.front} zoom={lens.seen} paused={!lens.isRunning} mirror={mirror} style={{ objectFit: resizeMode }} />}{children}</View>
}
provideViews({ PreviewView: Preview, FrameRendererView: ({ style }) => <View style={style} /> })

const factory = hybrid('CameraFactory', {
  get cameraPermissionStatus() { return allowed.Camera ? 'authorized' : 'not-determined' }, get microphonePermissionStatus() { return allowed.Microphone ? 'authorized' : 'not-determined' },
  requestCameraPermission: async () => (allowed.Camera = true), requestMicrophonePermission: async () => (allowed.Microphone = true), supportsMultiCamSessions: true, createCameraSession: async () => session(), resolveConstraints: async () => hybrid('CameraSessionConfig', {}),
  createDeviceFactory: async () => hybrid('CameraDeviceFactory', { cameraDevices: devices, userPreferredCamera: devices[2], supportedMultiCamDeviceCombinations: [[devices[0], devices[1]]], addOnCameraDevicesChangedListener: never, getCameraForId: id => devices.find(one => one.id === id), getSupportedExtensions: async () => [], getDefaultCamera: best }),
  createPhotoOutput: photoOutput, createVideoOutput: videoOutput, createFrameOutput: () => quiet('CameraFrameOutput'), createDepthFrameOutput: () => quiet('CameraDepthFrameOutput'), createObjectOutput: () => quiet('CameraObjectOutput'), createPreviewOutput: () => output('CameraPreviewOutput'),
  createOutputSynchronizer: outputs => hybrid('CameraOutputSynchronizer', { thread, outputs, setOnFramesCallback() {}, setOnFrameDroppedCallback() {} }), createZoomGestureController: () => hybrid('ZoomGestureController', { isZoom: true, addOnZoomChangedListener: never }), createTapToFocusGestureController: () => hybrid('TapToFocusGestureController', {}),
  createOrientationManager: source => hybrid('OrientationManager', { source, currentOrientation: 'up', startOrientationUpdates: told => told('up'), stopOrientationUpdates() {} }), createFrameRenderer: () => hybrid('FrameRenderer', { renderFrame() {} }), createNormalizedMeteringPoint: (x, y, size) => hybrid('MeteringPoint', { normalizedX: x, normalizedY: y, normalizedSize: size }),
})
const noPixels = async () => { throw new Error('The pixels of the camera aren’t available in this demo.') }
provideHybrids({ CameraFactory: () => factory, FrameConverter: () => hybrid('FrameConverter', { convertFrameToImageAsync: noPixels, convertDepthToImageAsync: noPixels }) })
