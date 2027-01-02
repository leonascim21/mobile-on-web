// Safari inside of an app. The demo has no internet, so a page only shows if its server is under "live", and otherwise the
// visitor can open it in a window of their own.
import { useEffect, useState } from 'react'
import { glass } from '../../made-for'
import { bottom, Glyph, Sheet, show, top } from './ui'

let leaveNow
/** Closes what is open, as the app does it. */
export const closeBrowser = () => leaveNow?.('dismiss')

function Page({ url, isSignIn, what, onLeave }) {
  const [shown, set] = useState()
  const place = frame => { if (frame && shown === undefined) { frame.src = url; set(!/^data:/.test(frame.getAttribute('src') ?? 'data:')) } }
  return shown === false ? (
    <div style={{ flex: 1, display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 10, padding: 32, textAlign: 'center' }}>
      <span style={{ color: 'var(--third)' }}><Glyph name={isSignIn ? 'lock' : 'compass'} size={56} weight={1.3} /></span>
      <b style={{ fontSize: 20, lineHeight: '25px', fontWeight: 600, marginTop: 8 }}>{isSignIn ? `${what} isn’t part of this demo` : new URL(url).host}</b>
      <span className="second" style={{ maxWidth: 270 }}>{isSignIn ? `The app would continue at ${new URL(url).host}.` : 'This demo has no internet connection.'}</span>
      {isSignIn ? <button className="main" onClick={onLeave} style={{ marginTop: 12, width: 220 }}>Back to the App</button>
        : <a href={url} target="_blank" rel="noopener noreferrer" className="main" style={{ marginTop: 12, width: 220, lineHeight: '50px', textDecoration: 'none' }}>Open in a New Tab</a>}
    </div>
  ) : <iframe ref={place} title={url} sandbox="allow-scripts allow-forms allow-same-origin" style={{ flex: 1, border: 0, width: '100%', background: '#fff' }} />
}

function Safari({ leave, url, isSignIn, what = 'Signing in', dismissButtonStyle = 'done', controlsColor }) {
  useEffect(() => { leaveNow = leave; return () => { leaveNow = undefined } })
  const words = { done: 'Done', close: 'Close', cancel: 'Cancel' }[dismissButtonStyle], host = new URL(url).host.replace(/^www\./, ''), done = <button onClick={() => leave('cancel')} aria-label={isSignIn ? 'Cancel' : words}>{glass ? <Glyph name="close" /> : isSignIn ? 'Cancel' : words}</button>
  const tools = ['back', 'forward', 'share', 'compass'], tint = controlsColor === undefined ? undefined : { '--blue': typeof controlsColor === 'string' ? controlsColor : `rgb(${[16, 8, 0].map(by => (controlsColor >> by) & 255)})` }
  const address = <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, fontWeight: 400 }}><Glyph name="lock" size={13} weight={2.4} />{host}</span>
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, paddingTop: isSignIn ? 0 : top, ...tint }}>
      <div className="bar" style={{ borderBottom: glass ? 0 : '.5px solid var(--line)', height: glass ? 60 : 48 }}>{done}<b>{address}</b><button aria-label="Reload"><Glyph name="reload" size={20} /></button></div>
      <Page url={url} isSignIn={isSignIn} what={what} onLeave={() => leave('cancel')} />
      {!isSignIn && (
        <div style={{ flex: 'none', display: 'flex', justifyContent: 'center', padding: `8px 20px calc(${bottom} + 6px)`, borderTop: glass ? 0 : '.5px solid var(--line)' }}>
          <div className={glass ? 'round' : undefined} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', height: 48, padding: '0 24px', color: 'var(--blue)', borderRadius: 24 }}>
            {tools.map(one => <span key={one} style={{ opacity: ['back', 'forward'].includes(one) ? 0.3 : 1, color: glass ? 'var(--label)' : undefined, display: 'grid' }}><Glyph name={one} size={24} weight={1.7} /></span>)}
          </div>
        </div>
      )}
    </div>
  )
}
/** Ends with `cancel` when the visitor closes it. */
export const openBrowser = (url, options) => show(close => <Sheet close={close} kind={options.isSignIn ? 'page' : 'full'} otherwise="cancel">{leave => <Safari leave={leave} url={url} {...options} />}</Sheet>)
