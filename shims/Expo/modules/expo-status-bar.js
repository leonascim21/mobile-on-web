import { StatusBar as Bar } from 'react-native'

const styles = { light: 'light-content', dark: 'dark-content' }
/** `inverted` is for what covers the app's own background, and `auto` and nothing go by its look. */
export const StatusBar = ({ style, hidden }) => <Bar barStyle={styles[style] ?? 'default'} hidden={hidden} />
StatusBar.setStyle = style => setStatusBarStyle(style)
StatusBar.setHidden = hidden => setStatusBarHidden(hidden)
StatusBar.getVerticalBarEdgeIOS = () => null
StatusBar.setVerticalBarBehaviorIOS = () => {}
export default StatusBar
export const setStatusBarStyle = style => Bar.setBarStyle(styles[style] ?? 'default')
export const setStatusBarHidden = hidden => Bar.setHidden(hidden)
export const setStatusBarBackgroundColor = () => {}
export const setStatusBarNetworkActivityIndicatorVisible = () => {}
export const setStatusBarTranslucent = () => {}
export const useVerticalBarEdgeIOS = () => null
