import Appearance, { onScheme } from '../Appearance'

/** Whether NativeWind 4 is light or dark, as on a phone: what the phone is until the app chooses, and a choice goes for all of React Native. */
export default function colorSchemeOf(observable, StyleSheet) {
  const now = observable(Appearance.getColorScheme()), [kind, name] = StyleSheet.getFlag('darkMode')?.trim().split(' ') ?? []
  const update = () => {
    if (kind === 'class') document.documentElement.classList.toggle(name, Appearance.getColorScheme() === 'dark')
    now.set(Appearance.getColorScheme())
  }
  update()
  onScheme(update)
  const set = next => Appearance.setColorScheme(next === 'system' ? null : next)
  return { get: now.get, set, toggle: () => set(Appearance.getColorScheme() === 'dark' ? 'light' : 'dark') }
}
