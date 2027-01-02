import real from 'real:react-native-web/dist/exports/processColor'
import Appearance from './Appearance'
import { partsOf } from './inside/colors'

/** A number for what draws by itself, such as a chart. That can't change with the phone's look, so it is the colour of now. */
export default color => real(partsOf(color)[Appearance.getColorScheme() === 'dark' ? 1 : 0])
