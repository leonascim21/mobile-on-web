import { glass } from '../made-for'
import { both, systemColor } from './inside/colors'

/** The first of Apple's colours that there is. It follows the light and the dark look by itself, as on a phone. */
export default (...names) => {
  for (const name of names) {
    const pair = systemColor(name, glass)
    if (pair) return both(...pair)
  }
  // iOS draws nothing for a name that it doesn't know.
  return 'transparent'
}
