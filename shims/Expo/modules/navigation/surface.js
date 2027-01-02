// One component of the app, as react-native-navigation has iOS show them: by the name it is registered under, with its id.
import { createContext, memo, useContext, useEffect } from 'react'
import { componentOf } from '../../react-native/AppRegistry'

/** What `Native` of native.js knows and does, for all that is drawn. */
export const NativeContext = createContext(null)

export const Surface = memo(function Surface({ name, componentId, ...rest }) {
  const native = useContext(NativeContext), Component = componentOf(name)
  // After the component's own effects, so that it listens by the time it is told that it is there.
  useEffect(() => { native.ready(componentId); return () => native.ready(componentId, false) }, [componentId])
  useEffect(() => { if (!Component) console.error(`"${name}" has not been registered with Navigation.registerComponent.`) }, [name])
  return Component ? <Component {...rest} componentId={componentId} /> : null
})

/** A colour as its options come: null there is the system's own. */
export const paint = color => (color === 'NoColor' ? undefined : color)
export const isClear = color => color === 'transparent' || color === 0 || (typeof color === 'number' && color >>> 24 === 0)

/** What is behind everything. In a sheet that is a little lighter at night. */
export const groundOf = node => (node.top.kind === 'pageSheet' ? 'var(--raised)' : 'var(--background)')

/** A picture or symbol for a bar. It keeps its own colours unless the app gives one. */
export const iconOf = ({ icon, symbol, color }) => {
  const name = symbol ?? icon?.system
  if (name) return { type: 'sfSymbol', name }
  const source = typeof icon === 'string' ? { uri: icon } : icon?.fallback ?? icon
  return source ? { [color == null ? 'imageSource' : 'templateSource']: source } : undefined
}
