import { kept, native } from './base'

let id = kept.get('installation')
if (!id) kept.set('installation', id = crypto.randomUUID?.() ?? '5d0c9a7e-43f1-4c65-9b8d-c1e27a60f384')
export default native('NotificationsServerRegistrationModule', { getInstallationIdAsync: async () => id, getRegistrationInfoAsync: async () => kept.get('registration', null), setRegistrationInfoAsync: async info => kept.set('registration', info ?? undefined) })
