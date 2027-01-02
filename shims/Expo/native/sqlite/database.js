// SQLite, without anything of Expo’s in it. Databases are files in memory, and `store` is where they come from and are kept.
import engine, { callable, encode, free, lent, lentText, number, put, putDouble, putLong, read, reserve, text } from './engine'

const ROW = 100, DONE = 101, BUSY = 5

let store
/** Every file that is open, by its path. A lock is as strong as SQLite’s numbers say: 1 to read, 2 and more to write. */
const files = new Map(), opened = new Map()
function grow(file, size) {
  if (size > file.bytes.length) {
    const bytes = new Uint8Array(Math.max(size, file.bytes.length * 2, 65536))
    bytes.set(file.bytes.subarray(0, file.size))
    file.bytes = bytes
  }
  file.size = Math.max(file.size, size)
}
const keep = file => { if (file.isKept && file.isChanged && files.get(file.path) === file) { file.isChanged = false; store.write(file.path, file.bytes.slice(0, file.size)) } }
const isWritten = file => [...file.handles].some(one => one.lock > 1)
const others = (handle, level) => [...handle.file.handles].some(one => one !== handle && one.lock >= level)
const disk = {
  xOpen: ['iiiii', (_, name, pointer, flags, out) => {
    put(pointer, 0)
    const path = name ? text(name) : `temporary ${pointer}`
    let file = files.get(path)
    if (!file) {
      const isKept = !!(flags & 0x100), saved = isKept && store.read(path)
      if (!saved && !(flags & 4)) return 14
      file = { path, isKept, bytes: saved ? saved.slice() : new Uint8Array(), size: saved ? saved.length : 0, handles: new Set(), isChanged: isKept && !saved }
      // One written with a log next to it asks for memory that is shared between programs. There is no other program.
      if (saved && file.bytes[18] === 2) file.bytes[18] = file.bytes[19] = 1
      files.set(path, file)
    }
    const handle = { file, lock: 0, isTemporary: !!(flags & 8) }
    file.handles.add(handle)
    opened.set(pointer, handle)
    put(pointer, methods)
    if (out) put(out, flags)
    return 0
  }],
  xDelete: ['iii', (_, name) => { files.delete(text(name)); return 0 }],
  xAccess: ['iiii', (_, name, flags, out) => { const path = text(name); put(out, files.has(path) || store.has(path) ? 1 : 0); return 0 }],
  xFullPathname: ['iiii', (_, name, length, out) => { const path = encode(`${text(name)}\0`); if (path.length > length) return 14; read(out, path.length).set(path); return 0 }],
  xDlOpen: null, xDlError: null, xDlSym: null, xDlClose: null,
  xRandomness: ['iii', (_, length, out) => { read(out, length).set(crypto.getRandomValues(new Uint8Array(length))); return length }],
  xSleep: ['ii', (_, time) => time],
  xCurrentTime: ['ii', (_, out) => { putDouble(out, Date.now() / 864e5 + 2440587.5); return 0 }],
  xGetLastError: ['iii', () => 0],
  xCurrentTimeInt64: ['ii', (_, out) => { putLong(out, Date.now() + 210866760000000); return 0 }],
}
const actions = {
  xClose: ['i', pointer => {
    const handle = opened.get(pointer), { file } = handle
    opened.delete(pointer)
    file.handles.delete(handle)
    keep(file)
    if (!file.handles.size && (file.isKept || handle.isTemporary)) files.delete(file.path)
    return 0
  }],
  xRead: ['iiil', (pointer, data, length, from) => {
    const { file } = opened.get(pointer), part = file.bytes.subarray(Number(from), Math.min(Number(from) + length, file.size)), to = read(data, length)
    to.set(part)
    if (part.length === length) return 0
    to.fill(0, part.length)
    return 522
  }],
  xWrite: ['iiil', (pointer, data, length, from) => {
    const { file } = opened.get(pointer)
    grow(file, Number(from) + length)
    file.bytes.set(read(data, length), Number(from))
    file.isChanged = true
    return 0
  }],
  xTruncate: ['il', (pointer, size) => { const { file } = opened.get(pointer); file.size = Math.min(file.size, Number(size)); file.bytes.fill(0, file.size); file.isChanged = true; return 0 }],
  xSync: ['ii', () => 0],
  xFileSize: ['ii', (pointer, out) => { putLong(out, opened.get(pointer).file.size); return 0 }],
  xLock: ['ii', (pointer, level) => {
    const handle = opened.get(pointer)
    if (handle.lock >= level) return 0
    if (others(handle, level === 1 ? 4 : level === 2 ? 2 : 1)) return BUSY
    handle.lock = level
    return 0
  }],
  xUnlock: ['ii', (pointer, level) => {
    const handle = opened.get(pointer)
    handle.lock = Math.min(handle.lock, level)
    if (handle.file.isChanged && level < 2) store.later(() => { if (!isWritten(handle.file)) keep(handle.file) })
    return 0
  }],
  xCheckReservedLock: ['ii', (pointer, out) => { put(out, isWritten(opened.get(pointer).file) ? 1 : 0); return 0 }],
  xFileControl: ['iii', () => 12], xSectorSize: ['i', () => 512], xDeviceCharacteristics: ['i', () => 0],
}
/** Writes down what SQLite reads as one of its own lists of functions. */
function list(head, functions) {
  const pointer = reserve((head.length + Object.keys(functions).length) * 4)
  ;[...head, ...Object.values(functions).map(one => (one ? callable(...one) : 0))].forEach((value, index) => put(pointer + index * 4, value))
  return pointer
}
const name = reserve(6)
read(name, 6).set(encode('phone\0'))
const methods = list([1], actions)
engine.sqlite3_vfs_register(list([2, 4, 1024, 0, name, 0], disk), 1)

