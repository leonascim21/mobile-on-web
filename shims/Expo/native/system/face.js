// Face ID, which comes out of the black island at the top, and always knows who it looks at.
import { useEffect, useState } from 'react'
import { show, top } from './ui'

const corner = 'M30 12H22A10 10 0 0 0 12 22V30M66 12H74A10 10 0 0 1 84 22V30M12 66V74A10 10 0 0 0 22 84H30M84 66V74A10 10 0 0 1 74 84H66'
const face = 'M34 36V43M62 36V43M49 36V52Q49 55.5 45 55.5M35 64Q48 74 61 64'

function Face({ close }) {
  const [step, set] = useState(0)
  useEffect(() => {
    const timers = [[20, 1], [1000, 2], [1750, 3], [2100, 4]].map(([time, next]) => setTimeout(() => (next === 4 ? close() : set(next)), time))
    return () => timers.forEach(clearTimeout)
  }, [])
  const open = step === 1 || step === 2
  return (
    <div role="status" aria-label="Face ID" style={{
      position: 'absolute', top: `calc(${top} / 62 * ${open ? 5 : 11})`, left: '50%', overflow: 'hidden', background: '#000', color: '#30d158', transform: 'translateX(-50%)',
      width: open ? 168 : 126, height: open ? 168 : 37, borderRadius: open ? 46 : 18.5, opacity: step ? 1 : 0,
      transition: 'top .3s, width .45s cubic-bezier(.3,1.25,.5,1), height .45s cubic-bezier(.3,1.25,.5,1), border-radius .45s', boxShadow: open ? '0 8px 40px rgba(0,0,0,.3)' : 'none',
    }}>
      <style>{'@keyframes over-look { 0%, 100% { transform: scale(1) } 50% { transform: scale(.9) } }'}</style>
      <svg width="96" height="96" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"
        style={{ position: 'absolute', left: '50%', top: '50%', margin: '-48px 0 0 -48px', opacity: open ? 1 : 0, transition: 'opacity .25s', animation: step === 1 ? 'over-look 1s ease-in-out infinite' : 'none' }}>
        <path d={corner} style={{ opacity: step > 1 ? 0 : 1, transition: 'opacity .2s' }} />
        <path d={face} style={{ opacity: step > 1 ? 0 : 1, transition: 'opacity .2s' }} />
        <circle cx="48" cy="48" r="36" pathLength="1" strokeDasharray="1" strokeDashoffset={step > 1 ? 0 : 1} style={{ transition: 'stroke-dashoffset .35s', opacity: step > 1 ? 1 : 0 }} />
        <path d="M32 49.5L43 60.5L64 37" pathLength="1" strokeDasharray="1" strokeDashoffset={step > 1 ? 0 : 1} style={{ transition: 'stroke-dashoffset .3s .15s', opacity: step > 1 ? 1 : 0 }} />
      </svg>
    </div>
  )
}

let running
/** One at a time: whoever asks meanwhile gets the same answer. */
export const recognise = () => (running ??= show(close => <Face close={close} />).then(() => { running = undefined }))
