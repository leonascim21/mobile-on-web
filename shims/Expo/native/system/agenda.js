// The phone's calendars and reminders: a few made-up ones, and what the app adds.
import { useState } from 'react'
import { CodedError, kept, newId } from '../base'
import { starts } from './recur'
import { Bar, bottom, Glyph, Sheet, show } from './ui'

const iso = time => new Date(time).toISOString()
const cloud = { id: 'D2A7F15C-08B4-4E63-A1D9-6B3C5E90F724', type: 'caldav', name: 'iCloud' }, others = { id: 'Subscribed Calendars', type: 'subscribed', name: 'Other' }
export const sources = [cloud, others, { id: '5E0C4B38-FD21-4A97-8F6E-93A1D7C2B504', type: 'local', name: 'Default' }]
const calendar = (id, title, color, more) => ({ id, title, color, source: cloud, sourceId: cloud.id, type: 'caldav', entityType: 'event', allowsModifications: true, allowedAvailabilities: ['busy', 'free'], ...more })

function first() {
  const at = (days, hour, minute = 0) => { const date = new Date(); date.setHours(hour, minute, 0, 0); date.setDate(date.getDate() + days); return date.getTime() }
  const event = (calendarId, title, from, hours, more) => ({ id: newId(), calendarId, title, startDate: iso(from), endDate: iso(from + hours * 3600000), ...more })
  return {
    calendars: [calendar('home', 'Home', '#1BADF8'), calendar('work', 'Work', '#63DA38'), calendar('birthdays', 'Birthdays', '#8295AF', { type: 'birthdays', source: others, sourceId: others.id, allowsModifications: false, allowedAvailabilities: [] }), calendar('reminders', 'Reminders', '#FF9500', { entityType: 'reminder', allowedAvailabilities: [] })],
    events: [
      event('work', 'Team meeting', at(-7, 10), 0.5, { location: 'Room 4', recurrenceRule: { frequency: 'weekly', interval: 1 } }), event('home', 'Lunch with Nora', at(0, 12, 30), 1, { location: 'Harbour Café' }), event('home', 'Dentist', at(2, 9), 0.75, { location: '12 Mill Road', alarms: [{ relativeOffset: -60, method: 'default' }] }),
      event('work', 'Design review', at(1, 14), 1), event('home', 'Concert', at(5, 20), 2.5), event('birthdays', 'Kate’s birthday', at(9, 0), 24, { allDay: true }),
    ],
    reminders: [{ id: newId(), calendarId: 'reminders', title: 'Water the plants', dueDate: iso(at(1, 18)) }, { id: newId(), calendarId: 'reminders', title: 'Book the train', completed: true, completionDate: iso(at(-1, 9)) }], people: {},
  }
}
const store = kept.get('calendar') ?? first()
const save = () => kept.set('calendar', store)
save()
const need = (all, id, what) => all.find(one => one.id === id) ?? (() => { throw new CodedError(`ERR_${what.toUpperCase()}_NOT_FOUND`, `${what} with id ${id} could not be found`) })()

