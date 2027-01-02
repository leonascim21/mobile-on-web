import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import lottie from 'lottie-web/build/player/lottie_light'
import { change, read } from './lottie-file'
import { addressOf as placeOf, toLoad } from './media'
import { inBundle } from '../react-native/inside/pictures'

const files = new Map()
/** A name without anything else is that of a file Xcode puts in the app, with or without its ending. */
const addressOf = source => (typeof source === 'string' && inBundle(`${source.replace(/\.json$/, '')}.json`)) || placeOf(source)
/** The animation a source stands for. One that was there before is there at once. */
function find(source) {
  if (source?.layers) return source
  const address = toLoad(addressOf(source))
  if (!address) throw new Error(`Couldn’t find the animation ${addressOf(source) ?? ''}`.trim())
  if (!files.has(address)) {
    const file = fetch(address).then(async response => {
      if (!response.ok) throw new Error(`Couldn’t load the animation ${address}`)
      return read(new Uint8Array(await response.arrayBuffer()))
    })
    files.set(address, file)
    file.then(data => files.set(address, data), () => files.delete(address))
  }
  return files.get(address)
}

/** Any colour of CSS as red, green and blue from 0 to 1. */
function partsOf(color) {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')
  pen.fillStyle = color
  pen.fillRect(0, 0, 1, 1)
  return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map(one => one / 255)
}

const LottieView = forwardRef(function LottieView(props, ref) {
  const { source, style, containerStyle, progress, speed = 1, duration, direction = 1, loop = true, autoPlay = false, resizeMode = 'contain', colorFilters, textFiltersIOS, hover, webStyle, onAnimationFinish, onAnimationFailure, onAnimationLoaded, onAnimationLoop, renderMode, imageAssetsFolder, children, ...others } = props
  const box = useRef(null), latest = useRef(), shown = useRef(null), state = useRef({ wants: false })
  latest.current = props
  const flat = StyleSheet.flatten(style) ?? {}, size = useRef()

  const moves = useRef(null)
  moves.current ??= {
    play(start = -1, end = -1) {
      const one = shown.current, { current: now } = state
      now.wants = [start, end]
      if (!one) return
      if (now.isOn) latest.current.onAnimationFinish?.(true)
      now.isOn = true
      const { loop = true, speed = 1, direction = 1 } = latest.current
      one.loop = loop
      // Backwards, without a part to play, it starts at the end.
      if (start >= 0 && end >= 0) return one.playSegments([start, end], true)
      one.resetSegments(true)
      if (!now.isPaused) one.goToAndStop(speed * direction < 0 ? one.totalFrames - 1 : 0, true)
      now.isPaused = false
      one.play()
    },
    pause() { const { current: now } = state; now.wants = false; now.isPaused = true; if (!now.isOn) return; now.isOn = false; shown.current?.pause(); latest.current.onAnimationFinish?.(true) },
    resume() { const { current: now } = state; now.wants ||= [-1, -1]; now.isOn = true; now.isPaused = false; shown.current?.play() },
    reset() { const { current: now } = state; now.wants = false; now.isPaused = false; if (now.isOn) latest.current.onAnimationFinish?.(true); now.isOn = false; shown.current?.resetSegments(true); shown.current?.goToAndStop(0, true) },
  }
  useImperativeHandle(ref, () => ({
    ...moves.current,
    setNativeProps: next => { if (typeof next.progress === 'number') shown.current?.goToAndStop(next.progress * (shown.current.totalFrames - 0.01), true) },
    measure: done => { const { x, y, width, height } = box.current.getBoundingClientRect(); done(0, 0, width, height, x, y) },
  }), [])

  const key = source?.layers ? source : addressOf(source), filters = JSON.stringify([colorFilters?.map(({ keypath, color }) => [keypath, String(color)]), textFiltersIOS])
  useLayoutEffect(() => {
    let isGone = false
    const start = found => {
      if (isGone) return
      // What plays writes into what it is given.
      const data = change(structuredClone(found), colorFilters?.map(({ keypath, color }) => ({ keypath, color: partsOf(color) })), textFiltersIOS)
      const fit = { cover: 'xMidYMid slice', contain: 'xMidYMid meet', center: 'xMidYMid meet' }[resizeMode]
      const one = shown.current = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop, autoplay: false, animationData: data, rendererSettings: { preserveAspectRatio: fit } })
      if (resizeMode === 'center') Object.assign(box.current.querySelector('svg').style, { width: `${data.w}px`, height: `${data.h}px`, flex: 'none' })
      if (!('height' in flat) && !flat.flex) { size.current = data.w / data.h; box.current.parentElement.style.aspectRatio = size.current }
      const length = one.getDuration(false)
      one.setSpeed(duration ? (length * 1000) / duration : Math.abs(speed))
      one.setDirection(speed * direction < 0 ? -1 : 1)
      one.addEventListener('complete', () => { state.current.isOn = false; state.current.wants = false; latest.current.onAnimationFinish?.(false) })
      one.addEventListener('loopComplete', () => latest.current.onAnimationLoop?.())
      if (progress > 0) one.goToAndStop(progress * (one.totalFrames - 0.01), true)
      latest.current.onAnimationLoaded?.()
      const { wants } = state.current
      if (wants) moves.current.play(...wants)
      else if (latest.current.autoPlay) moves.current.play()
    }
    const fail = error => { if (!isGone) latest.current.onAnimationFailure?.(error.message) }
    try { const found = find(source); if (found instanceof Promise) found.then(start).catch(fail); else start(found) } catch (error) { setTimeout(fail, 0, error) }
    return () => { isGone = true; state.current.isOn = false; shown.current?.destroy(); shown.current = null }
  }, [key, filters, resizeMode])

  useEffect(() => { const one = shown.current; if (one) { one.setSpeed(duration ? (one.getDuration(false) * 1000) / duration : Math.abs(speed)); one.setDirection(speed * direction < 0 ? -1 : 1) } }, [speed, duration, direction])
  useEffect(() => { if (shown.current) shown.current.loop = loop }, [loop])
  const wasAuto = useRef(autoPlay)
  useEffect(() => { if (autoPlay !== wasAuto.current) { wasAuto.current = autoPlay; if (autoPlay) moves.current.play(); else moves.current.pause() } }, [autoPlay])
  useEffect(() => { if (progress > 0 || (progress === 0 && !autoPlay && !state.current.isOn)) shown.current?.goToAndStop(progress * (shown.current.totalFrames - 0.01), true) }, [progress])

  const view = (
    <View {...others} style={[{ overflow: 'hidden' }, style]}>
      <div ref={box} aria-hidden style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }} />
    </View>
  )
  return containerStyle ? <View style={containerStyle}>{view}</View> : view
})
export default LottieView
export { LottieView }
