// The contacts of the phone: a few made-up people, and what the app or the visitor adds. They are kept in the words of Expo's
// older package, with months from 0.
import { useEffect, useState } from 'react'
import { Emitter, kept, newId } from '../base'
import { addBlob, lend } from './disk'
import { paint, toFile } from './photos'
import { Bar, bottom, Glyph, Sheet, show } from './ui'

export const changes = new Emitter()
const person = (number, firstName, lastName, phone, more) => ({
  id: `3F1B8C2${number}-94AE-4D07-B6E5-7A2C0D9F58${number}1:ABPerson`, contactType: 'person', firstName, lastName, phoneNumbers: [{ id: `phone-${number}`, label: 'mobile', number: phone }], emails: [{ id: `mail-${number}`, label: 'home', email: `${firstName}.${lastName}@example.com`.toLowerCase().normalize('NFD').replace(/[^\w.@]/g, '') }], ...more,
})
const made = [
  person(1, 'Kate', 'Bell', '(555) 010-4848', { company: 'Creative Consulting', jobTitle: 'Producer', birthday: { day: 20, month: 0, year: 1988, label: 'birthday' }, addresses: [{ id: 'home-1', label: 'work', street: '165 Davis Street', city: 'Hillsborough', region: 'CA', postalCode: '94010', country: 'United States', isoCountryCode: 'us' }], picture: 3 }),
  person(2, 'Daniel', 'Higgins', '(555) 010-7270', { nickname: 'Dan', birthday: { day: 4, month: 6, label: 'birthday' }, addresses: [{ id: 'home-2', label: 'home', street: '332 Laguna Street', city: 'Corte Madera', region: 'CA', postalCode: '94925', country: 'United States', isoCountryCode: 'us' }] }),
  person(3, 'Nora', 'Lindqvist', '(555) 010-3921', { company: 'Nordlys Architects', jobTitle: 'Architect', picture: 6 }),
  person(4, 'Mateo', 'Fernández', '(555) 010-6614', { emails: [{ id: 'mail-4', label: 'home', email: 'mateo@example.com' }, { id: 'mail-4b', label: 'work', email: 'm.fernandez@example.org' }] }),
  person(5, 'Amara', 'Okafor', '(555) 010-8133', { company: 'City Hospital', jobTitle: 'Nurse', birthday: { day: 12, month: 10, year: 1991, label: 'birthday' }, picture: 9 }),
  person(6, 'Yuki', 'Tanaka', '(555) 010-5527', { urlAddresses: [{ id: 'url-6', label: 'homepage', url: 'https://example.com/yuki' }] }),
  person(7, 'Priya', 'Sharma', '(555) 010-2096', { note: 'Plays tennis on Thursdays' }),
  person(8, 'Tom', 'Becker', '(555) 010-9402', { relationships: [{ id: 'kin-8', label: 'sister', name: 'Anna Becker' }] }),
]
export const nameOf = one => [one.namePrefix, one.firstName, one.middleName, one.lastName, one.nameSuffix].filter(Boolean).join(' ') || one.company || ''

const box = { id: '8A6D13F0-5C2E-4B9A-9F47-E1C0B7352D84:ABAccount', name: 'iCloud', type: 'cardDAV' }
export const containers = [box]
const store = kept.get('contacts') ?? { people: made, groups: [], starred: [] }
function save() { kept.set('contacts', store); changes.emit('change') }

const lists = ['phoneNumbers', 'emails', 'addresses', 'urlAddresses', 'socialProfiles', 'instantMessageAddresses', 'dates', 'relationships', 'extraNames']
const withIds = one => ({ ...one, ...Object.fromEntries(lists.filter(name => one[name]).map(name => [name, one[name].map(part => ({ ...part, id: part.id ?? newId() }))])) })

export const people = () => store.people
export const find = id => store.people.find(one => one.id === id)
export function put(one) {
  const { id = `${newId()}:ABPerson` } = one, now = withIds({ contactType: 'person', ...one, id }), at = store.people.findIndex(other => other.id === id)
  if (at < 0) store.people.push(now)
  else store.people[at] = now
  save()
  return id
}
export function remove(id) {
  store.people = store.people.filter(one => one.id !== id)
  for (const group of store.groups) group.ids = group.ids.filter(one => one !== id)
  save()
}
export const groups = () => store.groups
export const changeGroups = change => { store.groups = change(store.groups); save() }
export const isStarred = id => store.starred.includes(id)
export const star = (id, on) => { store.starred = on ? [...new Set([...store.starred, id])] : store.starred.filter(one => one !== id); save() }

