// Which of the app's icons it chose. The demo has no home screen to show it on.
import Alert from '../../react-native/Alert'
import { config } from '../../about'
import { kept } from '../base'

export const chosen = () => kept.get('icon', null)
/** As on a phone, it says so itself, and the app goes on once that is read. */
export async function choose(name) {
  const next = name ?? null
  if (next === chosen()) return
  kept.set('icon', next ?? undefined)
  await new Promise(done => Alert.alert(`You have changed the icon for “${config.name}”.`, undefined, [{ text: 'OK', onPress: done }]))
}
