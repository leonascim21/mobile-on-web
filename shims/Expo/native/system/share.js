// The sheet with which iOS hands something on.
import { useState } from 'react'
import { glass } from '../../made-for'
import { disk, lend, pathOf, typeOf } from './disk'
import { download } from './files'
import { bottom, Glyph, Sheet, show } from './ui'

const apps = [
  ['AirDrop', 'linear-gradient(#fff, #e9f3ff)', <g key="a" stroke="#0a84ff" strokeWidth="2.6" fill="none" strokeLinecap="round"><path d="M19 42a15 15 0 1 1 22 0M23.5 36.500a8 8 0 1 1 13 0" /><path d="M30 33L22 47h16z" fill="#0a84ff" stroke="none" /></g>],
  ['Messages', 'linear-gradient(#5ef777, #0abf2c)', <path key="m" d="M30 15c10 0 18 6.3 18 14s-8 14-18 14c-1.7 0-3.3-.2-4.9-.5-2 1.7-4.8 2.7-7.6 2.7 1.5-1.3 2.3-3.1 2.5-5C15 37.5 12 33.6 12 29c0-7.7 8-14 18-14z" fill="#fff" />],
  ['Mail', 'linear-gradient(#1e9bf8, #1167ef)', <g key="l"><rect x="11" y="18" width="38" height="25" rx="4" fill="#fff" /><path d="M12.5 20.500L30 33l17.5-12.5" fill="none" stroke="#1a7ff3" strokeWidth="2" strokeLinejoin="round" /></g>],
  ['Notes', 'linear-gradient(#ffd52e 0 27%, #fff 27%)', <path key="n" d="M12 28h36M12 35h36M12 42h24" stroke="#c7c7cc" strokeWidth="1.8" />],
  ['Reminders', '#fff', <g key="r"><circle cx="16" cy="19" r="3.5" fill="#0a84ff" /><circle cx="16" cy="30" r="3.5" fill="#ff3b30" /><circle cx="16" cy="41" r="3.5" fill="#ff9500" /><path d="M24 19h24M24 30h24M24 41h24" stroke="#d1d1d6" strokeWidth="2" /></g>],
]

const sizeOf = bytes => (bytes < 1000 ? `${bytes} bytes` : bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`)

function Share({ leave, title, under, picture, actions }) {
  const [done, set] = useState()
  const act = async ([name, , work]) => { await work(); set(name); setTimeout(() => leave(name), 450) }
  return (
    <div style={{ padding: `${glass ? 20 : 14}px 0 calc(${bottom} ${glass ? '- 8px' : ''} + 12px)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px 14px' }}>
        <span style={{ width: 44, height: 44, borderRadius: 8, flex: 'none', background: picture ? `center / cover url("${picture}")` : 'var(--fill)', display: 'grid', placeItems: 'center', color: 'var(--second)' }}>{!picture && <Glyph name="file" />}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 15, lineHeight: '20px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</b>
          <span className="second small">{under}</span>
        </span>
        <button aria-label="Close" onClick={() => leave()} style={{ width: 30, height: 30, borderRadius: 15, background: 'var(--fill)', color: 'var(--second)', display: 'grid', placeItems: 'center' }}><Glyph name="close" size={15} weight={3} /></button>
      </div>
      <div style={{ display: 'flex', gap: 14, overflowX: 'auto', scrollbarWidth: 'none', padding: '14px 16px', borderTop: '.5px solid var(--line)', borderBottom: glass ? 0 : '.5px solid var(--line)' }}>
        {apps.map(([name, background, drawing]) => (
          <button key={name} onClick={() => act([name, null, () => {}])} style={{ flex: 'none', width: 66, display: 'grid', justifyItems: 'center', gap: 6, fontSize: 11, lineHeight: '14px', letterSpacing: 0 }}>
            <svg width="60" height="60" viewBox="0 0 60 60" style={{ background, borderRadius: name === 'AirDrop' ? 30 : 14, boxShadow: '0 0 0 .5px rgba(0,0,0,.1)' }}>{drawing}</svg>{name}
          </button>
        ))}
      </div>
      <div className="group" style={{ margin: '6px 16px 0', background: glass ? 'var(--fill)' : 'var(--cell)' }}>
        {actions.map(one => <button key={one[0]} className="row" onClick={() => act(one)} style={{ justifyContent: 'space-between', minHeight: glass ? 52 : 44 }}>{one[0]}<Glyph name={done === one[0] ? 'check' : one[1]} /></button>)}
      </div>
    </div>
  )
}
/** Ends with the name of what was chosen, or nothing. */
export const share = about => show(close => <Sheet close={close} kind="low" style={glass ? undefined : { background: 'var(--grouped)' }}>{leave => <Share leave={leave} {...about} />}</Sheet>)

export function shareFile(uri, more = {}) {
  const name = decodeURIComponent(uri.split('/').pop()), isPicture = /^image/.test(typeOf(name)), isFile = /^file:/.test(uri)
  return share({
    title: name, under: `${name.split('.').pop().toUpperCase()}${isFile && disk.isFile(pathOf(uri)) ? ` · ${sizeOf(disk.size(pathOf(uri)))}` : ''}`, picture: isPicture ? (isFile ? lend(uri) : uri) : undefined,
    actions: [['Copy', 'copy', () => {}], ['Save to Files', 'folder', () => download(uri)]], ...more,
  })
}
