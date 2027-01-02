// What a package does with the views it drew: a command of a native view is a method of its element here.
import { unstable_batchedUpdates, unmountComponentAtNode } from 'react-native-web'
import findNodeHandle from './findNodeHandle'

const findHostInstance_DEPRECATED = view => view, dispatchCommand = (view, command, values = []) => view?.[command]?.(...values), sendAccessibilityEvent = () => {}
const getNodeFromInternalInstanceHandle = view => view, getPublicInstanceFromInternalInstanceHandle = view => view, isProfilingRenderer = () => false
export { dispatchCommand, findHostInstance_DEPRECATED, findNodeHandle, getNodeFromInternalInstanceHandle, getPublicInstanceFromInternalInstanceHandle, isProfilingRenderer, sendAccessibilityEvent, unmountComponentAtNode, unstable_batchedUpdates }
