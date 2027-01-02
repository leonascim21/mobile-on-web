import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, View as Box } from 'react-native'
import { native } from './base'

const look = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
/** A picture that moves for as long as it is held. */
const View = forwardRef(function View({ source, contentFit = 'contain', isMuted = true, useDefaultGestureRecognizer = true, onLoadStart, onPreviewPhotoLoad, onLoadComplete, onLoadError, onPlaybackStart, onPlaybackStop, ...rest }, ref) {
  const film = useRef(), [isOn, set] = useState(false), hint = useRef()
  const start = (style = 'full') => { const { current } = film; if (!current) return; current.currentTime = 0; current.play().catch(() => {}); set(true); onPlaybackStart?.({ nativeEvent: {} }); if (style === 'hint') hint.current = setTimeout(stop, 700) }
  const stop = () => { clearTimeout(hint.current); if (!film.current) return; film.current.pause(); set(was => { if (was) setTimeout(() => onPlaybackStop?.({ nativeEvent: {} })); return false }) }
  useImperativeHandle(ref, () => ({ startPlayback: start, stopPlayback: stop }))
  useEffect(() => { if (source?.photoUri) onLoadStart?.({ nativeEvent: {} }) }, [source?.photoUri])
  return (
    <Box {...rest}>
      <div style={{ ...look, touchAction: 'pan-y' }} onContextMenu={event => event.preventDefault()} onPointerDown={() => useDefaultGestureRecognizer && start()} onPointerUp={() => useDefaultGestureRecognizer && stop()} onPointerLeave={() => useDefaultGestureRecognizer && stop()}>
        {source && <video ref={film} src={source.pairedVideoUri} muted={isMuted} playsInline preload="auto" onEnded={stop} style={{ ...look, objectFit: contentFit, opacity: isOn ? 1 : 0, transition: 'opacity .2s' }} />}
        {source && <Image source={{ uri: source.photoUri }} resizeMode={contentFit} onLoad={() => { onPreviewPhotoLoad?.({ nativeEvent: {} }); onLoadComplete?.({ nativeEvent: {} }) }} onError={() => onLoadError?.({ nativeEvent: { message: 'Failed to load the live photo' } })} style={{ ...look, opacity: isOn ? 0 : 1, transition: 'opacity .2s', pointerEvents: 'none' }} />}
      </div>
    </Box>
  )
})
export const views = { default: View }
export default native('ExpoLivePhoto')
