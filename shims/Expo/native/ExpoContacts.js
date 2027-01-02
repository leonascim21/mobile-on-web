import { allow, CodedError, native, newId } from './base'
import { add, caches, newName, toBytes } from './system/disk'
import { changeGroups, changes, containers, find, form, groups, nameOf, people, pick, pictureOf, put, remove, search, showCard, sortBy, toCard } from './system/people'
import { shareFile } from './system/share'

const permissions = allow({ accessPrivileges: 'all' })
/** Without a list of fields iOS gives all but the picture's bytes. */
async function shown({ picture, ...one }, fields) {
  const image = await pictureOf({ ...one, picture }), digits = (one.phoneNumbers ?? []).map(part => ({ ...part, digits: part.number?.replace(/\D/g, ''), countryCode: 'us' }))
  const all = { ...one, name: nameOf(one), imageAvailable: !!image, ...image && { image, rawImage: image }, ...digits.length && { phoneNumbers: digits } }
  return fields?.length ? Object.fromEntries(Object.entries(all).filter(([key]) => ['id', 'name', 'contactType', 'imageAvailable', ...fields].includes(key))) : all
}
function wanted({ id, name, sort, groupId } = {}) {
  const ids = id ? [id].flat() : undefined, group = groupId && groups().find(one => one.id === groupId)
  const all = (name ? search(name) : [...people()]).filter(one => (!ids || ids.includes(one.id)) && (!groupId || group?.ids.includes(one.id)))
  return sort === 'firstName' || sort === 'lastName' ? all.sort(sortBy(sort)) : all
}
const some = id => find(id) ?? (() => { throw new CodedError('ERR_CONTACT_NOT_FOUND', `Contact with id ${id} doesn’t exist`) })()
const without = ({ name, imageAvailable, rawImage, ...one }) => ({ ...one, ...!one.firstName && !one.lastName && name && { firstName: name } })
const files = list => add(caches, toBytes(list.map(toCard).join('')), newName('vcf'))

const module = native('ExpoContacts', {
  getPermissionsAsync: permissions, requestPermissionsAsync: permissions, hasContactsAsync: async () => people().length > 0,
  async getContactsAsync(query = {}) {
    const all = wanted(query), from = query.pageOffset ?? 0, to = query.pageSize ? from + query.pageSize : all.length
    return { data: await Promise.all(all.slice(from, to).map(one => shown(one, query.fields))), hasNextPage: to < all.length, hasPreviousPage: from > 0, total: all.length }
  },
  addContactAsync: async one => put({ ...without(one), id: undefined }), updateContactAsync: async one => put({ ...some(one.id), ...without(one) }), removeContactAsync: async id => remove(some(id).id),
  writeContactToFileAsync: async query => files(wanted(query)), shareContactAsync: async id => shareFile(files([some(id)])),
  async presentFormAsync(id, one, options = {}) { if (id && options.allowsEditing === false) return showCard(some(id)); await form(id ? some(id) : without(one ?? {}), { isNew: !id, options }) },
  async presentContactPickerAsync() { const id = await pick(); return id ? shown(find(id)) : null },
  async presentAccessPickerAsync() { return pick(true) },
  getContainersAsync: async ({ containerId } = {}) => containers.filter(one => !containerId || [containerId].flat().includes(one.id)), getDefaultContainerIdentifierAsync: async () => containers[0].id,
  getGroupsAsync: async ({ groupId, groupName } = {}) => groups().filter(one => (!groupId || one.id === groupId) && (!groupName || one.name === groupName)).map(({ id, name }) => ({ id, name })),
  async createGroupAsync(name) { const id = `${newId()}:ABGroup`; changeGroups(all => [...all, { id, name, ids: [] }]); return id },
  updateGroupNameAsync: async (name, id) => changeGroups(all => all.map(one => (one.id === id ? { ...one, name } : one))), removeGroupAsync: async id => changeGroups(all => all.filter(one => one.id !== id)),
  addExistingGroupToContainerAsync: async () => {},
  addExistingContactToGroupAsync: async (who, id) => changeGroups(all => all.map(one => (one.id === id ? { ...one, ids: [...new Set([...one.ids, who])] } : one))), removeContactFromGroupAsync: async (who, id) => changeGroups(all => all.map(one => (one.id === id ? { ...one, ids: one.ids.filter(other => other !== who) } : one))),
})
changes.addListener('change', () => module.emit('onContactsChange'))
export default module