class SQLiteError extends Error {
  constructor(db, code) {
    const number = db ? engine.sqlite3_errcode(db) : code, reason = text(db ? engine.sqlite3_errmsg(db) : engine.sqlite3_errstr(code))
    super(`Error code ${number}: ${reason}`)
    this.code = 'ERR_INTERNAL_SQLITE_ERROR'
    // What other packages than Expo’s say it with.
    Object.defineProperties(this, { number: { value: number & 255 }, extended: { value: db ? engine.sqlite3_extended_errcode(db) : code }, reason: { value: reason } })
  }
}

/** A statement that is ready to run. */
class Statement {
  constructor(db, pointer) { this.db = db; this.pointer = pointer; db.statements.add(this) }
  check(result) { if (result && result !== ROW && result !== DONE) throw new SQLiteError(this.db.pointer, result); return result }
  bind(index, value) {
    const { pointer } = this
    if (value == null) this.check(engine.sqlite3_bind_null(pointer, index))
    else if (typeof value === 'boolean') this.check(engine.sqlite3_bind_int(pointer, index, value ? 1 : 0))
    else if (Number.isSafeInteger(value) || typeof value === 'bigint') this.check(engine.sqlite3_bind_int64(pointer, index, BigInt(value)))
    else if (typeof value === 'number') this.check(engine.sqlite3_bind_double(pointer, index, value))
    // -1 has SQLite make a copy of its own.
    else if (typeof value === 'string') { const bytes = encode(value); lent(bytes, one => this.check(engine.sqlite3_bind_text(pointer, index, one, bytes.length, -1))) }
    else {
      const bytes = value instanceof Uint8Array ? value : ArrayBuffer.isView(value) ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : value instanceof ArrayBuffer ? new Uint8Array(value) : undefined
      if (!bytes) throw new TypeError(`A ${typeof value} can’t be put in a database`)
      lent(bytes, one => this.check(engine.sqlite3_bind_blob(pointer, index, one, bytes.length, -1)))
    }
  }
  /** Fills in what the statement leaves open, by place or by name. */
  fill(values, isList) {
    engine.sqlite3_reset(this.pointer)
    for (const [key, value] of Object.entries(values ?? {})) {
      const index = isList ? Number(key) + 1 : lentText(key, name => engine.sqlite3_bind_parameter_index(this.pointer, name))
      if (index > 0) this.bind(index, value)
    }
  }
  clear() { engine.sqlite3_reset(this.pointer); engine.sqlite3_clear_bindings(this.pointer) }
  value(index) {
    const { pointer } = this
    switch (engine.sqlite3_column_type(pointer, index)) {
      case 1: return Number(engine.sqlite3_column_int64(pointer, index))
      case 2: return engine.sqlite3_column_double(pointer, index)
      case 3: return text(engine.sqlite3_column_text(pointer, index), engine.sqlite3_column_bytes(pointer, index))
      case 4: return read(engine.sqlite3_column_blob(pointer, index), engine.sqlite3_column_bytes(pointer, index)).slice()
      default: return null
    }
  }
  /** The next row, or nothing after the last one. */
  step() { return this.check(engine.sqlite3_step(this.pointer)) === ROW ? Array.from({ length: engine.sqlite3_data_count(this.pointer) }, (_, index) => this.value(index)) : null }
  rest() { const rows = []; for (let row; (row = this.step());) rows.push(row); return rows }
  reset() { this.check(engine.sqlite3_reset(this.pointer)) }
  get columns() { return Array.from({ length: engine.sqlite3_column_count(this.pointer) }, (_, index) => text(engine.sqlite3_column_name(this.pointer, index))) }
  /** What each column was declared as, which a worked-out one wasn’t. */
  get types() { return Array.from({ length: engine.sqlite3_column_count(this.pointer) }, (_, index) => text(engine.sqlite3_column_decltype(this.pointer, index))) }
  get isReader() { return !!engine.sqlite3_stmt_readonly(this.pointer) }
  finish() { if (!this.db.statements.delete(this)) return; engine.sqlite3_finalize(this.pointer) }
}

