import { allow, CodedError, native, newId } from './base'
import { changeGroups, changes, containers, find, form, groups, isStarred, nameOf, people, pick, pictureOf, put, remove, search, sortBy, star } from './system/people'

/** The newer package's words for the same things. */
const words = { givenName: 'firstName', middleName: 'middleName', familyName: 'lastName', maidenName: 'maidenName', nickname: 'nickname', prefix: 'namePrefix', suffix: 'nameSuffix', phoneticGivenName: 'phoneticFirstName', phoneticMiddleName: 'phoneticMiddleName', phoneticFamilyName: 'phoneticLastName', company: 'company', phoneticCompanyName: 'phoneticCompanyName', department: 'department', jobTitle: 'jobTitle', note: 'note' }
const day = one => one && { year: one.year, month: one.month + 1, day: one.day }, toDay = one => one && { year: one.year, month: one.month - 1, day: one.day, label: 'birthday' }
const same = part => part
const lists = {
  emails: ['emails', ({ id, label, email }) => ({ id, label, address: email }), ({ id, label, address }) => ({ id, label, email: address })], phones: ['phoneNumbers', ({ id, label, number }) => ({ id, label, number }), same],
  dates: ['dates', ({ id, label, ...date }) => ({ id, label, date: day(date) }), ({ id, label, date }) => ({ ...toDay(date), id, label })], extraNames: ['extraNames', same, same],
  addresses: ['addresses', ({ id, label, street, city, region, postalCode, country }) => ({ id, label, street, city, state: region, postcode: postalCode, country }), ({ id, label, street, city, state, region, postcode, country }) => ({ id, label, street, city, region: state ?? region, postalCode: postcode, country })],
  relations: ['relationships', same, same], urlAddresses: ['urlAddresses', same, same], socialProfiles: ['socialProfiles', same, same], imAddresses: ['instantMessageAddresses', same, same],
}
const some = id => find(id) ?? (() => { throw new CodedError('ERR_CONTACT_NOT_FOUND', `Contact with id ${id} doesn’t exist`) })()

async function details(one, fields) {
  const image = (await pictureOf(one))?.uri ?? null
  const all = {
    isFavourite: isStarred(one.id), fullName: nameOf(one), ...Object.fromEntries(Object.entries(words).map(([key, old]) => [key, one[old] ?? null])), image, thumbnail: image, birthday: day(one.birthday) ?? null, nonGregorianBirthday: one.nonGregorianBirthday ?? null,
    ...Object.fromEntries(Object.entries(lists).map(([key, [old, out]]) => [key, (one[old] ?? []).map(out)])),
  }
  return { id: one.id, ...fields ? Object.fromEntries(fields.map(key => [key, all[key]])) : all }
}
/** Only what is in the record changes. */
function changed(one, record) {
  const now = { ...one }
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined) continue
    if (words[key]) now[words[key]] = value ?? undefined
    else if (lists[key]) now[lists[key][0]] = (value ?? []).map(lists[key][2])
    else if (key === 'birthday') now.birthday = toDay(value) ?? undefined
    else if (key === 'image') { now.image = value ? { uri: value } : undefined; now.picture = undefined } else if (key === 'nonGregorianBirthday') now.nonGregorianBirthday = value ?? undefined
  }
  return now
}
function wanted({ name, limit, offset = 0, sortOrder } = {}, all = people()) {
  const found = name ? search(name, all) : [...all]
  if (sortOrder && sortOrder !== 'none') found.sort(sortBy(sortOrder === 'givenName' ? 'firstName' : 'lastName'))
  return found.slice(offset, limit ? offset + limit : undefined)
}

