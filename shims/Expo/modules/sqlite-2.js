// The native half of react-native-sqlite-2, on the same SQLite as Expo's databases.
import { home, pathOf, toText } from '../native/system/disk'
import { first, open } from '../native/sqlite/phone'
import { provide } from '../react-native/NativeModules'

const opened = new Map()
function find(name) {
  if (!opened.has(name)) { const db = open(name === ':memory:' ? name : pathOf(`${home}Library/NoCloud/${name}`)); db.exec('PRAGMA foreign_keys = ON'); opened.set(name, db) }
  return opened.get(name)
}
// A 0 in a text would end it on the way to native code, so both sides write it with other signs.
const packed = value => (value instanceof Uint8Array ? packed(toText(value)) : typeof value === 'string' ? value.replaceAll('\x02', '\x02\x02').replaceAll('\x01', '\x01\x02').replaceAll('\0', '\x01\x01') : value)
const unpacked = value => (typeof value === 'string' ? value.replaceAll('\x01\x01', '\0').replaceAll('\x01\x02', '\x01').replaceAll('\x02\x02', '\x02') : typeof value === 'boolean' ? (value ? '1' : '0') : value)

function execute(db, sql, values, isReadOnly) {
  try {
    const statement = isReadOnly && db.prepare(sql), isWriter = statement && !statement.isReader
    if (statement) statement.finish()
    if (isWriter) return [`could not prepare ${sql}`]
    const { columns, rows, added, lastId, isReader } = first(db, sql, values.map(unpacked))
    return [null, !isReader && added > 0 ? lastId : 0, isReader ? 0 : added, rows.length ? columns : [], rows.map(row => row.map(packed))]
  } catch (error) { return [error.message] }
}
provide({ RNSqlite2: { async exec(name, queries, isReadOnly) { const db = find(name); return queries.map(([sql, values = []]) => execute(db, sql, values, isReadOnly)) } } })
