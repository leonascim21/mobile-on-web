// What react-native-web leaves to the browser as it is: also colours with a light and a dark side.
import isWebColor from 'real:react-native-web/dist/modules/isWebColor'

export default color => isWebColor(color) || color.startsWith('light-dark(')
