// Packages that change the app's icon.
import { choose, chosen } from '../native/system/icon'
import { provide, silent } from '../react-native/NativeModules'

const change = async (name = null) => {
  const next = name === 'Default' || !name ? null : name
  if (next === chosen()) throw Object.assign(new Error('IOS:ICON_ALREADY_USED'), { code: 'Error' })
  await choose(next)
  return next ?? 'Default'
}
provide({
  ChangeIcon: silent({ changeIcon: change, resetIcon: () => change(), getIcon: async () => chosen() ?? 'Default' }),
  RNDynamicAppIcon: silent({ setAppIcon(name) { choose(name) }, supportsDynamicAppIcon: async () => true, getIconName: tell => tell({ iconName: chosen() ?? 'default' }) }),
})
