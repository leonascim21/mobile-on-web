import { useSyncExternalStore } from 'react'
import Appearance, { onScheme } from './Appearance'

export default () => useSyncExternalStore(onScheme, Appearance.getColorScheme)
