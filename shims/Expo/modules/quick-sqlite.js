// The native half of Quick SQLite, on the same SQLite as Expo's databases.
import { disk, documents, pathOf, toText } from '../native/system/disk'
import { first, objects, open, remove, together } from '../native/sqlite/phone'
import { provide } from '../react-native/NativeModules'

const opened = new Map(), placeOf = (name, location) => `${pathOf(documents)}${location ? `/${location}` : ''}/${name}`
const failed = reason => new Error(`[react-native-quick-sqlite] SQL execution error: ${reason}`)
const find = name => opened.get(name) ?? (() => { throw new Error(`[react-native-quick-sqlite]: Database ${name} is not open`) })()
const run = (db, sql, values) => { try { return first(db, sql, values) } catch (error) { throw error.reason ? failed(error.reason) : error } }

function execute(name, sql, values) {
  const result = run(find(name), sql, values), rows = objects(result)
  return {
    rowsAffected: result.changes, ...result.changes > 0 && result.lastId ? { insertId: result.lastId } : {}, rows: { _array: rows, length: rows.length },
    metadata: result.columns.map((columnName, columnIndex) => ({ columnName, columnDeclaredType: result.types[columnIndex] || 'UNKNOWN', columnIndex })),
  }
}
function executeBatch(name, commands) {
  if (!commands?.length) throw new Error('No SQL commands provided')
  const db = find(name)
  // One command can come with many lists of values.
  return { rowsAffected: together(db, () => commands.reduce((sum, [sql, values]) => (Array.isArray(values?.[0]) ? values : [values]).reduce((sum, values) => sum + run(db, sql, values).changes, sum), 0)) }
}
function loadFile(name, place) {
  const path = pathOf(place)
  if (!disk.isFile(path)) throw new Error('[react-native-quick-sqlite][loadFile] Could not open file')
  const lines = toText(disk.read(path)).split('\n').filter(line => line)
  return { ...executeBatch(name, lines.map(line => [line])), commands: lines.length }
}
function close(name) {
  const db = opened.get(name)
  if (!db) throw new Error(`${name} is not open`)
  opened.delete(name)
  db.close()
}

provide({
  QuickSQLite: {
    install() {
      globalThis.__QuickSQLiteProxy = {
        open(name, location) { if (!opened.has(name)) opened.set(name, open(placeOf(name, location))) }, close,
        delete(name, location) { if (opened.has(name)) close(name); remove(placeOf(name, location)) },
        attach(name, other, alias, location) { disk.makeFolder(pathOf(`${placeOf(other, location)}/..`), { all: true }); run(find(name), `ATTACH DATABASE '${placeOf(other, location)}' AS ${alias}`) },
        detach(name, alias) { run(find(name), `DETACH DATABASE ${alias}`) },
        execute, executeAsync: async (...told) => execute(...told), executeBatch, executeBatchAsync: async (...told) => executeBatch(...told), loadFile, loadFileAsync: async (...told) => loadFile(...told),
      }
      return true
    },
  },
})
