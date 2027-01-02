import { View } from 'react-native-web'
import * as replaced from '../replaced'
import { views } from './NativeModules'

const plain = new Map()
/** A native view that nothing stands in for is an empty one with what is in it. */
export default name => replaced.views[name] ?? views[name] ?? plain.get(name) ?? (plain.set(name, ({ children, style, testID }) => <View style={style} testID={testID}>{children}</View>), plain.get(name))
