// The native half of @expo/ui: the views of SwiftUI, drawn as on an iPhone.
import { View } from 'react-native'
import * as basics from './swift-ui/basics'
import * as chart from './swift-ui/chart'
import * as lists from './swift-ui/lists'
import * as more from './swift-ui/more'
import * as present from './swift-ui/present'
import { SlotView } from './swift-ui/slots'

/** Its views for Android are only asked for there, but are made for all. */
const Other = ({ children, style }) => <View style={style}>{children}</View>
const own = { ...basics, ...lists, ...present, ...more, ...chart, SlotView, Button: basics.ButtonView }
export const views = new Proxy(own, { get: (all, name) => all[name] ?? Other })
export { default } from './swift-ui/state'
