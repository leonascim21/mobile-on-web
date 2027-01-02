// react-native-orientation has its native half under the same name as react-native-orientation-locker, with other answers.
import { DeviceEventEmitter } from 'react-native'
import { onTurn, orientation, turn } from '../phone'
import { provide, silent } from '../react-native/NativeModules'

const upright = () => (orientation() === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT'), exact = () => (orientation() === 'landscape' ? 'LANDSCAPE-LEFT' : 'PORTRAIT'), to = way => () => turn(way)
provide({
  Orientation: silent({
    initialOrientation: upright(), getConstants: () => ({ initialOrientation: upright() }), getOrientation: tell => tell(null, upright()), getSpecificOrientation: tell => tell(null, exact()),
    lockToPortrait: to('portrait'), lockToLandscape: to('landscape'), lockToLandscapeLeft: to('landscape'), lockToLandscapeRight: to('landscape'), unlockAllOrientations: to(),
  }),
})
onTurn(() => { DeviceEventEmitter.emit('orientationDidChange', { orientation: upright() }); DeviceEventEmitter.emit('specificOrientationDidChange', { specificOrientation: exact() }) })
