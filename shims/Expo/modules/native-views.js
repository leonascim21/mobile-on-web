// The native halves of small packages: views that iOS draws for them, and a few of its services.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, View } from 'react-native'
import clipboard from '../native/ExpoClipboard'
import { documents } from '../native/system/disk'
import { choosePlace } from '../native/system/places'
import { bottom, show, top } from '../native/system/ui'
import { keep } from '../kit/canvas'
import { cssColor } from '../kit/style'
import { provide, provideViews, useCommands } from '../react-native/NativeModules'
import { insets, onChange } from './edges'

const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
const RSSignatureView = forwardRef(function RSSignatureView({ style, strokeColor = '#000', backgroundColor = '#fff', showBorder = true, showNativeButtons = true, showTitleLabel = true, rotateClockwise, square, minStrokeWidth, maxStrokeWidth, onChange: tell, viewMode: _, saveImageFileInExtStorage: __, maxSize: ___, ...props }, ref) {
  const box = useRef(null), canvas = useRef(null), now = useRef({})
  Object.assign(now.current, { strokeColor, rotateClockwise, square, tell, backgroundColor })
  const erase = () => { const { width, height } = canvas.current; canvas.current.getContext('2d').clearRect(0, 0, width, height) }
  const save = async () => {
    const { width, height } = canvas.current, { rotateClockwise: turns, square: isSquare, backgroundColor: back } = now.current, side = Math.max(width, height), [w, h] = isSquare ? [side, side] : turns ? [height, width] : [width, height], picture = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = picture.getContext('2d')
    c.fillStyle = cssColor(back) ?? '#fff'
    c.fillRect(0, 0, w, h)
    c.translate(w / 2, h / 2)
    // The phone is held on its side to sign, so the writing goes down.
    if (turns) c.rotate(-Math.PI / 2)
    c.drawImage(canvas.current, -width / 2, -height / 2)
    const { path, base64 } = await keep(picture, { folder: documents, format: 'png', name: 'signature.png', base64: true })
    now.current.tell?.({ nativeEvent: { pathName: path, encoded: base64 } })
  }
  useCommands(ref, box, { saveImage: save, resetImage: erase })
  useEffect(() => {
    const node = canvas.current, scale = 2, c = node.getContext('2d')
    Object.assign(node, { width: node.offsetWidth * scale, height: node.offsetHeight * scale })
    // The quicker, the thinner: as thick as on a phone, where that depends on how wide the view is.
    const [thin, thick] = [minStrokeWidth ?? node.offsetWidth * 0.004, maxStrokeWidth ?? node.offsetWidth * 0.012]
    let last
    const at = event => { const { left, top: y, width } = node.getBoundingClientRect(), by = node.width / width; return { x: (event.clientX - left) * by, y: (event.clientY - y) * by, time: event.timeStamp } }
    const dot = ({ x, y }, size) => { c.fillStyle = cssColor(now.current.strokeColor) ?? '#000'; c.beginPath(); c.arc(x, y, size / 2, 0, 7); c.fill() }
    const start = event => { node.setPointerCapture(event.pointerId); last = { ...at(event), size: thick * scale }; dot(last, last.size) }
    const move = event => {
      if (!last) return
      const all = event.getCoalescedEvents?.() ?? []
      for (const one of all.length ? all : [event]) {
        const next = at(one), far = Math.hypot(next.x - last.x, next.y - last.y), speed = far / scale / Math.max(next.time - last.time, 1) * 1000
        if (far < 1) continue
        next.size = last.size * 0.5 + 0.5 * scale * (thick - (thick - thin) * Math.min(speed / 2000, 1))
        for (let part = 0; part <= far; part += 0.5) dot({ x: last.x + (next.x - last.x) * part / far, y: last.y + (next.y - last.y) * part / far }, last.size + (next.size - last.size) * part / far)
        last = next
      }
    }
    const end = () => { if (last) now.current.tell?.({ nativeEvent: { dragged: true } }); last = undefined }
    const all = { pointerdown: start, pointermove: move, pointerup: end, pointercancel: end }
    for (const [name, run] of Object.entries(all)) node.addEventListener(name, run)
    return () => { for (const [name, run] of Object.entries(all)) node.removeEventListener(name, run) }
  }, [])
  const button = { position: 'absolute', right: 0, width: 55, height: 80, border: 0, background: '#fafafa', color: '#007aff', font: '15px -apple-system, "Demo Sans", system-ui', display: 'grid', placeItems: 'center' }
  return (
    <View {...props} ref={box} style={[{ overflow: 'hidden', backgroundColor: backgroundColor ?? '#fff' }, style]}>
      {showTitleLabel && <div aria-hidden="true" style={{ position: 'absolute', left: 40, top: 40, bottom: 40, width: 0, borderLeft: '1.5px dashed #c8c8c8' }} />}
      <canvas ref={canvas} aria-label="Signature" style={{ ...fill, touchAction: 'none', cursor: 'crosshair' }} />
      {showBorder && <svg style={{ ...fill, pointerEvents: 'none' }}><rect width="100%" height="100%" fill="none" stroke="#000" strokeDasharray="4 2" /></svg>}
      {showNativeButtons && [['Reset', { top: 0 }, erase], ['Save', { bottom: 0 }, save]].map(([name, place, run]) => <button key={name} onClick={run} style={{ ...button, ...place }}><span style={{ transform: 'rotate(90deg)' }}>{name}</span></button>)}
    </View>
  )
})

