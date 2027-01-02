// The touches that JavaScript follows, such as those of a PanResponder.
import useResponderEvents from 'real:react-native-web/dist/modules/useResponderEvents'
import { getResponderNode } from 'real:react-native-web/dist/modules/useResponderEvents/ResponderSystem'

const names = ['onMoveShouldSetResponder', 'onMoveShouldSetResponderCapture', 'onResponderEnd', 'onResponderGrant', 'onResponderMove', 'onResponderReject', 'onResponderRelease', 'onResponderStart', 'onResponderTerminate', 'onResponderTerminationRequest', 'onScrollShouldSetResponder', 'onScrollShouldSetResponderCapture', 'onSelectionChangeShouldSetResponder', 'onSelectionChangeShouldSetResponderCapture', 'onStartShouldSetResponder', 'onStartShouldSetResponderCapture']
const none = {}

let blocking
/** Whether a view in JavaScript has the touch for itself. On a phone its `onResponderGrant` says so, and then nothing scrolls. */
export const hasTouch = () => !!blocking && getResponderNode() === blocking

export function useResponder(host, props) {
  let config = none
  for (const name of names) if (props[name] != null) (config === none ? config = {} : config)[name] = props[name]
  const { onResponderGrant } = config
  if (onResponderGrant) config.onResponderGrant = event => { blocking = onResponderGrant(event) === true ? host.current : undefined }
  useResponderEvents(host, config)
}