export const calendars = type => store.calendars.filter(one => !type || one.entityType === type)
export const calendarOf = id => need(store.calendars, id, 'Calendar')
const colour = one => (typeof one === 'number' ? `#${(one & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}` : one)
export function saveCalendar({ id, color, ...more }) {
  const known = Object.fromEntries(Object.entries({ ...more, color: colour(color) }).filter(([, value]) => value !== undefined))
  if (id) Object.assign(calendarOf(id), known)
  else store.calendars.push({ ...calendar(id = newId(), 'Calendar', '#1BADF8'), ...known, source: cloud, sourceId: cloud.id })
  save()
  return id
}
export function deleteCalendar(id) {
  calendarOf(id)
  store.calendars = store.calendars.filter(one => one.id !== id)
  for (const kind of ['events', 'reminders']) store[kind] = store[kind].filter(one => one.calendarId !== id)
  save()
}

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
/** As iOS gives it, at one of its times. */
function shown({ gone, ...event }, start = new Date(event.startDate).getTime()) {
  const length = new Date(event.endDate) - new Date(event.startDate)
  return { location: '', notes: '', alarms: [], recurrenceRule: null, allDay: false, availability: 'busy', status: 'none', timeZone: zone, url: null, organizer: null, creationDate: event.startDate, lastModifiedDate: event.startDate, isDetached: false, ...event, startDate: iso(start), endDate: iso(start + length), originalStartDate: iso(start) }
}
export const eventOf = (id, start) => shown(need(store.events, id, 'Event'), start && new Date(start).getTime())
export function events(ids, from, to) {
  return store.events.filter(one => ids.includes(one.calendarId)).flatMap(one => starts(new Date(one.startDate).getTime(), new Date(one.endDate) - new Date(one.startDate), one.recurrenceRule, new Date(from).getTime(), new Date(to).getTime()).filter(start => !one.gone?.includes(start)).map(start => shown(one, start)))
    .sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
}
export function saveEvent({ id, instanceStartDate: _, ...more }) {
  const known = Object.fromEntries(Object.entries(more).filter(([, value]) => value !== undefined))
  if (id) Object.assign(need(store.events, id, 'Event'), known)
  else {
    const target = calendarOf(known.calendarId ??= 'home')
    if (!target.allowsModifications) throw new CodedError('ERR_CALENDAR_NOT_MODIFIABLE', `The calendar '${target.title}' doesn’t allow modifications`)
    const startDate = known.startDate ?? iso(Date.now())
    store.events.push({ id: id = newId(), title: '', ...known, startDate, endDate: known.endDate ?? iso(new Date(startDate).getTime() + 3600000) })
  }
  save()
  return id
}
/** One of an event that comes back can go alone, or with all after it. */
export function deleteEvent(id, start, { futureEvents } = {}) {
  const event = need(store.events, id, 'Event'), time = start && event.recurrenceRule ? new Date(start).getTime() : undefined
  if (time && !futureEvents) event.gone = [...event.gone ?? [], time]
  else if (time > new Date(event.startDate).getTime()) event.recurrenceRule = { ...event.recurrenceRule, endDate: iso(time - 1000) }
  else store.events = store.events.filter(one => one.id !== id)
  save()
}
const shownReminder = one => ({ location: null, notes: null, alarms: [], recurrenceRule: null, completed: false, timeZone: zone, url: null, creationDate: null, lastModifiedDate: null, ...one })
export const reminderOf = id => shownReminder(need(store.reminders, id, 'Reminder'))
export function reminders(ids, status, from, to) {
  const inside = time => (!from || !time || new Date(time) >= new Date(from)) && (!to || !time || new Date(time) <= new Date(to))
  return store.reminders.filter(one => (!ids?.length || ids.includes(one.calendarId)) && (!status || (status === 'completed') === !!one.completed) && inside(one.dueDate)).map(shownReminder)
}
export function saveReminder({ id, ...more }) {
  const known = Object.fromEntries(Object.entries(more).filter(([, value]) => value !== undefined))
  if (known.completed && !known.completionDate) known.completionDate = iso(Date.now())
  if (id) Object.assign(need(store.reminders, id, 'Reminder'), known)
  else store.reminders.push({ id: id = newId(), calendarId: 'reminders', title: '', ...known })
  save()
  return id
}
export function deleteReminder(id) { need(store.reminders, id, 'Reminder'); store.reminders = store.reminders.filter(one => one.id !== id); save() }
export const people = id => { need(store.events, id, 'Event'); return store.people[id] ?? [] }
export function savePerson(person, event) {
  const at = event ?? Object.keys(store.people).find(one => store.people[one].some(({ id }) => id === person.id)), id = person.id ?? newId()
  store.people[at] = [...(store.people[at] ?? []).filter(one => one.id !== id), { ...person, id }]
  save()
  return id
}
export function deletePerson(id) { for (const event in store.people) store.people[event] = store.people[event].filter(one => one.id !== id); save() }

