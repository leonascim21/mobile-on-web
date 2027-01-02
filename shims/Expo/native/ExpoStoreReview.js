import { useState } from 'react'
import { native } from './base'
import { Icon, name } from './system/app'
import { show, useSlide } from './system/ui'

function Ask({ close }) {
  const [shown, leave] = useSlide(close, 250), [stars, set] = useState(0), line = { borderTop: '.5px solid var(--line)' }
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: shown ? 'rgba(0,0,0,.2)' : 'transparent', transition: 'background .25s' }}>
      <div role="dialog" style={{ width: 270, borderRadius: 14, overflow: 'hidden', background: 'var(--cell)', textAlign: 'center', opacity: shown ? 1 : 0, transform: shown ? 'none' : 'scale(1.1)', transition: 'all .25s' }}>
        <div style={{ padding: '20px 16px 16px', display: 'grid', justifyItems: 'center', gap: 4 }}>
          <Icon size={60} />
          <b style={{ fontWeight: 600, marginTop: 8 }}>{stars ? 'Thanks for your feedback.' : `Enjoying ${name}?`}</b>
          {!stars && <span className="small">Tap a star to rate it on the App Store.</span>}
        </div>
        <div style={{ ...line, display: 'flex', justifyContent: 'center', gap: 10, height: 46, alignItems: 'center', color: 'var(--blue)' }}>
          {[1, 2, 3, 4, 5].map(one => (
            <button key={one} aria-label={`${one} stars`} onClick={() => { set(one); setTimeout(leave, 900) }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill={one <= stars ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d="M12 2.8l2.8 6 6.5.8-4.8 4.5 1.3 6.500L12 17.3 6.2 20.600l1.3-6.500L2.7 9.600l6.5-.8z" /></svg>
            </button>
          ))}
        </div>
        <button onClick={() => leave()} style={{ ...line, width: '100%', height: 44, color: 'var(--blue)' }}>{stars ? 'OK' : 'Not Now'}</button>
      </div>
    </div>
  )
}
export default native('ExpoStoreReview', { isAvailableAsync: async () => true, requestReview: async () => { show(close => <Ask close={close} />) } })
