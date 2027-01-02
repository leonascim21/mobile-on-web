import { kept, native } from './base'

if (!kept.get('client')) kept.set('client', crypto.randomUUID?.() ?? '0b6d1f5c-7a42-4c1e-9d83-2f5e8a90c714')
export default native('EASClient', { clientID: kept.get('client') })