const RNAirPlayButton = ({ tintColor = '#007aff', activeTintColor: _, prioritizesVideoDevices: isVideo, style, ...props }) => (
  <View {...props} style={[{ width: 44, height: 44 }, style]}>
    <button aria-label="AirPlay" onClick={() => choosePlace('AirPlay')} style={{ ...fill, border: 0, padding: 0, background: 'none', color: cssColor(tintColor), display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        {isVideo ? <path d="M6 17H4.8A1.8 1.8 0 0 1 3 15.2V6.8A1.8 1.8 0 0 1 4.8 5h14.4A1.8 1.8 0 0 1 21 6.8v8.4A1.8 1.8 0 0 1 19.2 17H18" /> : <path d="M6.7 17.3a8.8 8.8 0 1 1 10.6 0M8.7 14.4a5.3 5.3 0 1 1 6.6 0M10.9 11.9a1.9 1.9 0 1 1 2.2 0" />}
        <path d="M12 15l5 6H7z" fill="currentColor" stroke="none" />
      </svg>
    </button>
  </View>
)

const SRSRadialGradient = ({ colors, stops, center, radius, style }) => {
  const all = (colors ?? []).map(one => cssColor(one)), list = all.length === 1 ? [all[0], `color-mix(in srgb, ${all[0]} 50%, transparent)`] : all
  return list.length ? <View style={[style, { backgroundImage: `radial-gradient(circle ${radius ?? 0}px at ${center ? `${center[0]}px ${center[1]}px` : '0 0'}, ${list.map((one, index) => `${one} ${(stops?.[index] ?? index / (list.length - 1)) * 100}%`).join(', ')})` }]} /> : <View style={style} />
}

const RNCProgressView = forwardRef(({ progress = 0, progressTintColor, trackTintColor, progressViewStyle, progressImage: _, trackImage: __, isIndeterminate: ___, style, ...props }, ref) => {
  const part = Math.min(Math.max(progress ?? 0, 0), 1)
  return (
    <View {...props} ref={ref} role="progressbar" aria-valuenow={Math.round(part * 100)} style={[{ height: 4, justifyContent: 'center' }, style]}>
      <div style={{ position: 'relative', height: '100%', maxHeight: 4, borderRadius: progressViewStyle === 'bar' ? 0 : 2, overflow: 'hidden', background: cssColor(trackTintColor) ?? (progressViewStyle === 'bar' ? 'transparent' : 'light-dark(rgba(120,120,128,.2), rgba(120,120,128,.36))') }}>
        <i style={{ position: 'absolute', inset: '0 auto 0 0', width: `${part * 100}%`, borderRadius: 'inherit', background: cssColor(progressTintColor) ?? '#007aff', transition: 'width .25s' }} />
      </div>
    </View>
  )
})

const RNCCheckbox = forwardRef(function RNCCheckbox({ value, boxType = 'circle', lineWidth = 2, tintColor = '#aaa', onCheckColor = '#007aff', onFillColor = 'transparent', onTintColor = '#007aff', hideBox, animationDuration = 0.5, disabled, onValueChange, onAnimationType: _, offAnimationType: __, style, ...props }, ref) {
  const box = useRef(null), [isOn, set] = useState(!!value), time = `${animationDuration}s`
  useCommands(ref, box, { setNativeProps: next => { if ('value' in next) set(!!next.value) } })
  useEffect(() => set(!!value), [value])
  // One that the app doesn't change goes back.
  const tap = () => { set(!isOn); onValueChange?.({ nativeEvent: { value: !isOn, name: 'tap' } }) }
  const shape = { fill: cssColor(isOn ? onFillColor : 'transparent'), stroke: cssColor(isOn ? onTintColor : tintColor), strokeWidth: hideBox ? 0 : lineWidth, style: { transition: `stroke ${time}, fill ${time}` } }, inner = lineWidth / 2
  return (
    <View {...props} ref={box} style={style}>
      <svg viewBox="0 0 32 32" onClick={disabled ? undefined : tap} style={{ ...fill, cursor: 'pointer' }}>
        {boxType === 'square' ? <rect x={inner} y={inner} width={32 - lineWidth} height={32 - lineWidth} rx="3" {...shape} /> : <circle cx="16" cy="16" r={16 - inner} {...shape} />}
        <path d="M9 16.8l4.8 4.9L23 11" fill="none" stroke={cssColor(onCheckColor)} strokeWidth={lineWidth} strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={isOn ? 0 : 1} style={{ opacity: isOn ? 1 : 0, transition: `stroke-dashoffset ${time}, opacity ${isOn ? '0s' : time}` }} />
      </svg>
    </View>
  )
})
provideViews({ RSSignatureView, RNAirPlayButton, SRSRadialGradient, RNCProgressView, RNCCheckbox })

// One after the other, as they come.
let line = Promise.resolve()
function Toast({ close, text, seconds, place, by, colour, back, taps }) {
  const [state, set] = useState(0)
  useEffect(() => {
    const timers = [setTimeout(() => set(1), 20), setTimeout(() => set(2), seconds * 1000 + 200), setTimeout(close, seconds * 1000 + 450)]
    return () => timers.forEach(clearTimeout)
  }, [])
  const where = { top: { top: `calc(${top} + 10px)` }, center: { top: '50%', translate: '0 -50%' }, bottom: { bottom: `calc(${bottom} + 10px)` } }[place]
  return (
    <div role="status" onClick={taps ? () => { set(2); setTimeout(close, 220) } : undefined} style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', ...where, transform: `translate(${by[0]}px, ${by[1]}px)`, opacity: state === 1 ? 1 : 0, transition: 'opacity .2s' }}>
      <span style={{ maxWidth: '80%', padding: 10, borderRadius: 10, background: back ?? 'rgba(0,0,0,.8)', color: colour ?? '#fff', font: '16px/19px -apple-system, "Demo Sans", system-ui', letterSpacing: -0.3, whiteSpace: 'pre-wrap', pointerEvents: taps ? 'auto' : 'none' }}>{text}</span>
    </div>
  )
}
const toast = (text, seconds, place = 'bottom', by = [0, 0], options = {}) => { line = line.then(() => show(close => <Toast {...{ close, seconds, by }} text={String(text)} place={['top', 'bottom', 'center'][place] ?? place} colour={cssColor(options?.messageColor)} back={cssColor(options?.backgroundColor)} taps={options?.tapToDismissEnabled} />, { through: true })) }
const lengths = { SHORT: 3, LONG: 5, TOP: 0, BOTTOM: 1, CENTER: 2 }
const simpleToast = { ...lengths, getConstants: () => lengths, show: (text, seconds, options) => toast(text, seconds, 'bottom', undefined, options), showWithGravity: (text, seconds, place, options) => toast(text, seconds, place, undefined, options), showWithGravityAndOffset: (text, seconds, place, x, y, options) => toast(text, seconds, place, [x, y], options) }

const room = () => { const { top: safeAreaInsetsTop, bottom: safeAreaInsetsBottom, left: safeAreaInsetsLeft, right: safeAreaInsetsRight } = insets(); return { safeAreaInsetsTop, safeAreaInsetsBottom, safeAreaInsetsLeft, safeAreaInsetsRight } }
let seen
onChange(() => { const now = JSON.stringify(insets()); if (now === seen) return; seen = now; DeviceEventEmitter.emit('safeAreaInsetsForRootViewDidChange', { safeAreaInsets: insets() }) })

// What was copied in this app. Of pictures only the newest counts, as with texts.
const shown = type => async () => (await clipboard.hasImageAsync() ? (await clipboard.getImageAsync({ format: type })).data : '')
const text = () => clipboard.getStringAsync(), is = pattern => async () => pattern.test(await text())
const RNCClipboard = {
  getString: text, getStrings: async () => [await text()].filter(Boolean), setString(one) { clipboard.setStringAsync(one) }, setStrings(all) { clipboard.setStringAsync(all.join('\n')) }, setImage(one) { clipboard.setImageAsync(one) },
  getImagePNG: shown('png'), getImageJPG: shown('jpeg'), getImage: shown('png'), hasString: () => clipboard.hasStringAsync(), hasImage: () => clipboard.hasImageAsync(), hasURL: is(/\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|org|net|io|app|dev)\b/i), hasWebURL: is(/^\s*https?:\/\/\S+/i), hasNumber: is(/^\s*[+-]?\d[\d.,]*\s*$/),
  setListener() { RNCClipboard.removeListener(); RNCClipboard.listener = clipboard.addListener('onClipboardChanged', () => DeviceEventEmitter.emit('RNCClipboard_TEXT_CHANGED')) }, removeListener() { RNCClipboard.listener?.remove() },
}
provide({
  RNSimpleToast: simpleToast, LRDRCTSimpleToast: simpleToast, RNCClipboard,
  RNStaticSafeAreaInsets: Object.defineProperties({ getSafeAreaInsets: done => done(room()) }, Object.fromEntries(['Top', 'Bottom', 'Left', 'Right'].map(side => [`safeAreaInsets${side}`, { enumerable: true, get: () => room()[`safeAreaInsets${side}`] }]))),
  RNSafeArea: { getSafeAreaInsetsForRootView: async () => ({ safeAreaInsets: insets() }) },
})
