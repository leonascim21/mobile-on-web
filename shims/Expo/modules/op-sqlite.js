// The native half of OP-SQLite, on the same SQLite as Expo's databases.
import { bundle, disk, documents, home, load, pathOf, toText } from '../native/system/disk'
import { exists, folderOf, isInMemory, objects, open, plain, remove, run, together } from '../native/sqlite/phone'
import { provide } from '../react-native/NativeModules'

const library = pathOf(`${home}Library`), docs = pathOf(documents)
disk.makeFolder(library, { all: true })

/** Version 19 says more about raw results, and the ones before only give the rows. */
export const settings = { isRawRich: true }

const kinds = { 9: 'DELETE', 18: 'INSERT', 23: 'UPDATE' }
const placeOf = (name, location) => (location === ':memory:' ? location : pathOf(`${!location ? library : location.startsWith('/') || location.startsWith('file:') ? pathOf(location) : `${library}/${location}`}/${name}`))
function told(error) {
  if (error.number === undefined) return error
  return Object.assign(new Error(`[op-sqlite] sqlite query error: ${error.reason} (code ${error.number}, extended code ${error.extended})`), { code: error.number, extendedCode: error.extended })
}
const head = ({ changes, lastId }) => ({ rowsAffected: changes, ...changes > 0 && lastId ? { insertId: lastId } : {} })
function rich(result) {
  const answer = { ...head(result), rows: objects(result) }
  // Versions before 15 put the rows together themselves, out of these.
  for (const [key, value] of [['rawRows', result.rows.map(row => row.map(plain))], ['columnNames', result.columns]]) Object.defineProperty(answer, key, { value, configurable: true, enumerable: false })
  return answer
}
const raw = result => (settings.isRawRich ? { rowsAffected: result.changes, insertId: result.lastId, rawRows: result.rows.map(row => row.map(plain)), columnNames: result.columns } : result.rows.map(row => row.map(plain)))
const withMeta = result => ({ ...head(result), rows: objects(result), metadata: result.columns.map((name, index) => ({ name, type: result.types[index] || 'UNKNOWN', index })) })
/** One command of a batch can come with many lists of values. Since version 15 the package begins the transaction itself. */
const batch = (db, commands) => (db.isBusy ? work => work() : work => together(db, work))(() => commands.reduce((sum, [sql, values = []]) => (Array.isArray(values[0]) ? values : [values]).reduce((sum, values) => sum + run(db, sql, values).changes, sum), 0))

