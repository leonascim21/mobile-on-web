// Where SQLite keeps its databases here: on the phone's disk, like any other file.
import { disk } from '../system/disk'
import { Database, isOpen, keepAll, useStore } from './database'

export * from './database'
export const folderOf = path => path.slice(0, path.lastIndexOf('/'))

useStore({ read: path => (disk.isFile(path) ? disk.read(path) : undefined), has: path => disk.isFile(path), write: (path, bytes) => { if (disk.isFolder(folderOf(path))) disk.write(path, bytes) }, later: work => setTimeout(work, 100) })
addEventListener('pagehide', keepAll, true)

export const isInMemory = path => path === ':memory:' || path === 'file::memory:' || path.includes('?mode=memory')
/** Opens a database in a folder that may not be there yet. */
export function open(path) {
  if (isInMemory(path)) return new Database(':memory:')
  disk.makeFolder(folderOf(path), { all: true })
  return new Database(path)
}
/** Whether there is such a database, on the disk or only in memory so far. */
export const exists = path => isOpen(path) || disk.isFile(path)
/** Takes a database away that nobody has open any more. */
export const remove = path => { for (const ending of ['', '-journal', '-wal', '-shm']) if (disk.isFile(path + ending)) disk.remove(path + ending) }

/** Runs a text with one or more statements. All get the same values, and the rows are those of the last one. */
export function run(db, sql, values = []) {
  let result = { columns: [], types: [], rows: [] }
  db.each(sql, statement => {
    statement.fill(values, true)
    const rows = statement.rest()
    result = { columns: statement.columns, types: statement.types, rows }
  })
  return { ...result, changes: db.changes, lastId: db.lastId }
}
/** Runs the first statement in a text, and leaves out the rest as most native code does. */
export function first(db, sql, values = []) {
  const before = db.allChanges, statement = db.prepare(sql)
  let result = { columns: [], types: [], rows: [], isReader: true }
  if (statement) try {
    statement.fill(values, true)
    const rows = statement.rest()
    result = { columns: statement.columns, types: statement.types, rows, isReader: statement.isReader }
  } finally { statement.finish() }
  return { ...result, changes: db.changes, lastId: db.lastId, added: db.allChanges - before }
}
/** Each row as an object. Bytes are given as a buffer, which is what native code makes of them. */
export const objects = ({ columns, rows }) => rows.map(row => Object.fromEntries(row.map((value, index) => [columns[index], plain(value)])))
export const plain = value => (value instanceof Uint8Array ? value.buffer : value)
/** Runs some work as one change, or not at all. */
export function together(db, work) {
  db.exec('BEGIN TRANSACTION')
  try { const result = work(); db.exec('COMMIT'); return result } catch (error) { if (db.isBusy) db.exec('ROLLBACK'); throw error }
}
