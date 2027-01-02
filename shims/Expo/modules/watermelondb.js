// The native half of WatermelonDB’s SQLite adapter, on the same SQLite as Expo's databases. The adapter asks it in two ways:
// through a bridge that answers later, and through an object that answers at once.
import { documents, pathOf } from '../native/system/disk'
import { first, isInMemory, objects, open, together } from '../native/sqlite/phone'
import { provide } from '../react-native/NativeModules'

const placeOf = name => (/^file:|\//.test(name) ? (isInMemory(name) ? name : pathOf(name)) : `${pathOf(documents)}/${name}.db`)
/** What was brought by a sync as text, until the database takes it. */
const brought = new Map()

class Driver {
  /** The ids of records that JavaScript has already, by their tables. They are not sent again. */
  known = new Map()
  constructor(name) { this.path = placeOf(name); this.db = open(this.path) }
  get version() { return first(this.db, 'pragma user_version').rows[0][0] }
  idsOf(table) { if (!this.known.has(table)) this.known.set(table, new Set()); return this.known.get(table) }
  ask(sql, values = []) { return objects(first(this.db, sql, values)) }
  once(table, row) { const ids = this.idsOf(table); if (ids.has(row.id)) return row.id; ids.add(row.id); return row }
  state(version) {
    const now = this.version
    return now === version ? { code: 'ok' } : now > 0 && now < version ? { code: 'migrations_needed', databaseVersion: now } : { code: 'schema_needed' }
  }
  unsafeResetDatabase(schema, version) {
    this.db.empty()
    this.known.clear()
    together(this.db, () => this.db.exec(`${schema};pragma user_version = ${version}`))
    return true
  }
  setUpWithSchema(_, schema, version) { return this.unsafeResetDatabase(schema, version) }
  setUpWithMigrations(_, migrations, from, to) {
    if (this.version !== from) throw new Error(`Incompatbile migration set applied. DB: ${this.version}, migration: ${from}`)
    together(this.db, () => this.db.exec(`${migrations};pragma user_version = ${to}`))
    return true
  }
  find(table, id) { if (this.idsOf(table).has(id)) return id; const [row] = this.ask(`select * from \`${table}\` where id == ? limit 1`, [id]); return row ? this.once(table, row) : null }
  query(table, sql, values) { return this.ask(sql, values).map(row => this.once(table, row)) }
  queryAsArray(table, sql, values) {
    const rows = this.query(table, sql, values)
    if (!rows.length) return []
    const columns = Object.keys(rows.find(row => typeof row === 'object') ?? {})
    return [columns, ...rows.map(row => (typeof row === 'string' ? row : columns.map(name => row[name])))]
  }
  queryIds(sql, values) { return this.ask(sql, values).map(row => row.id) }
  unsafeQueryRaw(sql, values) { return this.ask(sql, values) }
  count(sql, values) { return this.ask(sql, values)[0].count }
  getLocal(key) { return this.ask('select `value` from `local_storage` where `key` = ?', [key])[0]?.value ?? null }
  /** Every operation is [what becomes of the record on the other side, table, text, lists of values]. */
  batch(operations) {
    together(this.db, () => { for (const [, , sql, lists] of operations) for (const values of lists) first(this.db, sql, values) })
    for (const [kind, table, , lists] of operations) for (const [id] of lists) if (kind === 1) this.idsOf(table).add(id); else if (kind === -1) this.idsOf(table).delete(id)
    return true
  }
  batchJSON(text) { return this.batch(JSON.parse(text)) }
  /** A first sync, straight into the database. What else it says is handed back as text. */
  unsafeLoadFromSync(id, { tables }, before, after) {
    const { changes = {}, ...rest } = JSON.parse(brought.get(id))
    brought.delete(id)
    together(this.db, () => {
      this.db.exec(before)
      for (const [table, { created = [], updated = [], deleted = [] }] of Object.entries(changes)) {
        if (deleted.length) throw new Error('expected deleted field to be empty')
        if (!tables[table]) continue
        const columns = tables[table].columnArray, sql = `insert into \`${table}\` (${['id', '_status', '_changed', ...columns.map(one => one.name)].map(name => `\`${name}\``)}) values (?, 'synced', ''${', ?'.repeat(columns.length)})`
        for (const record of [...created, ...updated]) first(this.db, sql, [record.id, ...columns.map(one => valueOf(one, record[one.name]))])
      }
      this.db.exec(after)
    })
    return Object.fromEntries(Object.entries(rest).map(([name, value]) => [name, JSON.stringify(value)]))
  }
}
function valueOf({ type, isOptional }, value) {
  if (type === 'boolean' ? typeof value === 'boolean' || value === 0 || value === 1 : typeof value === type) return type === 'boolean' ? Number(value) : value
  return isOptional ? null : type === 'string' ? '' : 0
}
const names = Object.getOwnPropertyNames(Driver.prototype).filter(name => !['constructor', 'version', 'idsOf', 'ask', 'once', 'state'].includes(name))

const drivers = new Map(), letters = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
const random = count => [...crypto.getRandomValues(new Uint8Array(count))]
const ready = new Map()
provide({
  WMDatabaseBridge: {
    async initialize(tag, name, version) {
      if (drivers.has(tag)) throw new Error(`A driver with tag ${tag} is already set up`)
      const driver = new Driver(name), state = driver.state(version)
      drivers.set(tag, driver)
      // Until the tables are there, whatever else is asked has to wait.
      if (state.code !== 'ok') { let open; const wait = new Promise(done => { open = done }); ready.set(tag, { wait, open }) }
      return state
    },
    ...Object.fromEntries(names.map(name => [name, async (tag, ...told) => {
      const isSetUp = name.startsWith('setUp')
      if (!isSetUp) await ready.get(tag)?.wait
      const driver = drivers.get(tag)
      if (!driver) throw new Error(`No driver with tag ${tag}`)
      try { return driver[name](...told) }
      // Without its tables there is no driver, which whoever waits is told as well.
      catch (error) { if (isSetUp) drivers.delete(tag); throw error }
      finally { if (isSetUp) { ready.get(tag)?.open(); ready.delete(tag) } }
    }])),
    initializeJSI() {
      globalThis.nativeWatermelonCreateAdapter = name => {
        const driver = new Driver(name)
        return { initialize: (_, version) => driver.state(version), ...Object.fromEntries(names.map(one => [one, (...told) => driver[one](...told)])), unsafeClose: () => driver.db.close() }
      }
      return true
    },
    async provideSyncJson(id, text) { brought.set(id, text); return true },
    getRandomBytes: random,
    getRandomIds: () => Array.from({ length: 64 }, () => random(16).map(one => letters[one % 62]).join('')).join(','),
  },
})