const local = time => { const date = new Date(time); return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const line = { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }
function Editor({ leave, event, isNew }) {
  const [one, set] = useState(event), change = more => set({ ...one, ...more }), field = { width: '100%', userSelect: 'text' }
  const day = (key, label) => <label className="row" style={line}>{label}<input type={one.allDay ? 'date' : 'datetime-local'} value={local(one[key]).slice(0, one.allDay ? 10 : 16)} onChange={({ target }) => target.value && change({ [key]: iso(new Date(target.value.length > 10 ? target.value : `${target.value}T00:00`)) })} onClick={({ target }) => target.showPicker?.()} style={{ textAlign: 'right', color: 'var(--second)', cursor: 'pointer' }} /></label>
  return (
    <>
      <Bar title={isNew ? 'New Event' : 'Edit Event'} onCancel={() => leave(null)} done={isNew ? 'Add' : 'Done'} onDone={() => leave(one)} disabled={!one.title || one.endDate < one.startDate} />
      <div className="body" style={{ padding: `12px 0 ${bottom}` }}>
        <div className="group"><label className="row"><input style={field} placeholder="Title" value={one.title ?? ''} onChange={({ target }) => change({ title: target.value })} /></label><label className="row"><input style={field} placeholder="Location" value={one.location ?? ''} onChange={({ target }) => change({ location: target.value })} /></label></div>
        <div className="group">
          <button className="row" style={line} role="switch" aria-checked={!!one.allDay} onClick={() => change({ allDay: !one.allDay })}>All-day<span style={{ width: 51, height: 31, borderRadius: 16, padding: 2, background: one.allDay ? 'var(--green)' : 'var(--fill)', transition: 'background .2s' }}><i style={{ display: 'block', width: 27, height: 27, borderRadius: 14, background: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,.2)', transform: one.allDay ? 'translateX(20px)' : 'none', transition: 'transform .2s' }} /></span></button>
          {day('startDate', 'Starts')}{day('endDate', 'Ends')}
        </div>
        <div className="group"><label className="row" style={line}>Calendar<select value={one.calendarId} onChange={({ target }) => change({ calendarId: target.value })} style={{ font: 'inherit', border: 0, background: 'none', color: 'var(--second)', textAlign: 'right', appearance: 'none' }}>{calendars('event').filter(other => other.allowsModifications).map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label></div>
        <div className="group"><label className="row"><textarea rows={4} style={{ ...field, resize: 'none' }} placeholder="Notes" value={one.notes ?? ''} onChange={({ target }) => change({ notes: target.value })} /></label></div>
        {!isNew && <div className="group"><button className="row" onClick={() => leave('delete')} style={{ color: 'var(--red)', justifyContent: 'center' }}>Delete Event</button></div>}
      </div>
    </>
  )
}
/** Ends as Expo's dialogs do: `{ action, id }`. */
export async function editEvent(event) {
  const isNew = !event.id, start = event.startDate ? new Date(event.startDate) : new Date(Math.ceil(Date.now() / 3600000) * 3600000)
  const done = await show(close => <Sheet close={close} grouped otherwise={null}>{leave => <Editor leave={leave} isNew={isNew} event={{ calendarId: 'home', startDate: iso(start), endDate: iso(start.getTime() + 3600000), ...Object.fromEntries(Object.entries(event).filter(([, value]) => value !== undefined && value !== null)) }} />}</Sheet>)
  if (!done) return { action: 'canceled', id: null }
  if (done === 'delete') { deleteEvent(event.id, event.startDate); return { action: 'deleted', id: null } }
  const { title, location, allDay, startDate, endDate, calendarId, notes } = done
  return { action: 'saved', id: saveEvent(isNew ? done : { id: event.id, title, location, allDay, startDate, endDate, calendarId, notes }) }
}
export async function openEvent(event, { allowsEditing = true } = {}) {
  const { title, color } = calendarOf(event.calendarId), text = (time, more) => new Date(time).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', ...more }), hours = { hour: 'numeric', minute: '2-digit' }
  const next = await show(close => <Sheet close={close} grouped otherwise="done">{leave => (
    <>
      <div className="bar"><button onClick={() => leave('done')} aria-label="Done"><Glyph name="back" /></button><b>Event Details</b>{allowsEditing ? <button onClick={() => leave('edit')}>Edit</button> : <span />}</div>
      <div className="body" style={{ padding: `16px 0 ${bottom}` }}>
        <div style={{ padding: '0 20px 20px' }}><b style={{ fontSize: 24, lineHeight: '30px', fontWeight: 700, letterSpacing: 0 }}>{event.title}</b>{event.location && <div className="second">{event.location}</div>}<div className="second" style={{ marginTop: 10 }}>{event.allDay ? text(event.startDate) : <>{text(event.startDate)}<br />from {new Date(event.startDate).toLocaleTimeString('en-US', hours)} to {new Date(event.endDate).toLocaleTimeString('en-US', hours)}</>}</div></div>
        <div className="group"><div className="row" style={line}>Calendar<span className="second" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: color }} />{title}</span></div></div>
        {event.notes && <div className="group" style={{ padding: '12px 16px' }}><span className="small">Notes</span><div style={{ whiteSpace: 'pre-line' }}>{event.notes}</div></div>}
      </div>
    </>
  )}</Sheet>)
  if (next !== 'edit') return { action: 'done', id: null }
  const { action, id } = await editEvent(event)
  return { action: action === 'deleted' ? 'deleted' : 'done', id }
}
export const pickCalendar = () => show(close => <Sheet close={close} grouped otherwise={null}>{leave => (
  <>
    <Bar title="Calendar" onCancel={() => leave(null)} />
    <div className="body" style={{ paddingTop: 12 }}><div className="group">{calendars('event').filter(one => one.allowsModifications).map(({ id, title, color }) => <button key={id} className="row" onClick={() => leave(id)}><i style={{ width: 12, height: 12, borderRadius: 6, background: color }} />{title}</button>)}</div></div>
  </>
)}</Sheet>)
