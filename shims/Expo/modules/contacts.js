// react-native-contacts, with the phone's made-up people.
import { pathOf } from '../native/system/disk'
import { changeGroups, find, form, groups, isStarred, people, pictureOf, put, remove, search, showCard } from '../native/system/people'
import { newId } from '../native/base'
import { provide, silent } from '../react-native/NativeModules'

const failed = message => Object.assign(new Error(message), { code: 'Error' })
const known = id => find(id) ?? (() => { throw failed('The operation couldn’t be completed. (CNErrorDomain error 200.)') })()
// An app only gets the notes that it asked Apple for.
let hasNotes = false
const given = one => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined))
/** As iOS gives someone to the app. Only some ask for the picture, which is a file. */
async function toTheirs(one, withPicture) {
  const { day, month, year } = one.birthday ?? {}, list = (all, make) => (all ?? []).map(part => ({ label: part.label ?? 'other', ...make(part) })), hasThumbnail = !!one.image?.uri || one.picture !== undefined
  return given({
    recordID: one.id, givenName: one.firstName ?? '', familyName: one.lastName ?? '', middleName: one.middleName ?? '', company: one.company ?? '', jobTitle: one.jobTitle ?? '', note: hasNotes ? one.note ?? '' : undefined, birthday: day ? given({ year, month: month + 1, day }) : undefined,
    phoneNumbers: list(one.phoneNumbers, ({ number }) => ({ number })), emailAddresses: list(one.emails, ({ email }) => ({ email })), urlAddresses: list(one.urlAddresses, ({ url }) => ({ url })), imAddresses: (one.instantMessageAddresses ?? []).map(({ service, username }) => ({ service, username })),
    postalAddresses: list(one.addresses, part => ({ street: part.street ?? '', city: part.city ?? '', state: part.region ?? '', region: part.region ?? '', postCode: part.postalCode ?? '', country: part.country ?? '' })),
    isStarred: isStarred(one.id), hasThumbnail, thumbnailPath: withPicture ? hasThumbnail ? pathOf((await pictureOf(one)).uri) : '' : undefined,
  })
}
function toOurs({ recordID, givenName, familyName, middleName, company, jobTitle, note, birthday, phoneNumbers, emailAddresses, urlAddresses, postalAddresses, imAddresses, thumbnailPath }) {
  const before = find(recordID), isNew = thumbnailPath && (!before || !before.picture) && /^(?:\/|file:)/.test(thumbnailPath)
  return given({
    id: recordID, firstName: givenName, lastName: familyName, middleName, company, jobTitle, note: note ?? before?.note, picture: before?.picture, image: isNew ? { uri: thumbnailPath.replace(/^\//, 'file:///') } : before?.image,
    birthday: birthday?.month && birthday.day ? given({ day: birthday.day, month: birthday.month - 1, year: birthday.year, label: 'birthday' }) : before?.birthday,
    phoneNumbers: (phoneNumbers ?? []).map(({ label, number }) => ({ label, number })), emails: (emailAddresses ?? []).map(({ label, email }) => ({ label, email })), urlAddresses: (urlAddresses ?? []).map(({ label, url }) => ({ label, url })), instantMessageAddresses: (imAddresses ?? []).map(({ service, username }) => ({ service, username })),
    addresses: (postalAddresses ?? []).map(part => ({ label: part.label, street: part.street, city: part.city, region: part.state ?? part.region, postalCode: part.postCode, country: part.country })),
  })
}
const many = (all, withPicture = true) => Promise.all(all.map(one => toTheirs(one, withPicture))), digits = number => String(number).replace(/\D/g, '')
const ofGroup = ({ id, name }) => ({ identifier: id, name }), groupOf = id => groups().find(one => one.id === id) ?? (() => { throw failed('The group wasn’t found.') })()
const inGroup = (id, change) => { groupOf(id); changeGroups(all => all.map(one => (one.id === id ? { ...one, ids: change(one.ids) } : one))); return true }
const open = async (one, options) => { const id = await form(one, options); return id ? toTheirs(find(id), true) : null }

const module = {
  getAll: () => many(people()), getAllWithoutPhotos: () => many(people(), false), getCount: () => people().length, getContactById: id => (find(id) ? toTheirs(find(id)) : null),
  getPhotoForId: async id => { const picture = await pictureOf(known(id)); return picture ? pathOf(picture.uri) : '' },
  addContact: one => toTheirs(find(put(toOurs({ ...one, recordID: undefined }))), true), updateContact(one) { known(one.recordID); return toTheirs(find(put(toOurs(one))), true) }, deleteContact({ recordID }) { known(recordID); remove(recordID); return recordID },
  openContactForm: one => open(toOurs({ ...one, recordID: undefined }), { isNew: true }), openExistingContact: ({ recordID }) => open(known(recordID)),
  async viewExistingContact({ recordID }) { await showCard(known(recordID)); return toTheirs(known(recordID), true) },
  async editExistingContact({ recordID, phoneNumbers = [] }) {
    const one = known(recordID)
    put({ ...one, phoneNumbers: [...one.phoneNumbers ?? [], ...phoneNumbers.map(({ number }) => ({ label: 'other', number }))] })
    await showCard(find(recordID))
    return toTheirs(find(recordID), true)
  },
  getContactsMatchingString: text => many(search(text)),
  getContactsByPhoneNumber: number => many(people().filter(one => one.phoneNumbers?.some(part => { const [a, b] = [digits(part.number), digits(number)]; return b.length > 2 && (a.endsWith(b) || b.endsWith(a)) }))),
  getContactsByEmailAddress: address => many(people().filter(one => one.emails?.some(part => part.email.toLowerCase() === address.toLowerCase()))),
  checkPermission: () => 'authorized', requestPermission: () => 'authorized', writePhotoToPath: () => false,
  getGroups: () => groups().map(ofGroup), getGroup: id => { const one = groups().find(other => other.id === id); return one ? ofGroup(one) : null },
  addGroup({ name }) { const one = { id: newId(), name, ids: [] }; changeGroups(all => [...all, one]); return ofGroup(one) }, updateGroup(id, { name }) { groupOf(id); changeGroups(all => all.map(one => (one.id === id ? { ...one, name } : one))); return ofGroup(groupOf(id)) },
  deleteGroup(id) { groupOf(id); changeGroups(all => all.filter(one => one.id !== id)); return true }, contactsInGroup: id => many(groupOf(id).ids.map(find).filter(Boolean)),
  addContactsToGroup: (id, ids) => inGroup(id, now => [...new Set([...now, ...ids])]), removeContactsFromGroup: (id, ids) => inGroup(id, now => now.filter(one => !ids.includes(one))),
}
// Versions up to 5 told a function, and later ones a promise.
const Contacts = silent({
  PERMISSION_AUTHORIZED: 'authorized', PERMISSION_DENIED: 'denied', PERMISSION_LIMITED: 'limited', PERMISSION_UNDEFINED: 'undefined', iosEnableNotesUsage(on) { hasNotes = on },
  ...Object.fromEntries(Object.entries(module).map(([name, run]) => [name, async (...told) => {
    const done = typeof told.at(-1) === 'function' ? told.pop() : null
    if (!done) return run(...told)
    try { done(null, await run(...told)) } catch (error) { done(error.message) }
  }])),
})
provide({ Contacts, RCTContacts: Contacts })
