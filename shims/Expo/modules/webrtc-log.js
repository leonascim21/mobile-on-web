// The log of Stream's fork of react-native-webrtc, which its video package turns on. Ours has none.
export default class Logger {
  static ROOT_PREFIX = 'rn-webrtc'
  static enable() {}
  debug() {} info() {} warn() {} error() {}
}
