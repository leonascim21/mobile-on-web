// The phone's calendar for packages that aren't Expo's.
import { calendarOf, calendars, deleteCalendar, deleteEvent, editEvent, eventOf, events, openEvent, people, saveCalendar, saveEvent } from '../native/system/agenda'
import { provide, silent } from '../react-native/NativeModules'

const failed = message => Object.assign(new Error(message), { code: 'error' }), iso = value => new Date(value).toISOString()
const about = ({ id, title, source, allowsModifications, allowedAvailabilities, color }) => ({ id, title, source: source.name, allowsModifications, allowedAvailabilities, color })
function toTheirs(event) {
  const rule = event.recurrenceRule
  return {
    id: event.id, calendar: about(calendarOf(event.calendarId)), title: event.title, location: event.location ?? '', notes: event.notes ?? '', url: event.url ?? '', startDate: event.startDate, endDate: event.endDate, occurrenceDate: event.startDate, allDay: event.allDay, isDetached: event.isDetached, availability: event.availability, timeZone: event.timeZone,
    alarms: event.alarms.map(one => ({ date: one.absoluteDate ? iso(one.absoluteDate) : iso(new Date(event.startDate).getTime() + (one.relativeOffset ?? 0) * 60000) })), attendees: people(event.id).map(({ name = '', email = '', phone = '' }) => ({ name, email, phone })),
    recurrence: rule?.frequency ?? '', recurrenceRule: rule ? { frequency: rule.frequency, interval: rule.interval ?? 1, ...rule.endDate && { endDate: iso(rule.endDate) }, ...rule.occurrence && { occurrence: rule.occurrence } } : { frequency: '', interval: '', occurrence: '', endDate: '' },
  }
}
const ruleOf = ({ frequency, interval, occurrence, endDate }) => (['daily', 'weekly', 'monthly', 'yearly'].includes(frequency) ? { frequency, interval: Math.max(1, interval || 1), ...endDate ? { endDate: iso(endDate) } : occurrence > 0 && { occurrence } } : null)
const find = id => { try { return eventOf(id) } catch { return null } }

provide({
  RNCalendarEvents: silent({
    checkPermissions: async () => 'authorized', requestPermissions: async () => 'authorized',
    findCalendars: async () => calendars('event').map(one => ({ ...about(one), isPrimary: one.id === 'home' })),
    async saveCalendar({ title, color, entityType = 'event' }) {
      if (!['event', 'reminder'].includes(entityType)) throw failed(`Calendar entityType ${entityType} is not supported`)
      return saveCalendar({ title, color: color ?? undefined, entityType })
    },
    async removeCalendar(id) { try { deleteCalendar(id) } catch { throw failed('That calendar does not exist.') } return true },
    fetchAllEvents: async (from, to, ids) => events(ids?.length ? ids : calendars('event').map(one => one.id), from, to).map(toTheirs),
    findEventById: async id => { const one = find(id); return one ? toTheirs(one) : null },
    async saveEvent(title, details, { exceptionDate } = {}) {
      const before = details.id ? find(details.id) : null, { startDate, endDate, recurrence, recurrenceRule, alarms, url, calendarId } = details
      if (details.id && !before) throw failed('The event does not exist.')
      if (!before && !startDate) throw failed('No start date has been set.')
      if (!before && !endDate) throw failed('No end date has been set.')
      if (startDate && endDate && new Date(endDate) < new Date(startDate)) throw failed('The start date must be before the end date.')
      const now = {
        title, location: details.location, notes: details.notes, allDay: details.allDay, availability: details.availability, timeZone: details.timeZone, url: url ? encodeURI(decodeURI(url)) : undefined, startDate: startDate && iso(startDate), endDate: endDate && iso(endDate),
        alarms: alarms?.map(({ date }) => (typeof date === 'number' ? { relativeOffset: date } : { absoluteDate: iso(date ?? startDate) })), recurrenceRule: recurrenceRule ? ruleOf(recurrenceRule) : recurrence ? ruleOf({ frequency: recurrence }) : undefined,
      }
      if (before && exceptionDate) {
        // Only that one is different from now on.
        deleteEvent(before.id, exceptionDate)
        const { id: _, ...rest } = before, length = new Date(before.endDate) - new Date(before.startDate)
        return saveEvent({ ...rest, ...Object.fromEntries(Object.entries(now).filter(([, value]) => value !== undefined)), recurrenceRule: null, isDetached: true, startDate: iso(exceptionDate), endDate: now.endDate ?? iso(new Date(exceptionDate).getTime() + length) })
      }
      const isThere = calendars('event').some(one => one.id === calendarId)
      try { return saveEvent(before ? { id: before.id, ...now } : { ...now, calendarId: isThere ? calendarId : undefined }) } catch (error) { throw failed(error.message) }
    },
    async removeEvent(id, { futureEvents, exceptionDate } = {}) {
      const one = find(id)
      if (!one) throw failed('No event found.')
      deleteEvent(id, exceptionDate ?? one.startDate, { futureEvents })
      return true
    },
  }),
})

const told = ({ action, id }) => ({ action: { saved: 'SAVED', canceled: 'CANCELED', deleted: 'DELETED', done: 'DONE' }[action], ...id && { eventIdentifier: id, calendarItemIdentifier: id } })
const theirs = id => find(id) ?? (() => { throw failed('The event does not exist.') })()
provide({
  AddCalendarEvent: silent({
    DELETED: 'DELETED', SAVED: 'SAVED', CANCELED: 'CANCELED', DONE: 'DONE', RESPONDED: 'RESPONDED',
    presentEventCreatingDialog: async ({ title = '', location, startDate, endDate, notes, url, allDay }) => told(await editEvent({ title, location, startDate: startDate && iso(startDate), endDate: endDate && iso(endDate), notes, url, allDay })),
    presentEventEditingDialog: async ({ eventId }) => told(await editEvent(theirs(eventId))), presentEventViewingDialog: async ({ eventId, allowsEditing = false }) => told(await openEvent(theirs(eventId), { allowsEditing })),
  }),
})