/** An open database. */
export class Database {
  statements = new Set()
  constructor(path) {
    this.path = path
    lentText(path, (name, out) => {
      const result = engine.sqlite3_open_v2(name, out, 6, 0)
      this.pointer = number(out)
      if (result) { const error = new SQLiteError(this.pointer, result); engine.sqlite3_close_v2(this.pointer); throw error }
    })
    // Apps turn on a log next to the database, which needs memory shared between programs. This is as quick in memory.
    this.exec('PRAGMA journal_mode = MEMORY')
  }
  check(result) { if (result) throw new SQLiteError(this.pointer, result) }
  /** The first statement in a text, and where the next one starts. */
  prepare(sql) {
    return lentText(sql, (start, out) => {
      this.check(engine.sqlite3_prepare_v2(this.pointer, start, -1, out, out + 4))
      return number(out) ? new Statement(this, number(out)) : undefined
    })
  }
  exec(sql) { this.each(sql, statement => { while (statement.check(engine.sqlite3_step(statement.pointer)) === ROW); }) }
  /** Does something with every statement in a text, one after the other. */
  each(sql, work) {
    lentText(sql, (start, out) => {
      const end = start + encode(sql).length
      for (let from = start; from < end; from = number(out + 4)) {
        this.check(engine.sqlite3_prepare_v2(this.pointer, from, -1, out, out + 4))
        if (!number(out)) continue
        const statement = new Statement(this, number(out))
        try { work(statement) } finally { statement.finish() }
      }
    })
  }
  get isBusy() { return !engine.sqlite3_get_autocommit(this.pointer) }
  get lastId() { return Number(engine.sqlite3_last_insert_rowid(this.pointer)) }
  get changes() { return engine.sqlite3_changes(this.pointer) }
  get allChanges() { return engine.sqlite3_total_changes(this.pointer) }
  /** Tells what kind of change was made to which row. */
  watch(tell) {
    engine.sqlite3_update_hook(this.pointer, callable('iiiil', (_, kind, name, table, row) => tell(kind, text(name), text(table), Number(row)), true), 0)
  }
  /** Tells when changes are final, and when they are taken back. */
  onCommit(tell) { engine.sqlite3_commit_hook(this.pointer, callable('i', () => { tell(); return 0 }), 0) }
  onRollback(tell) { engine.sqlite3_rollback_hook(this.pointer, callable('i', () => tell(), true), 0) }
  /** Gives SQL a function of ours, from texts to a number. */
  define(name, count, work) {
    lentText(name, pointer => this.check(engine.sqlite3_create_function(this.pointer, pointer, count, 1, 0, callable('iii', (context, count, values) => {
      const told = Array.from({ length: count }, (_, index) => { const value = number(values + index * 4); return engine.sqlite3_value_type(value) === 5 ? null : text(engine.sqlite3_value_text(value)) })
      engine.sqlite3_result_int(context, work(...told))
    }, true), 0, 0)))
  }
  serialize(name) {
    return lentText(name, (schema, size) => {
      const pointer = engine.sqlite3_serialize(this.pointer, schema, size, 0)
      if (!pointer) return new Uint8Array()
      const bytes = read(pointer, number(size)).slice()
      free(pointer)
      return bytes
    })
  }
  /** Fills a database in memory with what `serialize` gave. */
  load(bytes) {
    const copy = bytes.slice()
    if (copy[18] === 2) copy[18] = copy[19] = 1
    const pointer = reserve(copy.length)
    read(pointer, copy.length).set(copy)
    lentText('main', name => this.check(engine.sqlite3_deserialize(this.pointer, name, pointer, BigInt(copy.length), BigInt(copy.length), 3)))
  }
  copyFrom(source, to, from) {
    lentText(to, one => lentText(from, other => {
      const backup = engine.sqlite3_backup_init(this.pointer, one, source.pointer, other)
      if (!backup) throw new SQLiteError(this.pointer)
      engine.sqlite3_backup_step(backup, -1)
      this.check(engine.sqlite3_backup_finish(backup))
    }))
  }
  /** Takes everything out of it, also for others that have it open. */
  empty() {
    const config = isOn => this.check(engine.sqlite3__wasm_db_config_ip(this.pointer, 1009, isOn, 0))
    config(1)
    try { this.exec('VACUUM') } finally { config(0) }
  }
  close() {
    for (const statement of [...this.statements]) statement.finish()
    this.check(engine.sqlite3_close_v2(this.pointer))
  }
  apply(changes) { lent(changes, pointer => this.check(engine.sqlite3changeset_apply(this.pointer, changes.length, pointer, 0, replace, 0))) }
}
const replace = callable('iii', () => 1)

