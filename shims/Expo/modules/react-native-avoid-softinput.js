import { DeviceEventEmitter } from 'react-native'
import { provide, silent } from '../react-native/NativeModules'
import { onTyping } from './typing'

provide({ AvoidSoftInput: silent() })
onTyping((field, before) => {
  if (!field === !before) return
  for (const [name, event] of [[field ? 'softInputShown' : 'softInputHidden', { softInputHeight: 0 }], ['softInputHeightChanged', { softInputHeight: 0 }], ['softInputAppliedOffsetChanged', { appliedOffset: 0 }]]) DeviceEventEmitter.emit(name, event)
})
