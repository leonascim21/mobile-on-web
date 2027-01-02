// Burnt's notices: a pill that comes in from the top or the bottom, and a pane in the middle.
import { useEffect, useState } from 'react'
import { scheme } from '../phone'
import { native } from './base'
import { bottom, show, top } from './system/ui'

const signs = {
  done: ['#34c759', 'M4.5 13l5 5L19.5 6.5'], error: ['#ff3b30', 'M6 6l12 12M18 6L6 18'],
  heart: ['#ff3b30', 'M12 20.5C5 16 2.5 12.6 2.5 8.9 2.5 5.9 4.8 3.8 7.4 3.8c1.9 0 3.5 1 4.6 2.8 1.1-1.8 2.7-2.8 4.6-2.8 2.6 0 4.9 2.1 4.9 5.1 0 3.7-2.5 7.1-9.5 11.6z'],
  // Which of Apple's signs it should be can't be shown, only its colour.
  custom: [undefined, 'M12 21.5a9.5 9.5 0 1 1 0-19 9.5 9.5 0 0 1 0 19zM12 11v6M12 7.2v.1'],
}
const Sign = ({ preset, icon, color, size }) => {
  const [own, shape] = signs[preset]
  return <svg width={size.width} height={size.height} viewBox="0 0 24 24" fill={preset === 'heart' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={preset === 'heart' ? 0 : size.width > 40 ? 2 : 3} strokeLinecap="round" strokeLinejoin="round" style={{ color: color ?? icon?.color ?? own ?? 'var(--second)', flex: 'none' }} aria-hidden="true"><path d={shape} /></svg>
}
const Spinner = ({ size }) => (
  <svg width={size.width} height={size.height} viewBox="0 0 24 24" aria-hidden="true">
    {[...Array(8)].map((_, index) => <rect key={index} x="11" y="2.5" width="2" height="6" rx="1" fill="currentColor" transform={`rotate(${index * 45} 12 12)`}><animate attributeName="opacity" values="1;.2" dur=".8s" begin={`${index * 0.1 - 0.8}s`} repeatCount="indefinite" /></rect>)}
  </svg>
)

const open = new Set()
/** Comes, stays and goes by itself, or sooner. */
function useStay(close, duration, all) {
  const [shown, set] = useState(false)
  const leave = () => { set(false); setTimeout(close, 400) }
  useEffect(() => {
    const timers = [setTimeout(() => set(true), 20), setTimeout(leave, duration * 1000)]
    all?.add(leave)
    return () => { timers.forEach(clearTimeout); all?.delete(leave) }
  }, [])
  return [shown, leave]
}
const blur = { background: 'var(--glass)', backdropFilter: 'blur(30px) saturate(1.8)', WebkitBackdropFilter: 'blur(30px) saturate(1.8)', pointerEvents: 'auto' }

function Toast({ close, title, message, preset = 'done', duration = 5, from = 'top', icon, layout, shouldDismissByDrag = true }) {
  const [shown, leave] = useStay(close, duration), isTop = from === 'top', size = layout?.iconSize ?? { width: 22, height: 22 }, [start, setStart] = useState()
  return (
    <div role="status" onPointerDown={event => setStart(event.clientY)} onPointerMove={event => { if (shouldDismissByDrag && start !== undefined && (start - event.clientY) * (isTop ? 1 : -1) > 12) leave() }} style={{
      ...blur, position: 'absolute', left: '50%', [from]: `calc(${isTop ? top : bottom} + 8px)`, minWidth: 120, maxWidth: '80%', minHeight: 50, padding: '8px 24px 8px 20px', borderRadius: 25, display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 4px 24px rgba(0,0,0,.14)',
      transform: `translate(-50%, ${shown ? 0 : isTop ? 'calc(-100% - 80px)' : 'calc(100% + 60px)'})`, transition: 'transform .6s cubic-bezier(.2,1.15,.4,1)', touchAction: 'none',
    }}>
      {preset !== 'none' && <Sign preset={preset} icon={icon} size={size} />}
      <div style={{ flex: 1, textAlign: 'center', fontSize: 14, lineHeight: '18px', letterSpacing: -0.15, fontWeight: 600 }}>{title}{message && <div className="second" style={{ fontSize: 13, fontWeight: 400 }}>{message}</div>}</div>
    </div>
  )
}
function Alert({ close, title, message, preset = 'done', duration = 5, icon, layout, shouldDismissByTap = true }) {
  const [shown, leave] = useStay(close, duration, open), size = layout?.iconSize ?? { width: 84, height: 84 }
  return (
    <div role="alert" onClick={shouldDismissByTap ? leave : undefined} style={{
      ...blur, background: scheme() === 'dark' ? 'rgba(50,50,52,.82)' : 'rgba(234,234,238,.82)', position: 'absolute', left: '50%', top: '50%', width: 250, boxSizing: 'border-box', padding: '40px 20px 28px', borderRadius: 24, textAlign: 'center', color: 'var(--second)', opacity: shown ? 1 : 0, transform: `translate(-50%, -50%) scale(${shown ? 1 : 0.8})`, transition: 'opacity .2s, transform .25s ease-out',
    }}>
      {preset === 'spinner' ? <Spinner size={{ width: 44, height: 44 }} /> : preset !== 'none' && <Sign preset={preset} icon={icon} color={preset === 'custom' ? undefined : 'currentColor'} size={size} />}
      <div style={{ marginTop: preset === 'none' ? 0 : 20, fontSize: 22, lineHeight: '28px', fontWeight: 700, letterSpacing: -0.26 }}>{title}</div>
      {message && <div style={{ marginTop: 6, fontSize: 16, lineHeight: '21px', letterSpacing: -0.31 }}>{message}</div>}
    </div>
  )
}

export default native('Burnt', {
  async toastAsync(options) { show(close => <Toast close={close} {...options} />, { through: true }) },
  async alertAsync(options) { show(close => <Alert close={close} {...options} />, { through: true }) },
  async dismissAllAlertsAsync() { open.forEach(leave => leave()) },
})
