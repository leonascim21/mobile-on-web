// The native half of react-native-vlc-media-player: films as the browser plays them, with VLC's events. All times are in milliseconds.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { see } from '../native/system/scene'
import { disk, pathOf } from '../native/system/disk'
import { toFile } from '../native/system/photos'
import { provideViews, useCommands } from '../react-native/NativeModules'
import { Media } from './media'

const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
const RCTVLCPlayer = forwardRef(function RCTVLCPlayer(props, ref) {
  const { source, paused, muted, volume, rate, seek, repeat, resizeMode, videoAspectRatio: ratio, autoplay = true, style, testID, nativeID, onLayout } = props
  const box = useRef(null), film = useRef(null), canvas = useRef(null), media = useRef(null), latest = useRef(), [pretends, setPretends] = useState(false), [own, setOwn] = useState({})
  latest.current = props
  const tell = (name, more = {}) => latest.current[name]?.({ nativeEvent: { target: 1, ...more } }), time = () => { const one = media.current, duration = Math.round(one.duration * 1000), currentTime = Math.round(one.position * 1000); return { currentTime, duration, remainingTime: currentTime - duration, position: duration ? currentTime / duration : 0 } }
  const act = ({ seek: to, paused: isPaused, resume, videoAspectRatio, autoAspectRatio }) => {
    const one = media.current
    if (to >= 0 && to <= 1) one.seek(to * one.duration)
    if (isPaused === true || resume === false) one.pause()
    if (isPaused === false || resume) one.play()
    if (videoAspectRatio !== undefined || autoAspectRatio) setOwn({ ratio: autoAspectRatio ? undefined : videoAspectRatio })
  }
  useCommands(ref, box, {
    setNativeProps: act, stopPlayer() { media.current.pause(); media.current.seek(0); tell('onVideoStopped') }, startRecording() {}, stopRecording() { tell('onRecordingState', { isRecording: false, recordPath: null }) },
    async snapshot(path) {
      const { videoWidth, videoHeight } = film.current, picture = Object.assign(document.createElement('canvas'), { width: videoWidth || 1280, height: videoHeight || 720 })
      try { picture.getContext('2d').drawImage(media.current.pretends ? canvas.current : film.current, 0, 0, picture.width, picture.height); disk.write(pathOf(path), new Uint8Array(await (await toFile(picture, 'image/png')).arrayBuffer())); tell('onSnapshot', { success: true, path }) } catch (error) { tell('onSnapshot', { success: false, error: error.message }) }
    },
  })
  useEffect(() => {
    const one = media.current = new Media(film.current)
    one.addListener('load', ({ width, height }) => { setPretends(!!one.pretends); tell('onVideoLoad', { duration: Math.round(one.duration * 1000), videoSize: { width, height }, audioTracks: [{ id: -1, name: 'Disable' }, { id: 1, name: 'Track 1' }], textTracks: [] }) })
    let was
    one.addListener('state', () => { if (was === one.isPlaying) return; was = one.isPlaying; if (was) tell('onVideoPlaying', { seekable: true, duration: time().duration }); else if (one.isLoaded && one.position < one.duration) tell('onVideoPaused') })
    one.addListener('buffer', isWaiting => { if (isWaiting) tell('onVideoBuffering') })
    one.addListener('end', () => { tell('onVideoEnded', time()); if (!one.loop) tell('onVideoStopped') })
    one.addListener('error', error => tell('onVideoError', { ...time(), error: error.message }))
    const timer = setInterval(() => { if (one.isPlaying) tell('onVideoProgress', time()) }, 250)
    return () => { clearInterval(timer); one.unload() }
  }, [])
  useEffect(() => {
    setPretends(false)
    if (!source?.uri) return media.current.unload()
    tell('onVideoOpen')
    tell('onVideoLoadStart')
    media.current.load(source.uri)
    if (autoplay && !latest.current.paused) media.current.play()
  }, [source?.uri])
  const isFirst = useRef(true)
  useEffect(() => { if (!isFirst.current || paused) act({ paused: !!paused }); isFirst.current = false }, [paused])
  useEffect(() => { if (seek >= 0) act({ seek }) }, [seek])
  useEffect(() => { media.current.loop = !!repeat }, [repeat])
  useEffect(() => { film.current.muted = !!muted; if (volume >= 0) film.current.volume = Math.min(volume / 100, 1) }, [muted, volume])
  useEffect(() => { if (rate > 0) media.current.rate = rate }, [rate])
  // A film that the demo may not load shows a drawn scene for as long.
  useEffect(() => {
    if (!pretends) return
    const c = canvas.current.getContext('2d'), timer = setInterval(() => see(c, { time: media.current.position }), 50)
    see(c, { time: 0 })
    return () => clearInterval(timer)
  }, [pretends])
  const [wide, high] = (own.ratio ?? ratio)?.split(':').map(Number) ?? [], fit = { ...fill, objectFit: high ? 'fill' : { cover: 'cover', stretch: 'fill', fill: 'fill', none: 'none' }[resizeMode] ?? 'contain', ...high && { inset: 0, margin: 'auto', width: 'auto', maxWidth: '100%', maxHeight: '100%', aspectRatio: `${wide} / ${high}` } }
  return <View {...{ testID, nativeID, onLayout }} ref={box} style={[{ backgroundColor: '#000' }, style]}><video ref={film} playsInline style={{ ...fit, visibility: pretends ? 'hidden' : undefined }} />{pretends && <canvas ref={canvas} width={1280} height={720} style={fit} />}</View>
})
provideViews({ RCTVLCPlayer })
