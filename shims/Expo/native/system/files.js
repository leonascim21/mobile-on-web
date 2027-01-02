// Choosing files as in iOS's own Files, and looking at one.
import { useEffect, useState } from 'react'
import { lend, load, pathOf, toText, typeOf } from './disk'
import { toPDF } from './pdf'
import { fileOf, photos, thumbnail, toFile } from './photos'
import { Bar, bottom, choose, Glyph, Sheet, show } from './ui'

async function letter(title, lines) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1224, height: 1584 }), c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1224, 1584)
  c.fillStyle = '#1c3d5a'
  c.fillRect(0, 0, 1224, 24)
  c.font = '700 64px Georgia, serif'
  c.fillText(title, 120, 200)
  c.fillStyle = '#333'
  c.font = '30px Georgia, serif'
  lines.forEach((line, index) => c.fillText(line, 120, 320 + index * 56))
  return new Blob([toPDF([{ bytes: new Uint8Array(await (await toFile(canvas)).arrayBuffer()), width: 1224, height: 1584 }], 612, 792)], { type: 'application/pdf' })
}
const documents = [
  { name: 'Travel Plan.pdf', when: 'Yesterday', size: '86 KB', make: () => letter('Travel Plan', ['Friday: train at 8:42, platform 5', 'Saturday: boat to the island, lunch at the harbour', 'Sunday: museum in the morning, home at 18:10', '', 'Booking: K4T-92B']) },
  { name: 'Shopping List.txt', when: 'Monday', size: '92 bytes', make: () => new Blob(['Tomatoes\nBasil\nMozzarella\nOlive oil\nBread\nCoffee beans\nLemons\nA card for Nora\n'], { type: 'text/plain' }) },
  { name: 'Expenses.csv', when: '12 May', size: '158 bytes', make: () => new Blob(['Date,What,Amount\n2025-05-02,Train,48.20\n2025-05-03,Hotel,129.00\n2025-05-03,Dinner,36.50\n2025-05-04,Museum,14.00\n'], { type: 'text/csv' }) },
  { name: 'Settings.json', when: '3 May', size: '61 bytes', make: () => new Blob(['{\n  "name": "Demo",\n  "units": "metric",\n  "reminders": true\n}\n'], { type: 'application/json' }) },
]
/** Whether a file is of one of the kinds: `image/*`, or one of Apple's names for them. */
export function isOf(types, mime) {
  const apple = { 'public.image': 'image/', 'public.movie': 'video/', 'public.video': 'video/', 'public.audio': 'audio/', 'public.text': 'text/', 'public.plain-text': 'text/plain', 'com.adobe.pdf': 'application/pdf', 'public.json': 'application/json', 'public.comma-separated-values-text': 'text/csv' }
  return !types.length || types.some(type => type === '*/*' || ['public.item', 'public.data', 'public.content'].includes(type) || (apple[type] ? mime.startsWith(apple[type]) : type.endsWith('/*') ? mime.startsWith(type.slice(0, -1)) : type === mime))
}

