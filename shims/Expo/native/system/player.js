// A film in an app, with iOS’s own buttons over it, and how it fills the screen.
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { View as Box } from 'react-native'
import { bottom, show, top, useSlide } from './ui'

const solid = {
  play: 'M8 5.2v13.6c0 .9 1 1.4 1.7.9l9.6-6.8c.6-.4.6-1.3 0-1.8L9.7 4.3c-.7-.5-1.7 0-1.7.9z', pause: 'M7 4.5h2.7c.5 0 .8.3.8.8v13.4c0 .5-.3.8-.8.8H7c-.5 0-.8-.3-.8-.8V5.3c0-.5.3-.8.8-.8zM14.3 4.5H17c.5 0 .8.3.8.8v13.4c0 .5-.3.8-.8.8h-2.7c-.5 0-.8-.3-.8-.8V5.3c0-.5.3-.8.8-.8z',
}
const lines = {
  grow: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', close: 'M5.5 5.5l13 13M18.5 5.5l-13 13',
  loud: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15 9.2a4 4 0 0 1 0 5.6M17.7 6.7a7.5 7.5 0 0 1 0 10.6', silent: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5',
  back: 'M9 3.5L5.5 6.5 9 9.5M5.8 6.5H12a7 7 0 1 1-7 7', on: 'M15 3.5l3.5 3-3.5 3M18.2 6.5H12a7 7 0 1 0 7 7',
}
const Sign = ({ name, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...solid[name] ? { fill: 'currentColor' } : { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
    <path d={solid[name] ?? lines[name]} />
    {(name === 'back' || name === 'on') && <text x="12" y="16.2" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="currentColor" stroke="none">10</text>}
  </svg>
)
const clock = seconds => `${seconds >= 3600 ? `${Math.floor(seconds / 3600)}:` : ''}${String(Math.floor(seconds / 60) % 60).padStart(seconds >= 3600 ? 2 : 1, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const glassy = { background: 'rgba(40,40,44,.55)', backdropFilter: 'blur(16px) saturate(1.6)', WebkitBackdropFilter: 'blur(16px) saturate(1.6)', color: '#fff', borderRadius: 22 }
const Round = ({ name, label, size = 40, sign, onClick }) => (
  <button aria-label={label} onClick={event => { event.stopPropagation(); onClick() }} style={{ ...glassy, width: size, height: size, borderRadius: size / 2, border: 0, padding: 0, display: 'grid', placeItems: 'center', cursor: 'pointer' }}><Sign name={name} size={sign ?? size * 0.5} /></button>
)

/** The buttons. They go by themselves while the film plays, and a touch brings them back. */
function Controls({ media, isFull, onFull, canSkip = true }) {
  const [, draw] = useState(0), [shown, set] = useState(true), timer = useRef(), dragging = useRef(false)
  const stay = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { if (media.isPlaying && !dragging.current) set(false) }, 3000) }
  useEffect(() => {
    const clock = setInterval(() => draw(count => count + 1), 250)
    stay()
    return () => { clearInterval(clock); clearTimeout(timer.current) }
  }, [media])
  const { position, length, isPlaying } = media, share = length ? Math.min(1, position / length) : 0
  useEffect(() => { if (!isPlaying) set(true) }, [isPlaying])
  const act = work => () => { work(); draw(count => count + 1); stay() }
  const seek = event => { const { left, width } = event.currentTarget.getBoundingClientRect(); media.position = Math.min(1, Math.max(0, (event.clientX - left) / width)) * length; draw(count => count + 1) }
  return (
    <div onClick={() => { set(!shown); stay() }} style={{ position: 'absolute', inset: 0, userSelect: 'none', WebkitUserSelect: 'none', font: '500 12px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif', fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.18)', opacity: shown ? 1 : 0, transition: 'opacity .25s', pointerEvents: shown ? 'auto' : 'none', padding: isFull ? `calc(${top} + 8px) 16px calc(${bottom} + 12px)` : 10, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Round name={isFull ? 'close' : 'grow'} label={isFull ? 'Close' : 'Full Screen'} onClick={onFull} size={isFull ? 44 : 36} />
          <Round name={media.isMuted ? 'silent' : 'loud'} label={media.isMuted ? 'Unmute' : 'Mute'} onClick={act(() => media.mute(!media.isMuted))} size={isFull ? 44 : 36} />
        </div>
        <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: isFull ? 36 : 22, pointerEvents: 'none' }}>
          {[canSkip && ['back', 'Skip Back 10 Seconds', () => media.seek(Math.max(0, media.position - 10))], [isPlaying ? 'pause' : 'play', isPlaying ? 'Pause' : 'Play', () => (isPlaying ? media.pause() : (media.element.ended && (media.position = 0), media.play()))], canSkip && ['on', 'Skip Forward 10 Seconds', () => media.seek(Math.min(length, media.position + 10))]].filter(Boolean).map(([name, label, work], index, { length: count }) => (
            <span key={label} style={{ pointerEvents: 'auto' }}><Round name={name} label={label} onClick={act(work)} size={(index === (count > 1 ? 1 : 0) ? 56 : 42) * (isFull ? 1.2 : 1)} sign={(index === (count > 1 ? 1 : 0) ? 30 : 24) * (isFull ? 1.2 : 1)} /></span>
          ))}
        </div>
        <div onClick={event => event.stopPropagation()} style={{ ...glassy, display: 'flex', alignItems: 'center', gap: 10, height: 36, padding: '0 14px' }}>
          <span>{clock(position)}</span>
          <div role="slider" aria-label="Position" aria-valuenow={Math.round(position)} aria-valuemin={0} aria-valuemax={Math.round(length)}
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); dragging.current = true; seek(event) }} onPointerMove={event => { if (dragging.current) seek(event) }} onPointerUp={() => { dragging.current = false; stay() }} onPointerCancel={() => { dragging.current = false }}
            style={{ flex: 1, height: 28, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none' }}>
            <div style={{ width: '100%', height: 6, borderRadius: 3, background: 'rgba(255,255,255,.3)', overflow: 'hidden' }}><div style={{ width: `${share * 100}%`, height: '100%', background: '#fff' }} /></div>
          </div>
          <span>−{clock(Math.max(0, length - position))}</span>
        </div>
      </div>
    </div>
  )
}

/** Puts the one element of a film where it is seen now. Moved, it would stop. */
function place(media, into) {
  if (!into || media.element.parentNode === into) return
  into.prepend(media.element)
  if (media.wants) media.play()
}

function Whole({ media, close, options }) {
  const [shown, leave] = useSlide(close, 300), into = useRef()
  useLayoutEffect(() => { place(media, into.current); media.element.style.objectFit = 'contain' }, [media])
  options.leave = leave
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: shown ? 1 : 0, transform: shown ? 'none' : 'scale(.9)', transition: 'opacity .3s, transform .3s' }}>
      <div ref={into} style={{ position: 'absolute', inset: 0 }} />
      {options.controls !== false && <Controls media={media} isFull onFull={leave} canSkip={options.canSkip} />}
    </div>
  )
}

/** A view with a film in it. `onFull` hears when it starts and stops to fill the screen: will, did, will not, did not. */
export const Film = forwardRef(function Film({ media, style, fit = 'contain', at, controls, canSkip, onFull, children, testID, onLayout, pointerEvents, ...labels }, ref) {
  const into = useRef(), full = useRef()
  const look = () => { if (media) Object.assign(media.element.style, { objectFit: fit, objectPosition: at ? `calc(50% + ${at.dx ?? 0}px) calc(50% + ${at.dy ?? 0}px)` : '' }) }
  useLayoutEffect(() => {
    if (!media || full.current) return
    place(media, into.current)
    look()
    return () => { if (media.element.parentNode === into.current) media.element.remove() }
  }, [media])
  useLayoutEffect(() => { if (!full.current) look() })
  const open = async () => {
    if (full.current || !media) return
    const options = full.current = { canSkip }
    onFull?.(0)
    setTimeout(() => onFull?.(1), 320)
    await show(close => <Whole media={media} close={close} options={options} />)
    onFull?.(2)
    full.current = undefined
    if (into.current) { place(media, into.current); look() }
    onFull?.(3)
  }
  useImperativeHandle(ref, () => ({ open, leave: async () => full.current?.leave() }))
  return (
    <Box style={[{ overflow: 'hidden' }, style]} testID={testID} onLayout={onLayout} pointerEvents={pointerEvents} accessibilityLabel={labels.accessibilityLabel}>
      <div ref={into} style={{ position: 'absolute', inset: 0 }} />
      {media && controls && <Controls media={media} onFull={open} canSkip={canSkip} />}
      {children}
    </Box>
  )
})
