import { kept, native } from './base'
import { chosen } from './system/icon'

// This one changes it without a word.
export default native('ExpoDynamicAppIcon', { getAppIcon: () => chosen() ?? 'DEFAULT', setAppIcon(name) { kept.set('icon', name); return name } })
