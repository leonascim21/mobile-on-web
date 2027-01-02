// A message or a mail that the app has begun, and that only looks as if it were sent.
import { useState } from 'react'
import { glass } from '../../made-for'
import { bottom, Glyph, Sheet, show } from './ui'

const text = { width: '100%', resize: 'none', userSelect: 'text' }
const head = (title, leave, send, off) => (
  <div className="bar">
    <button onClick={() => leave('cancelled')} aria-label="Cancel">{glass ? <Glyph name="close" /> : 'Cancel'}</button>
    <b>{title}</b>
    {send ? <button className="strong" aria-label="Send" disabled={off} onClick={send}><Glyph name="up" size={20} weight={2.6} /></button> : <span />}
  </div>
)
const line = { display: 'flex', gap: 8, minHeight: 50, alignItems: 'center', margin: '0 16px', borderBottom: '.5px solid var(--line)' }

function Mail({ leave, to = [], copies = [], hidden = [], subject: first = '', body: text0 = '', files = [] }) {
  const [subject, setSubject] = useState(first), [body, set] = useState(text0), [people, setPeople] = useState(to.join(', '))
  return (
    <>
      {head(subject || 'New Message', leave, () => leave('sent'), !people.trim())}
      <div className="body">
        <label style={line}><span className="second">To:</span><input value={people} onChange={event => setPeople(event.target.value)} style={text} /></label>
        <div style={line}><span className="second">Cc/Bcc:</span>{[...copies, ...hidden].join(', ')}</div>
        <label style={line}><span className="second">Subject:</span><input value={subject} onChange={event => setSubject(event.target.value)} style={text} /></label>
        <textarea aria-label="Message" value={body} onChange={event => set(event.target.value)} style={{ ...text, padding: 16, minHeight: 220, height: `${body.split('\n').length * 22 + 60}px` }} />
        {files.map(one => <div key={one} style={{ display: 'flex', gap: 8, margin: '0 16px 10px', color: 'var(--second)' }}><Glyph name="file" />{decodeURIComponent(one.split('/').pop())}</div>)}
      </div>
    </>
  )
}
function Message({ leave, to, body: first = '', files = [] }) {
  const [body, set] = useState(first)
  return (
    <>
      {head('New Message', leave)}
      <div style={line}><span className="second">To:</span><span style={{ color: 'var(--blue)' }}>{to.join(', ')}</span></div>
      <div className="body" />
      {files.length > 0 && <div className="second small" style={{ padding: '0 20px 8px' }}>{files.map(one => decodeURIComponent(one.split('/').pop())).join(', ')}</div>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, margin: `8px 16px calc(${bottom} + 12px)`, padding: '4px 4px 4px 14px', border: '1px solid var(--line)', borderRadius: 21 }}>
        <textarea aria-label="Message" value={body} placeholder="iMessage" rows={Math.min(6, Math.max(1, Math.ceil(body.length / 32), body.split('\n').length))} onChange={event => set(event.target.value)} style={{ ...text, flex: 1, padding: '5px 0' }} />
        <button aria-label="Send" onClick={() => leave('sent')} style={{ width: 32, height: 32, borderRadius: 16, flex: 'none', background: 'var(--blue)', color: '#fff', display: 'grid', placeItems: 'center' }}><Glyph name="up" size={18} weight={3} /></button>
      </div>
    </>
  )
}
/** Both end with `sent` or `cancelled`. */
export const writeMail = about => show(close => <Sheet close={close} otherwise="cancelled">{leave => <Mail leave={leave} {...about} />}</Sheet>)
export const writeMessage = about => show(close => <Sheet close={close} otherwise="cancelled">{leave => <Message leave={leave} {...about} />}</Sheet>)
