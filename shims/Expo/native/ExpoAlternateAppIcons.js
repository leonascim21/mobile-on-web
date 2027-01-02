import { native } from './base'
import { choose, chosen } from './system/icon'

export default native('ExpoAlternateAppIcons', { supportsAlternateIcons: true, getAppIconName: chosen, async setAlternateAppIcon(name) { await choose(name); return name } })
