import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { Media } from './media'
import { inBundle } from '../react-native/inside/pictures'
import { see } from '../native/system/scene'

const call = name => async (view, ...values) => view?.[name]?.(...values)
provide({
  VideoManager: silent({
    seekCmd: call('seekTo'), setPlayerPauseStateCmd: call('setPaused'), setVolumeCmd: call('setVolume'), setFullScreenCmd: call('setFullScreen'), setSourceCmd: call('setSource'), getCurrentPosition: async view => view.getPosition(),
    // Before version 6.
    seek: (view, { time }) => view?.seekTo(time), setPlayerPauseState: (paused, view) => view?.setPaused(paused), save: async () => { throw new Error('Saving a film isn’t possible in this demo.') },
  }),
  VideoDecoderInfoModule: silent(), VideoDecoderProperties: silent(),
})

const fits = { contain: 'contain', cover: 'cover', stretch: 'fill', center: 'none', none: 'contain', ScaleNone: 'contain', ScaleToFill: 'fill', ScaleAspectFit: 'contain', ScaleAspectFill: 'cover' }
const wide = { position: 'fixed', inset: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', margin: 0, padding: 0, border: 0, backgroundColor: '#000', zIndex: 400 }

const Video = forwardRef(function Video(props, ref) {
  const { src: given, style, testID, paused = false, muted = false, volume = 1, rate = 1, repeat = false, resizeMode, controls, progressUpdateInterval = 250, fullscreen = false, children } = props
  const box = useRef(null), element = useRef(null), canvas = useRef(null), media = useRef(null), latest = useRef(), [src, setSrc] = useState(given), [isWide, setWide] = useState(fullscreen), [pretends, setPretends] = useState(false)
  latest.current = props
  const tell = (name, nativeEvent = {}) => latest.current[name]?.({ nativeEvent })
  const key = JSON.stringify(given)
  useEffect(() => setSrc(given), [key])

  useEffect(() => {
    const one = media.current = new Media(element.current)
    const ready = () => { tell('onReadyForDisplay'); tell('onVideoReadyForDisplay') }
    one.addListener('load', ({ width, height, duration }) => {
      setPretends(one.pretends)
      const { startPosition, startTime } = latest.current.src ?? {}
      if (startPosition > 0 || startTime > 0) one.seek((startPosition ?? startTime) / 1000)
      tell('onVideoLoad', { currentTime: one.position, duration: Number.isFinite(duration) ? duration : 0, naturalSize: { width, height, orientation: width >= height ? 'landscape' : 'portrait' }, canPlayFastForward: true, canPlayReverse: false, canPlaySlowForward: true, canPlaySlowReverse: false, canStepBackward: true, canStepForward: true, audioTracks: [], textTracks: [], videoTracks: [] })
      tell('onVideoAspectRatio', { width, height })
      if (one.pretends) ready(); else if (element.current.readyState > 1) ready(); else element.current.addEventListener('loadeddata', ready, { once: true })
    })
    one.addListener('state', () => { tell('onVideoPlaybackStateChanged', { isPlaying: one.isPlaying, isSeeking: false }); tell('onPlaybackStateChanged', { isPlaying: one.isPlaying }); tell('onPlaybackRateChange', { playbackRate: one.isPlaying ? one.rate : 0 }) })
    one.addListener('buffer', isBuffering => tell('onVideoBuffer', { isBuffering }))
    one.addListener('volume', () => tell('onVolumeChange', { volume: element.current?.volume ?? 1 }))
    one.addListener('end', () => tell('onVideoEnd'))
    one.addListener('error', error => tell('onVideoError', { error: { code: -1100, domain: 'NSURLErrorDomain', localizedDescription: error.message, localizedFailureReason: '', localizedRecoverySuggestion: '', errorString: error.message } }))
    return () => one.unload()
  }, [])
  useEffect(() => {
    const one = media.current
    setPretends(false)
    if (!src?.uri) return one.unload()
    tell('onVideoLoadStart', { src: { uri: src.uri, type: src.type ?? '', isNetwork: !!src.isNetwork }, drm: null })
    // One that Xcode puts in the app has its name, and the ending can be apart.
    one.load((src.type && inBundle(`${src.uri}.${src.type}`)) || { uri: src.uri })
    if (!latest.current.paused) one.play()
  }, [JSON.stringify(src)])
  useEffect(() => { const one = media.current; if (paused) one.pause(); else one.play() }, [paused])
  useEffect(() => { media.current.loop = repeat }, [repeat])
  useEffect(() => { element.current.muted = muted; element.current.volume = Math.max(0, Math.min(1, volume)) }, [muted, volume])
  useEffect(() => { if (rate > 0) media.current.rate = rate }, [rate])
  useEffect(() => {
    const timer = setInterval(() => {
      const one = media.current
      if (one.isPlaying) tell('onVideoProgress', { currentTime: one.position, playableDuration: one.buffered, seekableDuration: one.duration, currentPlaybackTime: Date.now() })
    }, Math.max(16, progressUpdateInterval))
    return () => clearInterval(timer)
  }, [progressUpdateInterval])
  // A film that isn’t in the demo is one of a landscape.
  useEffect(() => {
    if (!pretends) return
    let frame
    const draw = () => {
      const { offsetWidth: width, offsetHeight: height } = canvas.current, pen = canvas.current.getContext('2d')
      if (canvas.current.width !== width * 2 || canvas.current.height !== height * 2) Object.assign(canvas.current, { width: width * 2, height: height * 2 })
      see(pen, { time: media.current.position })
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [pretends])

  const widen = async next => {
    if (next === isWide) return
    tell(next ? 'onVideoFullscreenPlayerWillPresent' : 'onVideoFullscreenPlayerWillDismiss')
    setWide(next)
    setTimeout(() => tell(next ? 'onVideoFullscreenPlayerDidPresent' : 'onVideoFullscreenPlayerDidDismiss'), 250)
  }
  useEffect(() => { widen(fullscreen) }, [fullscreen])
  useImperativeHandle(ref, () => Object.assign(box.current, {
    seekTo(time) { const one = media.current; one.seek(time); tell('onVideoSeek', { currentTime: one.position, seekTime: time, finished: true }) },
    setPaused: isPaused => { if (isPaused) media.current.pause(); else media.current.play() },
    setVolume: next => { element.current.volume = Math.max(0, Math.min(1, next)) },
    setFullScreen: widen, setSource: next => setSrc(next), getPosition: () => media.current.position,
    setNativeProps(next) { const to = next.seek?.time ?? next.seek; if (typeof to === 'number') this.seekTo(to); if (next.fullscreen !== undefined) widen(next.fullscreen) },
  }))
  // Over everything else, wherever it is in the app.
  useLayoutEffect(() => {
    const { current: node } = box
    if (!isWide || !node.showPopover) return
    node.popover = 'manual'
    node.showPopover()
    return () => { node.hidePopover(); node.popover = null }
  }, [isWide])
  const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: fits[resizeMode] ?? 'contain' }
  return (
    <View ref={box} testID={testID} style={[{ overflow: 'hidden' }, style, isWide && wide]}>
      <video ref={element} playsInline disablePictureInPicture style={{ ...fill, display: pretends ? 'none' : 'block' }} controls={!!controls && !pretends} />
      {pretends && <canvas ref={canvas} style={fill} />}
      {isWide && <button aria-label="Close" onClick={() => widen(false)} style={{ position: 'absolute', top: 'calc(var(--safe-top, 0px) + 12px)', left: 16, width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(60,60,60,.6)', color: '#fff', font: '22px system-ui' }}>✕</button>}
      {children}
    </View>
  )
})
// Before version 6 it asks for these by name.
Video.Constants = { ScaleNone: 'ScaleNone', ScaleToFill: 'ScaleToFill', ScaleAspectFit: 'ScaleAspectFit', ScaleAspectFill: 'ScaleAspectFill' }
provideViews({ RCTVideo: Video })
