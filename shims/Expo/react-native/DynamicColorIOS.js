import { both, partsOf } from './inside/colors'

export default ({ light, dark }) => both(partsOf(light)[0], partsOf(dark)[1])
