import { describe, expect, it } from 'vitest'
// @ts-expect-error Plain JavaScript
import { Database, Session, invert, useStore } from '../shims/Expo/native/sqlite/database.js'
// @ts-expect-error Plain JavaScript
import { starts } from '../shims/Expo/native/system/recur.js'
// @ts-expect-error Plain JavaScript
import { wav } from '../shims/Expo/native/system/sound.js'
// @ts-expect-error Plain JavaScript
import { match, next, parts } from '../shims/Expo/native/system/when.js'

const at = (...parts: [number, number, number, number?, number?]) => new Date(...parts).getTime()

describe('when a notification comes', () => {
  // A Friday.
  const now = at(2027, 0, 1, 10, 30)
  it('comes today or tomorrow', () => {
    expect(next({ type: 'daily', hour: 11, minute: 0 }, now)).toBe(at(2027, 0, 1, 11))
    expect(next({ type: 'daily', hour: 9, minute: 0 }, now)).toBe(at(2027, 0, 2, 9))
  })
  it('counts weekdays from Sunday, and months of a yearly one from 0', () => {
    expect(next({ type: 'weekly', weekday: 2, hour: 9, minute: 0 }, now)).toBe(at(2027, 0, 4, 9))
    expect(parts({ type: 'yearly', month: 1, day: 14, hour: 8, minute: 0 })).toEqual({ month: 2, day: 14, hour: 8, minute: 0 })
  })
  it('waits for a day that not every month has', () => expect(match({ day: 31, hour: 0 }, at(2027, 1, 1))).toBe(at(2027, 2, 31)))
  it('never comes in a year that is over', () => expect(match({ year: 2020 }, now)).toBeNull())
  it('comes after some seconds, or not any more', () => {
    expect(next({ type: 'timeInterval', seconds: 5 }, now)).toBe(now + 5000)
    expect(next({ type: 'date', timestamp: now - 1 }, now)).toBeNull()
  })
})

describe('events that come back', () => {
  const start = at(2027, 0, 29, 9), hour = 3600000
  it('is once without a rule', () => expect(starts(start, hour, null, at(2027, 0, 1), at(2028, 0, 1))).toEqual([start]))
  it('comes every other week on two days', () => {
    const rule = { frequency: 'weekly', interval: 2, daysOfTheWeek: [{ dayOfTheWeek: 6 }, { dayOfTheWeek: 2 }] }
    expect(starts(start, hour, rule, start, at(2027, 1, 20))).toEqual([start, at(2027, 1, 8, 9), at(2027, 1, 12, 9)])
  })
  it('leaves out months without that day', () => {
    expect(starts(start, hour, { frequency: 'monthly' }, start, at(2027, 3, 1))).toEqual([start, at(2027, 2, 29, 9)])
  })
  it('ends after so many times, counted from the first', () => {
    expect(starts(start, hour, { frequency: 'daily', occurrence: 3 }, at(2027, 0, 30), at(2028, 0, 1))).toEqual([at(2027, 0, 30, 9), at(2027, 0, 31, 9)])
  })
})

it('makes a sound file of a length', () => {
  const view = new DataView(wav(2).buffer)
  expect(view.getUint32(0)).toBe(0x52494646)
  expect(view.getUint32(40, true) / view.getUint32(28, true)).toBe(2)
  expect(view.byteLength).toBe(44 + view.getUint32(40, true))
})

describe('SQLite', () => {
  const files = new Map<string, Uint8Array>()
  useStore({ read: (path: string) => files.get(path), has: (path: string) => files.has(path), write: (path: string, bytes: Uint8Array) => files.set(path, bytes), later: (work: () => void) => work() })
  const all = (database: any, sql: string, values: unknown = []) => {
    const query = database.prepare(sql)
    query.fill(values, Array.isArray(values))
    const rows = query.rest()
    query.finish()
    return rows
  }
  it('keeps what was written once it is open again', () => {
    const first = new Database('/notes.db')
    first.exec('create table notes(id integer primary key, text, picture blob)')
    all(first, 'insert into notes(text, picture) values (?, ?)', ['é😀', new Uint8Array([1, 0, 2])])
    first.close()
    const second = new Database('/notes.db')
    expect(all(second, 'select * from notes where id = $id', { $id: 1 })).toEqual([[1, 'é😀', new Uint8Array([1, 0, 2])]])
    second.close()
  })
  it('says what is wrong, and finds words', () => {
    const database = new Database(':memory:')
    expect(() => database.exec('select * from nope')).toThrow('no such table: nope')
    database.exec("create virtual table pages using fts5(text); insert into pages values ('hello world')")
    expect(all(database, "select text from pages where pages match 'world'")).toEqual([['hello world']])
  })
  it('takes changes back', () => {
    const database = new Database(':memory:')
    database.exec("create table notes(id integer primary key, text); insert into notes values (1, 'old')")
    const session = new Session(database, 'main')
    session.attach(null)
    database.exec("update notes set text = 'new'")
    database.apply(invert(session.changes))
    expect(all(database, 'select text from notes')).toEqual([['old']])
    session.close()
  })
})
