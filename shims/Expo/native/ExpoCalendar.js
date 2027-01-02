import { allow, native } from './base'
import * as agenda from './system/agenda'

const permissions = allow(), dates = ({ startDate, endDate, dueDate, ...more }) => ({ ...more, ...Object.fromEntries(Object.entries({ startDate, endDate, dueDate }).filter(([, value]) => value).map(([key, value]) => [key, new Date(value).toISOString()])) })
/** What was set to nothing comes on its own. */
const fields = (details, nothing = []) => ({ ...dates(details), ...Object.fromEntries(nothing.map(key => [key, null])) })

class ExpoCalendarAttendee {
  constructor(one) { Object.assign(this, one) }
  async update(details, nothing) { Object.assign(this, fields(details, nothing)); agenda.savePerson({ ...this }) }
  async delete() { agenda.deletePerson(this.id) }
}
class ExpoCalendarEvent {
  #options
  constructor(one, options) { this.#options = options; Object.assign(this, typeof one === 'string' ? agenda.eventOf(one) : one) }
  async openInCalendar(options) { return agenda.openEvent(this, options) }
  async editInCalendar() { return agenda.editEvent({ ...this }) }
  getOccurrenceSync(options) { return new ExpoCalendarEvent(agenda.eventOf(this.id, options?.instanceStartDate), options) }
  async getAttendees() { return agenda.people(this.id).map(one => new ExpoCalendarAttendee(one)) }
  async createAttendee(one) { const id = agenda.savePerson(one, this.id); return new ExpoCalendarAttendee({ name: '', role: 'attendee', status: 'pending', type: 'person', ...one, id }) }
  async update(details, nothing) { agenda.saveEvent({ id: this.id, ...fields(details, nothing) }); Object.assign(this, agenda.eventOf(this.id)) }
  async delete() { agenda.deleteEvent(this.id, this.startDate, this.#options) }
}
class ExpoCalendarReminder {
  constructor(one) { Object.assign(this, typeof one === 'string' ? agenda.reminderOf(one) : one) }
  async update(details, nothing) { agenda.saveReminder({ id: this.id, ...fields(details, nothing) }); Object.assign(this, agenda.reminderOf(this.id)) }
  async delete() { agenda.deleteReminder(this.id) }
}
class ExpoCalendar {
  constructor(one) { Object.assign(this, typeof one === 'string' ? agenda.calendarOf(one) : one) }
  async listEvents(from, to) { return agenda.events([this.id], from, to).map(one => new ExpoCalendarEvent(one)) }
  async listReminders(from, to, status) { return agenda.reminders([this.id], status, from, to).map(one => new ExpoCalendarReminder(one)) }
  async createEvent(details) { return new ExpoCalendarEvent(agenda.saveEvent({ ...dates(details), calendarId: this.id })) }
  async createReminder(details) { return new ExpoCalendarReminder(agenda.saveReminder({ ...dates(details), calendarId: this.id })) }
  async addEventWithForm(options = {}) { return agenda.editEvent({ ...dates(options), calendarId: this.id }) }
  async update(details) { agenda.saveCalendar({ ...details, id: this.id }); Object.assign(this, agenda.calendarOf(this.id)) }
  async delete() { agenda.deleteCalendar(this.id) }
}
const whole = id => new ExpoCalendar(id)
export default native('ExpoCalendar', {
  ExpoCalendar, ExpoCalendarAttendee, ExpoCalendarEvent, ExpoCalendarReminder,
  getCalendarPermissions: permissions, requestCalendarPermissions: permissions, getRemindersPermissions: permissions, requestRemindersPermissions: permissions, getCalendarPermissionsAsync: permissions, requestCalendarPermissionsAsync: permissions, getRemindersPermissionsAsync: permissions, requestRemindersPermissionsAsync: permissions,
  getCalendars: async type => agenda.calendars(type).map(({ id }) => whole(id)), getCalendarById: async id => whole(id), getEventById: async id => new ExpoCalendarEvent(id), getReminderById: async id => new ExpoCalendarReminder(id),
  createCalendar: async details => whole(agenda.saveCalendar(details)), getDefaultCalendarSync: () => whole('home'), getSourcesSync: () => agenda.sources,
  listEvents: async (ids, from, to) => agenda.events(ids, from, to).map(one => new ExpoCalendarEvent(one)), async presentPicker() { const id = await agenda.pickCalendar(); return id ? whole(id) : null },

  getCalendarsAsync: async type => agenda.calendars(type), getDefaultCalendarAsync: async () => agenda.calendarOf('home'), saveCalendarAsync: async details => agenda.saveCalendar(details), deleteCalendarAsync: async id => agenda.deleteCalendar(id),
  getEventsAsync: async (from, to, ids) => agenda.events(ids, from, to), getEventByIdAsync: async (id, start) => agenda.eventOf(id, start), saveEventAsync: async details => agenda.saveEvent(dates(details)), deleteEventAsync: async ({ id, instanceStartDate }, options) => agenda.deleteEvent(id, instanceStartDate, options),
  getRemindersAsync: async (from, to, ids, status) => agenda.reminders(ids, status, from, to), getReminderByIdAsync: async id => agenda.reminderOf(id), saveReminderAsync: async details => agenda.saveReminder(dates(details)), deleteReminderAsync: async id => agenda.deleteReminder(id),
  getAttendeesForEventAsync: async ({ id }) => agenda.people(id), saveAttendeeForEventAsync: async (one, event) => agenda.savePerson(one, event), deleteAttendeeAsync: async id => agenda.deletePerson(id),
  getSourcesAsync: async () => agenda.sources, getSourceByIdAsync: async id => agenda.sources.find(one => one.id === id) ?? null,
  createEventInCalendarAsync: async (details = {}) => agenda.editEvent(dates(details)), openEventInCalendarAsync: async ({ id, instanceStartDate, ...options }) => agenda.openEvent(agenda.eventOf(id, instanceStartDate), options), editEventInCalendarAsync: async ({ id, instanceStartDate }) => agenda.editEvent(agenda.eventOf(id, instanceStartDate)),
  openEventInCalendar(id) { agenda.openEvent(agenda.eventOf(id)) },
})
