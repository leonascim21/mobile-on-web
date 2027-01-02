// Of react-native-keyboard-controller. In a browser Reanimated only hears events that a view has as props, so its handlers listen here.
import { useMemo, useRef } from 'react'
export { useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useHandler } from 'react-native-reanimated'

const useHandlers = handlers => {
  const latest = useRef()
  latest.current = handlers
  return useMemo(() => {
    const handler = {
      hear: (name, event) => latest.current[name]?.({ ...event, eventName: name }, {}),
      registerForEvents: view => { (view.keyboardHandlers ??= new Set()).add(handler) },
      unregisterFromEvents: view => { view.keyboardHandlers?.delete(handler) },
    }
    return { workletEventHandler: handler }
  }, [])
}
export { useHandlers as useAnimatedKeyboardHandler, useHandlers as useFocusedInputLayoutHandler, useHandlers as useFocusedInputTextHandler, useHandlers as useFocusedInputSelectionHandler }
