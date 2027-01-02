import { DeviceEventEmitter } from 'react-native-web'
import { Emitter } from '../native/base'

/** Everything that native modules tell comes by one way. Theirs hear who listens, and some only start to tell then. */
export default class NativeEventEmitter {
  // Modules of Expo's kind have listeners of their own, and only count what listens there.
  constructor(module) { this.module = module instanceof Emitter ? undefined : module ?? undefined }
  addListener(type, listener, context) {
    this.module?.addListener?.(type)
    let subscription = DeviceEventEmitter.addListener(type, listener, context)
    return { remove: () => { if (!subscription) return; this.module?.removeListeners?.(1); subscription.remove(); subscription = undefined } }
  }
  emit(type, ...told) { DeviceEventEmitter.emit(type, ...told) }
  removeAllListeners(type) { this.module?.removeListeners?.(this.listenerCount(type)); DeviceEventEmitter.removeAllListeners(type) }
  listenerCount(type) { return DeviceEventEmitter.listenerCount(type) }
}
