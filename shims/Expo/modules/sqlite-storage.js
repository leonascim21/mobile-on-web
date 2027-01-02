// The native half of react-native-sqlite-storage, on the same SQLite as Expo's databases. Rows are made and errors are numbered
// as its code for iOS does.
import { bundle, disk, documents, home, pathOf, toBase64 } from '../native/system/disk'
import { first, folderOf, open, remove } from '../native/sqlite/phone'
import { provide } from '../react-native/NativeModules'

const library = pathOf(`${home}Library`), folders = { docs: pathOf(documents), libs: library, nosync: `${library}/LocalDatabase` }
const opened = new Map(), placeOf = (name, location) => pathOf(`${folders[location] ?? folders.nosync}/${name}`)
const assetOf = (told, name) => (told === '1' ? `${pathOf(bundle)}/www/${name}` : told.startsWith('~') ? `${pathOf(bundle)}/${told.slice(1)}` : pathOf(`${folders.docs}/${told}`))
// The numbers of WebSQL: 5 for a mistake in the text, 4 for a full disk, 6 for a rule that was broken.
const codes = { 1: 5, 13: 4, 19: 6 }
const toValue = value => (typeof value === 'boolean' ? (value ? '1' : '0') : value !== null && typeof value === 'object' ? String(value) : value)

function execute(name, { sql, params }) {
  const one = opened.get(name)
  if (!one) throw 'No such database, you must open it first'
  try {
    const { columns, rows, added, lastId } = first(one.db, sql, params?.map(toValue))
    return { rows: rows.map(row => Object.fromEntries(row.map((value, index) => [columns[index], value instanceof Uint8Array ? toBase64(value) : value]))), rowsAffected: added, ...one.db.allChanges > 0 && lastId ? { insertId: lastId } : {} }
  } catch (error) {
    throw error.number === undefined ? { code: 0, message: error.message } : { code: codes[error.number] ?? 0, message: error.reason }
  }
}
/** Answers through one of two functions, never before the question is over. */
const answered = work => (options, done, fail) => setTimeout(() => {
  let answer
  try { answer = work(options) } catch (error) { fail(typeof error === 'string' ? error : error.message); return }
  done(answer)
})
const batch = answered(({ dbargs, executes }) => executes.map(one => { try { return { qid: one.qid, type: 'success', result: execute(dbargs.dbname, one) } } catch (error) { return { qid: one.qid, type: 'error', error, result: error } } }))
const close = name => { const one = opened.get(name); opened.delete(name); one?.db.close() }

provide({
  SQLite: {
    echoStringValue: (text, done) => setTimeout(() => done(text)),
    open: answered(({ name, dblocation, assetFilename, readOnly }) => {
      if (!name) throw 'You must specify database name'
      if (opened.has(name)) return 'Database opened'
      const asset = assetFilename && assetOf(assetFilename, name), isOnly = !!(readOnly && asset), path = isOnly ? asset : placeOf(name, dblocation)
      if (isOnly && !disk.isFile(path)) throw 'Unable to open DB'
      if (!isOnly && asset && disk.isFile(asset) && !disk.isFile(path)) { disk.makeFolder(folderOf(path), { all: true }); disk.write(path, disk.read(asset)) }
      const db = open(path)
      db.define('regexp', 2, (pattern, text) => (text !== null && new RegExp(pattern).test(text) ? 1 : 0))
      if (isOnly) db.exec('PRAGMA query_only = 1')
      opened.set(name, { db, path })
      return 'Database opened'
    }),
    close: answered(({ path }) => { if (!opened.has(path)) throw 'Specified db was not open'; close(path); return 'DB closed' }),
    attach: answered(({ path, dbName, dbAlias }) => {
      const one = opened.get(path), other = opened.get(dbName)
      if (!one || !other) throw one ? 'Specified db for ALIAS was not open' : 'Specified db was not open'
      try { one.db.exec(`ATTACH DATABASE '${other.path}' AS ${dbAlias}`) } catch { throw 'Unable to attach DB' }
      return 'Database attached successfully.'
    }),
    delete: answered(({ path: name, dblocation }) => {
      const path = placeOf(name, dblocation)
      close(name)
      if (!disk.isFile(path)) throw 'The database does not exist on that path'
      remove(path)
      return 'DB deleted'
    }),
    executeSqlBatch: batch, backgroundExecuteSqlBatch: batch,
  },
})