class Contact {
  constructor(id) { this.id = id }
  async delete() { remove(some(this.id).id) }
  async patch(record) { put(changed(some(this.id), record)); if (typeof record.isFavourite === 'boolean') star(this.id, record.isFavourite) }
  async update(record) { put(changed({ id: some(this.id).id }, record)); star(this.id, !!record.isFavourite) }
  async getDetails(fields) { return details(some(this.id), fields) }
  async editWithForm(options) { return !!await form(some(this.id), { options }) }
  async getFullName() { return nameOf(some(this.id)) }
  async getIsFavourite() { return isStarred(this.id) }
  async setIsFavourite(on) { star(this.id, on); return true }
  async getThumbnail() { return this.getImage() }
  static async getAll(options) { return wanted(options).map(one => new this(one.id)) }
  static async getAllDetails(fields, options) { return Promise.all(wanted(options).map(one => details(one, fields))) }
  static async create(record) { const made = new this(put(changed({}, record))); if (record.isFavourite) star(made.id, true); return made }
  static async presentCreateForm(record = {}, options) { return !!await form(changed({}, record), { isNew: true, options }) }
  static async getCount() { return people().length }
  static async hasAny() { return people().length > 0 }
  static async presentPicker() { const id = await pick(); return id ? new this(id) : null }
  static async presentAccessPicker() { return (await pick(true)).map(id => new this(id)) }
}
const big = text => text[0].toUpperCase() + text.slice(1)
for (const key of [...Object.keys(words), 'birthday', 'nonGregorianBirthday', 'image']) {
  Contact.prototype[`get${big(key)}`] = async function () { return (await details(some(this.id), [key]))[key] }
  Contact.prototype[`set${big(key)}`] = async function (value) { put(changed(some(this.id), { [key]: value })); return true }
}
for (const [key, [old, out, into]] of Object.entries(lists)) {
  const one = big(key === 'addresses' || key.endsWith('Addresses') ? key.slice(0, -2) : key.slice(0, -1)), list = id => some(id)[old] ?? []
  Object.assign(Contact.prototype, {
    async [`get${big(key)}`]() { return list(this.id).map(out) },
    async [`add${one}`](part) { const id = newId(); put({ ...some(this.id), [old]: [...list(this.id), into({ ...part, id })] }); return id },
    async [`update${one}`](part) { put({ ...some(this.id), [old]: list(this.id).map(other => (other.id === part.id ? into(part) : other)) }) },
    async [`delete${one}`](part) { put({ ...some(this.id), [old]: list(this.id).filter(other => other.id !== (part.id ?? part)) }) },
  })
}

class Group {
  constructor(id) { this.id = id }
  #change(change) { changeGroups(all => all.map(one => (one.id === this.id ? change(one) : one))) }
  async getName() { return groups().find(one => one.id === this.id)?.name ?? null }
  async setName(name) { this.#change(one => ({ ...one, name })) }
  async addContact({ id }) { this.#change(one => ({ ...one, ids: [...new Set([...one.ids, id])] })) }
  async removeContact({ id }) { this.#change(one => ({ ...one, ids: one.ids.filter(other => other !== id) })) }
  async getContacts(options) { const ids = groups().find(one => one.id === this.id)?.ids ?? []; return wanted(options, people().filter(one => ids.includes(one.id))).map(one => new module.Contact(one.id)) }
  async delete() { changeGroups(all => all.filter(one => one.id !== this.id)) }
  static async create(name) { const id = `${newId()}:ABGroup`; changeGroups(all => [...all, { id, name, ids: [] }]); return new this(id) }
  static async getAll() { return groups().map(one => new this(one.id)) }
}
class Container {
  constructor(id) { this.id = id }
  async getName() { return containers[0].name }
  async getType() { return containers[0].type }
  async getGroups() { return Group.getAll() }
  async getContacts() { return Contact.getAll() }
  static async getAll() { return containers.map(one => new this(one.id)) }
  static async getDefault() { return new this(containers[0].id) }
}
const permissions = allow({ accessPrivileges: 'all' })
const module = native('ExpoContactsNext', { Contact, ContactNext: Contact, Group, Container, getPermissionsAsync: permissions, requestPermissionsAsync: permissions })
changes.addListener('change', () => module.emit('contactsDidChange'))
export default module