/** The file of someone's picture, or null. */
export async function pictureOf(one) {
  if (one.image?.uri) return one.image
  if (one.picture === undefined) return null
  const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 320 }), from = paint(one.picture, 320, 320)
  canvas.getContext('2d').drawImage(from, 0, 0)
  return { uri: await addBlob('file:///var/mobile/Library/AddressBook/', await toFile(canvas), `${one.id.slice(0, 8)}.jpg`), width: 320, height: 320 }
}
const clean = text => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export function search(text, all = store.people) { const words = clean(text).split(/\s+/); return all.filter(one => words.every(word => clean(`${nameOf(one)} ${one.nickname ?? ''} ${one.company ?? ''}`).includes(word))) }
export const sortBy = name => (a, b) => (a[name] ?? nameOf(a)).localeCompare(b[name] ?? nameOf(b))

const initials = one => [one.firstName, one.lastName].filter(Boolean).map(part => [...part][0]).join('') || [...nameOf(one)][0] || ''
function Face({ one, size = 40 }) {
  const [picture, set] = useState()
  useEffect(() => { pictureOf(one).then(image => set(image?.uri)) }, [one.id])
  return <span style={{ width: size, height: size, flex: 'none', borderRadius: '50%', background: picture ? `center / cover url("${/^file:/.test(picture) ? lend(picture) : picture}")` : 'linear-gradient(#a5abb9, #858994)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: size * 0.42, fontWeight: 500, letterSpacing: 0 }}>{!picture && initials(one)}</span>
}
function List({ leave, many }) {
  const [text, set] = useState(''), [chosen, choose] = useState([]), all = search(text).sort(sortBy('lastName'))
  return (
    <>
      <Bar title="Contacts" onCancel={() => leave(many ? [] : null)} done={many ? 'Done' : undefined} onDone={() => leave(chosen)} />
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 16px 8px', height: 36, padding: '0 10px', borderRadius: 18, background: 'var(--fill)', color: 'var(--second)' }}><Glyph name="search" size={18} /><input aria-label="Search" placeholder="Search" value={text} onChange={event => set(event.target.value)} style={{ flex: 1, minWidth: 0, color: 'var(--label)' }} /></label>
      <div className="body" style={{ paddingBottom: bottom }}>
        {all.map(one => (
          <button key={one.id} className="row" style={{ padding: '8px 16px' }} onClick={() => (many ? choose(chosen.includes(one.id) ? chosen.filter(id => id !== one.id) : [...chosen, one.id]) : leave(one.id))}>
            <Face one={one} /><span style={{ flex: 1 }}>{one.firstName} <b style={{ fontWeight: 600 }}>{one.lastName ?? (one.firstName ? '' : nameOf(one))}</b></span>{chosen.includes(one.id) && <span style={{ color: 'var(--blue)' }}><Glyph name="check" /></span>}
          </button>
        ))}
      </div>
    </>
  )
}
/** The id of who was chosen, or null. With `many` a list. */
export const pick = many => show(close => <Sheet close={close} otherwise={many ? [] : null}>{leave => <List leave={leave} many={many} />}</Sheet>)

const fields = [['firstName', 'First name'], ['lastName', 'Last name'], ['company', 'Company']]
const numbers = [['phoneNumbers', 'number', 'phone', 'mobile', 'tel'], ['emails', 'email', 'email', 'home', 'email']]
function Form({ leave, one: first, isNew, options }) {
  const [one, set] = useState(first), edit = { width: '100%', userSelect: 'text' }
  const save = () => leave({ ...one, ...Object.fromEntries(numbers.map(([list, key]) => [list, (one[list] ?? []).filter(part => part[key])])) })
  return (
    <>
      <Bar title={isNew ? 'New Contact' : ''} onCancel={() => leave(null)} cancel={options.cancelButtonTitle ?? 'Cancel'} done="Done" onDone={save} disabled={!nameOf(one)} />
      <div className="body" style={{ paddingBottom: bottom }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 10, padding: '12px 0 20px' }}><Face one={one} size={110} /></div>
        <div className="group">{fields.map(([key, label]) => <label key={key} className="row"><input style={edit} placeholder={label} value={one[key] ?? ''} onChange={event => set({ ...one, [key]: event.target.value })} /></label>)}</div>
        {numbers.map(([list, key, word, label, type]) => (
          <div key={list} className="group">
            {(one[list] ?? []).map((part, index) => <label key={index} className="row"><span style={{ color: 'var(--blue)', width: 64, flex: 'none' }}>{part.label}</span><input type={type} autoFocus={part.fresh} placeholder={word[0].toUpperCase() + word.slice(1)} style={edit} value={part[key] ?? ''} onChange={event => set({ ...one, [list]: one[list].map((other, at) => (at === index ? { label: other.label, id: other.id, [key]: event.target.value } : other)) })} /></label>)}
            <button className="row" onClick={() => set({ ...one, [list]: [...one[list] ?? [], { label, fresh: true }] })}><span style={{ width: 22, height: 22, borderRadius: 11, background: 'var(--green)', color: '#fff', display: 'grid', placeItems: 'center' }}><Glyph name="add" size={14} weight={3} /></span>add {word}</button>
          </div>
        ))}
        <div className="group"><label className="row"><textarea rows={3} placeholder="Notes" style={{ ...edit, resize: 'none' }} value={one.note ?? ''} onChange={event => set({ ...one, note: event.target.value })} /></label></div>
      </div>
    </>
  )
}
/** Gives back the id of who was saved, or null. */
export async function form(one, { isNew, options = {} } = {}) {
  const done = await show(close => <Sheet close={close} grouped otherwise={null}>{leave => <Form {...{ leave, one, isNew, options }} />}</Sheet>)
  return done ? put(done) : null
}
function Card({ leave, one }) {
  const rows = [...(one.phoneNumbers ?? []).map(part => [part.label, part.number]), ...(one.emails ?? []).map(part => [part.label, part.email]), ...(one.addresses ?? []).map(part => [part.label, [part.street, `${part.city ?? ''} ${part.region ?? ''} ${part.postalCode ?? ''}`.trim(), part.country].filter(Boolean).join('\n')]), ...one.note ? [['Notes', one.note]] : []]
  return (
    <>
      <Bar title="" onCancel={() => leave()} cancel="Done" />
      <div className="body" style={{ paddingBottom: bottom }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 8, padding: '8px 0 24px' }}><Face one={one} size={110} /><b style={{ fontSize: 28, lineHeight: '34px', fontWeight: 600, letterSpacing: 0.3 }}>{nameOf(one)}</b>{one.company && one.firstName && <span className="second">{one.company}</span>}</div>
        {rows.map(([label, value], index) => <div key={index} className="group" style={{ padding: '10px 16px', marginBottom: 10 }}><span className="small">{label}</span><br /><span style={{ color: label === 'Notes' ? undefined : 'var(--blue)', whiteSpace: 'pre-line', userSelect: 'text' }}>{value}</span></div>)}
      </div>
    </>
  )
}
export const showCard = one => show(close => <Sheet close={close} grouped>{leave => <Card leave={leave} one={one} />}</Sheet>)

export function toCard(one) {
  const line = (name, value) => (value ? [`${name}:${String(value).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n')}`] : [])
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${one.lastName ?? ''};${one.firstName ?? ''};${one.middleName ?? ''};${one.namePrefix ?? ''};${one.nameSuffix ?? ''}`, ...line('FN', nameOf(one)), ...line('ORG', one.company), ...line('TITLE', one.jobTitle), ...line('NOTE', one.note),
    ...(one.phoneNumbers ?? []).map(part => `TEL;TYPE=${part.label}:${part.number}`), ...(one.emails ?? []).map(part => `EMAIL;TYPE=${part.label}:${part.email}`), ...(one.addresses ?? []).map(part => `ADR;TYPE=${part.label}:;;${part.street ?? ''};${part.city ?? ''};${part.region ?? ''};${part.postalCode ?? ''};${part.country ?? ''}`), 'END:VCARD', ''].join('\r\n')
}