/** What changed in a database since it was made, to bring to another one. */
export class Session {
  constructor(db, name) { lentText(name, (schema, out) => { db.check(engine.sqlite3session_create(db.pointer, schema, out)); this.pointer = number(out) }) }
  attach(table) { const attach = name => { const result = engine.sqlite3session_attach(this.pointer, name); if (result) throw new SQLiteError(0, result) }; if (table == null) attach(0); else lentText(table, attach) }
  enable(isOn) { engine.sqlite3session_enable(this.pointer, isOn ? 1 : 0) }
  close() { engine.sqlite3session_delete(this.pointer) }
  get changes() { return given((size, out) => engine.sqlite3session_changeset(this.pointer, size, out)) }
}
function given(ask) {
  return lent(new Uint8Array(), (_, size) => {
    const result = ask(size, size + 4)
    if (result) throw new SQLiteError(0, result)
    const bytes = read(number(size + 4), number(size)).slice()
    free(number(size + 4))
    return bytes
  })
}
export const invert = changes => lent(changes, pointer => given((size, out) => engine.sqlite3changeset_invert(changes.length, pointer, size, out)))

/** Says where databases are kept: `read` and `has` ask for a file, `write` keeps one, and `later` waits a moment. */
export const useStore = next => { store = next }
export const isOpen = path => files.has(path)
/** Writes what is still waiting. */
export const keepAll = () => files.forEach(keep)