const Page = ({ name }) => (
  <span style={{ width: 56, height: 72, borderRadius: 5, background: '#fff', border: '.5px solid rgba(0,0,0,.15)', boxShadow: '0 1px 4px rgba(0,0,0,.12)', display: 'grid', placeItems: 'end center', padding: 6, color: '#8e8e93', font: '700 11px -apple-system, "Demo Sans", system-ui' }}>{name.split('.').pop().toUpperCase()}</span>
)
function Files({ leave, types, multiple }) {
  const [chosen, set] = useState([]), pictures = photos().filter(one => one.type === 'photo').slice(0, 2)
  const all = [...documents, ...pictures.map(one => ({ name: one.name, when: '28 April', size: '240 KB', picture: thumbnail(one), make: async () => new Blob([(await load(await fileOf(one))).bytes], { type: 'image/jpeg' }) }))]
  const end = async list => leave(await Promise.all(list.map(async one => new File([await one.make()], one.name, { type: typeOf(one.name) }))))
  const own = async () => { const files = await choose({ multiple, accept: types.filter(type => type.includes('/') && type !== '*/*').join(',') }); if (files.length) leave(files) }
  return (
    <>
      <Bar title="Recents" onCancel={() => leave([])} done={multiple ? 'Open' : undefined} disabled={!chosen.length} onDone={() => end(chosen)} />
      <div className="body" style={{ padding: '12px 12px 110px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '22px 8px' }}>
          {all.map(one => {
            const fits = isOf(types, typeOf(one.name)), isChosen = chosen.some(({ name }) => name === one.name)
            return (
              <button key={one.name} disabled={!fits} onClick={() => (multiple ? set(isChosen ? chosen.filter(({ name }) => name !== one.name) : [...chosen, one]) : end([one]))} style={{ display: 'grid', justifyItems: 'center', gap: 6, opacity: fits ? undefined : 0.35 }}>
                <span style={{ height: 76, display: 'grid', placeItems: 'end', position: 'relative' }}>
                  {one.picture ? <img src={one.picture} alt="" style={{ maxWidth: 88, maxHeight: 72, borderRadius: 5, boxShadow: '0 1px 4px rgba(0,0,0,.2)' }} /> : <Page name={one.name} />}
                  {isChosen && <i style={{ position: 'absolute', right: -8, bottom: -6, width: 24, height: 24, borderRadius: 12, background: 'var(--blue)', border: '1.5px solid #fff', color: '#fff', display: 'grid', placeItems: 'center' }}><Glyph name="check" size={13} weight={3} /></i>}
                </span>
                <span style={{ fontSize: 13, lineHeight: '17px', letterSpacing: -0.1 }}>{one.name}<br /><span className="second" style={{ fontSize: 11, lineHeight: '14px' }}>{one.when}<br />{one.size}</span></span>
              </button>
            )
          })}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: `calc(${bottom} + 8px)`, display: 'flex', justifyContent: 'center' }}>
        <button className="round" onClick={own} style={{ display: 'flex', gap: 8, padding: '0 20px' }}><Glyph name="folder" size={20} />Your Own Files</button>
      </div>
    </>
  )
}
/** The chosen files, as a browser has them. None if the sheet is closed. */
export const pickFiles = ({ types = [], multiple = false } = {}) => show(close => <Sheet close={close} otherwise={[]}>{leave => <Files {...{ leave, types, multiple }} />}</Sheet>)

function Look({ uri, mime }) {
  const [text, set] = useState('')
  useEffect(() => { if (/^text|json|xml/.test(mime)) load(uri).then(({ bytes }) => set(toText(bytes)), () => {}) }, [uri])
  const fill = { width: '100%', height: '100%', border: 0, objectFit: 'contain', display: 'block' }
  if (/^image/.test(mime)) return <img src={uri} alt="" style={fill} />
  if (/^(?:video|audio)/.test(mime)) return <video src={uri} controls playsInline style={fill} />
  if (mime === 'application/pdf') return <iframe src={lend(uri)} title="PDF" style={fill} />
  if (text) return <pre style={{ margin: 0, padding: 16, font: '13px/19px ui-monospace, Menlo, monospace', whiteSpace: 'pre-wrap', userSelect: 'text' }}>{text}</pre>
  return <div className="second" style={{ height: '100%', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12 }}><Page name={uri} />{decodeURIComponent(uri.split('/').pop())}</div>
}
/** Lets the visitor have a file. A browser only opens one of another server, which must not take the place of the app. */
export function download(uri, name = decodeURIComponent(uri.split('/').pop())) {
  const link = Object.assign(document.createElement('a'), { href: /^file:/.test(uri) ? lend(uri) : uri, download: name, rel: 'noopener' })
  if (/^https?:$/.test(link.protocol) && link.origin !== window.location.origin) link.target = '_blank'
  if (/^(?:https?|blob|data):$/.test(link.protocol)) link.click()
}
export const preview = (uri, title = pathOf(uri).split('/').pop()) => show(close => (
  <Sheet close={close}>{leave => (
    <>
      <Bar title={title} onCancel={() => leave()} cancel="Done" />
      <div className="body"><Look uri={uri} mime={typeOf(uri)} /></div>
    </>
  )}</Sheet>
))
