import { Shared, CodedError, native } from './base'
import { Database, invert, isOpen, keepAll, Session, useStore } from './sqlite/database'
import { disk, documents, load, pathOf } from './system/disk'

useStore({ read: path => (disk.isFile(path) ? disk.read(path) : undefined), has: path => disk.isFile(path), write: (path, bytes) => { if (disk.isFolder(folderOf(path))) disk.write(path, bytes) }, later: work => setTimeout(work, 100) })
addEventListener('pagehide', keepAll, true)

const folder = `${pathOf(documents)}/SQLite`, folderOf = path => path.slice(0, path.lastIndexOf('/'))
// Older versions only give a name.
const place = name => (name === ':memory:' ? name : pathOf(/^(?:\/|file:)/.test(name) ? name : `${folder}/${name}`))
const ready = path => { if (path !== ':memory:') disk.makeFolder(folderOf(path), { all: true }) }
const kinds = { 9: 'delete', 18: 'insert', 23: 'update' }

/** Those an app opens more than once without asking for a new connection are one and the same. */
const shared = new Map()
function connect(path, options, bytes) {
  const key = options.useNewConnection || bytes ? undefined : JSON.stringify([path, !!options.enableChangeListener])
  const known = shared.get(key)
  if (known) { known.users++; return known }
  ready(path)
  const db = new Database(bytes ? ':memory:' : path), one = { db, users: 1, key }
  if (bytes) db.load(new Uint8Array(bytes))
  if (options.enableChangeListener) db.watch((kind, databaseName, tableName, rowId) => setTimeout(() => module.emit('onDatabaseChange', { databaseName, databaseFilePath: path === ':memory:' ? '' : path, tableName, rowId, typeId: kinds[kind] ?? 'unknown' })))
  if (key) shared.set(key, one)
  return one
}
function leave(one) {
  if (--one.users) return
  shared.delete(one.key)
  one.db.close()
}

/** Gives everything that is called …Sync a twin that is called …Async. Both are equally quick here. */
function twins(members) {
  for (const name of Object.getOwnPropertyNames(members)) if (name.endsWith('Sync')) members[`${name.slice(0, -4)}Async`] = async function (...values) { return members[name].apply(this, values) }
  return members
}
class NativeDatabase extends Shared {
  constructor(name, options = {}, bytes) { super(); this.make = () => connect(place(name), options, bytes) }
  get db() { if (!this.one) throw new CodedError('ERR_INVALID_CLOSED_RESOURCE', 'Access to closed resource'); return this.one.db }
  initSync() { this.one ??= this.make() }
  isInTransactionSync() { return this.db.isBusy }
  closeSync() { const { one } = this; if (!this.db) return; this.one = undefined; leave(one) }
  interruptSync() {}
  execSync(source) { this.db.exec(source) }
  serializeSync(name = 'main') { return this.db.serialize(name) }
  prepareSync(statement, source) { statement.one = this.db.prepare(source); return statement }
  createSessionSync(session, name) { session.one = new Session(this.db, name); return session }
  loadExtensionSync(path) { throw new CodedError('ERR_INTERNAL_SQLITE_ERROR', `Error code 1: The extension ${path} can’t be loaded in a browser`) }
}
class NativeStatement extends Shared {
  get it() { if (!this.one) throw new CodedError('ERR_INVALID_CLOSED_RESOURCE', 'Access to closed resource'); return this.one }
  runSync({ db }, values, bytes, isList) {
    const { it } = this
    it.clear()
    it.fill(values, isList)
    it.fill(bytes, isList)
    const firstRowValues = it.step() ?? []
    return { lastInsertRowId: db.lastId, changes: db.changes, firstRowValues }
  }
  stepSync() { return this.it.step() }
  getAllSync() { return this.it.rest() }
  resetSync() { this.it.reset() }
  getColumnNamesSync() { return this.it.columns }
  finalizeSync() { this.it.finish(); this.one = undefined }
}
class NativeSession extends Shared {
  attachSync(_, table) { this.one.attach(table) }
  enableSync(_, isOn) { this.one.enable(isOn) }
  closeSync() { this.one.close() }
  createChangesetSync() { return this.one.changes }
  createInvertedChangesetSync() { return invert(this.one.changes) }
  applyChangesetSync({ db }, changes) { db.apply(new Uint8Array(changes)) }
  invertChangesetSync(_, changes) { return invert(new Uint8Array(changes)) }
}
for (const one of [NativeDatabase, NativeStatement, NativeSession]) twins(one.prototype)

/** What the first Expo versions ran a list of queries with. */
const old = new Map()
const oldOne = name => { if (!old.has(name)) old.set(name, connect(place(name), {})); return old.get(name).db }
function ask(db, [sql, values], isReadOnly) {
  let statement
  try {
    statement = db.prepare(sql)
    if (!statement) return [null, 0, 0, [], []]
    if (isReadOnly && !statement.isReader) return ['could not prepare statement (23 not authorized)', 0, 0, [], []]
    statement.fill(values, true)
    const rows = statement.rest()
    return [null, statement.isReader ? 0 : db.lastId, statement.isReader ? 0 : db.changes, statement.columns, rows]
  } catch (error) { return [error.message, 0, 0, [], []] } finally { statement?.finish() }
}

const module = native('ExpoSQLite', twins({
  NativeDatabase, NativeStatement, NativeSession, defaultDatabaseDirectory: folder, bundledExtensions: {},
  ensureDatabasePathExistsSync: name => ready(place(name)),
  deleteDatabaseSync(name) {
    const path = place(name)
    if (path === ':memory:') return
    if (isOpen(path)) throw new CodedError('ERR_DELETE_DATABASE', `Unable to delete database '${name}' that is currently open. Close it prior to deletion.`)
    if (!disk.isFile(path)) throw new CodedError('ERR_DATABASE_NOT_FOUND', `Database '${name}' not found`)
    disk.remove(path)
  },
  async importAssetDatabaseAsync(name, source, isForced) {
    const path = place(name)
    ready(path)
    if (isForced || !disk.isFile(path)) disk.write(path, (await load(source)).bytes)
  },
  backupDatabaseSync(to, toName, from, fromName) { to.db.copyFrom(from.db, toName, fromName) },
  exec: async (name, queries, isReadOnly) => queries.map(query => ask(oldOne(name), query, isReadOnly)),
  closeSync(name) { const one = old.get(name); old.delete(name); if (one) leave(one) },
  async close(name) { this.closeSync(name) },
  async deleteAsync(name) { this.deleteDatabaseSync(name) },
}))
export default module
