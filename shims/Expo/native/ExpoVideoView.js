import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { native } from './base'
import { films, Player } from './ExponentAV'
import { Film } from './system/player'

const fits = ['none', 'fill', 'contain', 'cover']
const View = forwardRef(function View({ source, status, resizeMode, useNativeControls, onStatusUpdate, onLoadStart, onLoad, onError, onReadyForDisplay, onFullscreenUpdate, style, testID, onLayout }, ref) {
  const film = useRef(), now = useRef(), handle = useRef({}).current
  now.current = { onStatusUpdate, onLoadStart, onLoad, onError, onReadyForDisplay, onFullscreenUpdate, status }
  const tell = (name, nativeEvent) => now.current[name]?.({ nativeEvent })
  const [player] = useState(() => new Player('video', status => tell('onStatusUpdate', status), error => tell('onError', { error })))
  Object.assign(handle, { player, open: () => film.current.open(), leave: () => film.current.leave(), setNativeProps({ status }) { if (status) player.set(status) } })
  useImperativeHandle(ref, () => handle)
  useEffect(() => { films.set(handle, player); return () => { films.delete(handle); player.media.stop() } }, [])
  const uri = source?.uri
  useEffect(() => {
    if (!uri) return player.media.load(null)
    tell('onLoadStart')
    player.load(source, now.current.status).then(status => {
      tell('onLoad', status)
      const { videoWidth: width, videoHeight: height } = player.media.element
      tell('onReadyForDisplay', { naturalSize: { width, height, orientation: width > height ? 'landscape' : 'portrait' }, status })
    }, () => {})
  }, [uri])
  const wish = JSON.stringify(status)
  useEffect(() => { if (player.uri) player.set(status) }, [wish])
  return <Film ref={film} media={player.media} controls={useNativeControls} fit={fits[resizeMode] ?? 'none'} onFull={step => tell('onFullscreenUpdate', { fullscreenUpdate: step, status: player.status })} style={style} testID={testID} onLayout={onLayout} />
})
export const views = { default: View }
export default native('ExpoVideoView', { ScaleNone: 0, ScaleToFill: 1, ScaleAspectFit: 2, ScaleAspectFill: 3, async setFullscreen(view, isFull) { if (isFull) view.open(); else view.leave(); return films.get(view)?.status } })
