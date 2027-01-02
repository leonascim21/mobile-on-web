import { native } from './base'
import { choose, chosen } from './system/icon'

export default native('ExpoAppIcon', { isSupported: true, getIcon: async () => chosen(), async setIcon(name) { await choose(name); return chosen() } })
