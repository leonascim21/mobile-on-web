import { kept, native } from './base'

export default native('ExpoBadgeModule', { getBadgeCountAsync: async () => kept.get('badge', 0), setBadgeCountAsync: async count => { kept.set('badge', count); return true } })