function connect({ name, location, readOnly, failOnCreate }) {
  const path = placeOf(name, location)
  if ((failOnCreate || readOnly) && !isInMemory(path) && !exists(path)) throw Object.assign(new Error('[op-sqlite] could not open database: unable to open database file (code 14, extended code 14)'), { code: 14, extendedCode: 14 })
  let db = open(path), hooks = {}
  const queries = new Set(), waiting = new Set()
  if (readOnly) db.exec('PRAGMA query_only = 1')
  const later = (hook, ...values) => { if (hook) setTimeout(() => hook(...values)) }
  const fire = ({ query, values, callback }) => { const result = withMeta(run(db, query, values)); setTimeout(() => callback(result)) }
  // Nothing may ask the database in the middle of a change, so who looks at a query hears of it when all is done.
  db.watch((kind, _, table, rowId) => {
    later(hooks.update, { table, operation: kinds[kind], rowId })
    for (const one of queries) if (one.fireOn.some(({ table: name, ids }) => name === table && (!ids?.length || ids.includes(rowId)))) waiting.add(one)
  })
  db.onCommit(() => later(hooks.commit))
  db.onRollback(() => later(hooks.rollback))
  const now = (name, work) => (...values) => {
    if (!db) throw new Error(`[op-sqlite][${name}] database is closed`)
    try { return work(...values) } catch (error) { throw told(error) }
  }
  const soon = (name, work) => { const ask = now(name, work); return async (...values) => ask(...values) }
  const close = () => { if (!db) return; const one = db; db = undefined; one.close() }
  return {
    close,
    delete() { close(); if (!isInMemory(path)) { if (!disk.isFile(path)) throw new Error(`[op-sqlite] db file not found: ${path}`); remove(path) } },
    attach: now('attach', (first, ...rest) => {
      // Once these came one by one, with the name of this database first.
      const { secondaryDbFileName, alias, location } = typeof first === 'object' ? first : { secondaryDbFileName: rest[0], alias: rest[1], location: rest[2] }
      const other = placeOf(secondaryDbFileName, location)
      disk.makeFolder(folderOf(other), { all: true })
      run(db, 'ATTACH DATABASE ? AS ?', [other, alias])
    }),
    detach: now('detach', (...told) => { run(db, 'DETACH DATABASE ?', [told.at(-1)]) }),
    interrupt() {}, inTransaction: now('inTransaction', () => db.isBusy), sync() {}, setReservedBytes() {}, getReservedBytes: () => 0,
    executeSync: now('executeSync', (sql, values) => rich(run(db, sql, values))), execute: soon('execute', (sql, values) => rich(run(db, sql, values))),
    executeRawSync: now('executeRawSync', (sql, values) => raw(run(db, sql, values))), executeRaw: soon('executeRaw', (sql, values) => raw(run(db, sql, values))),
    executeWithHostObjects: soon('executeWithHostObjects', (sql, values) => withMeta(run(db, sql, values))),
    executeBatch: soon('executeBatch', commands => ({ rowsAffected: batch(db, commands) })),
    async loadFile(place) {
      const lines = toText((await load(pathOf(place))).bytes).split('\n').filter(line => line.trim())
      return soon('loadFile', () => ({ rowsAffected: batch(db, lines.map(line => [line])), commands: lines.length }))()
    },
    updateHook(hook) { hooks.update = hook }, commitHook(hook) { hooks.commit = hook }, rollbackHook(hook) { hooks.rollback = hook },
    loadExtension(name) { throw new Error(`[op-sqlite] The extension ${name} can’t be loaded in a browser`) },
    reactiveExecute: now('reactiveExecute', ({ query, arguments: values, fireOn, callback }) => {
      const one = { query, values, fireOn, callback }
      queries.add(one)
      return () => { queries.delete(one); waiting.delete(one) }
    }),
    flushPendingReactiveQueries: soon('flushPendingReactiveQueries', () => { const all = [...waiting]; waiting.clear(); all.forEach(fire) }),
    prepareStatement: now('prepareStatement', sql => {
      db.prepare(sql)?.finish()
      let values = []
      const bind = next => { values = next }
      return { bind: async next => bind(next), bindSync: bind, execute: soon('execute', () => withMeta(run(db, sql, values))), executeSync: now('executeSync', () => withMeta(run(db, sql, values))) }
    }),
    getDbPath: location => (location ? placeOf(name, location) : path),
  }
}

const needsServer = () => { throw new Error('[op-sqlite] This build has no libsql or Turso in it') }
const constants = { IOS_DOCUMENT_PATH: docs, IOS_LIBRARY_PATH: library }
provide({
  OPSQLite: {
    ...constants, getConstants: () => constants,
    install() {
      globalThis.__OPSQLiteProxy = { open: connect, openV2: ({ path, ...rest }) => connect({ ...rest, name: path.split('/').pop(), location: folderOf(path) }), openRemote: needsServer, openSync: needsServer, isSQLCipher: () => false, isLibsql: () => false, isTurso: () => false, isIOSEmbedded: () => false }
      return true
    },
    async moveAssetsDatabase({ filename, overwrite }) {
      const from = `${pathOf(bundle)}/${filename}`, to = placeOf(filename)
      if (disk.isFile(to) && !overwrite) return true
      if (!disk.isFile(from)) return false
      disk.write(to, disk.read(from))
      return true
    },
    getDylibPath: () => '',
  },
})
