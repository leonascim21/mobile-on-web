// The progress of a transition and the height of a header, for react-native-reanimated.
import { useContext, useLayoutEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { InScreen, TransitionProgressContext } from './screens/contexts'

export const ReanimatedScreenProvider = ({ children }) => children

export function useReanimatedTransitionProgress() {
  const from = useContext(TransitionProgressContext), progress = useSharedValue(0), closing = useSharedValue(0), goingForward = useSharedValue(0)
  if (!from) throw new Error("Couldn't find values for reanimated transition progress. Are you inside a screen in Native Stack?")
  useLayoutEffect(() => {
    const all = Object.entries({ progress, closing, goingForward }).map(([name, to]) => { const id = from[name].addListener(({ value }) => { to.value = value }); return () => from[name].removeListener(id) })
    return () => { for (const stop of all) stop() }
  }, [from])
  return { progress, closing, goingForward }
}

export function useReanimatedHeaderHeight() {
  const screen = useContext(InScreen), height = useSharedValue(screen?.headerHeight ?? 0)
  if (!screen) throw new Error("Couldn't find the header height using Reanimated. Are you inside a screen in a navigator with a header and your NavigationContainer is wrapped in ReanimatedScreenProvider?")
  useLayoutEffect(() => screen.onHeight(now => { height.value = now }), [screen])
  return height
}
