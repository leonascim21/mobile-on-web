// Measures at once and in parts of a point, as a phone does. What react-native-web measures is rounded, and comes later.
import real from 'real:react-native-web/dist/exports/UIManager'

/** The size without what a `transform` does to it. */
const sizeOf = (node, { width, height }) => [Math.abs(width - node.offsetWidth) < 1 ? width : node.offsetWidth ?? width, Math.abs(height - node.offsetHeight) < 1 ? height : node.offsetHeight ?? height]
const placeIn = (node, parent) => {
  const at = node.getBoundingClientRect(), from = parent.getBoundingClientRect(), [width, height] = sizeOf(node, at)
  const isMoved = node.offsetParent === parent && (width !== at.width || height !== at.height || Math.abs(at.left - from.left - parent.clientLeft + parent.scrollLeft - node.offsetLeft) >= 1 || Math.abs(at.top - from.top - parent.clientTop + parent.scrollTop - node.offsetTop) >= 1)
  return isMoved ? [node.offsetLeft, node.offsetTop, width, height] : [at.left - from.left - parent.clientLeft + parent.scrollLeft, at.top - from.top - parent.clientTop + parent.scrollTop, width, height]
}

export default {
  ...real,
  measure(node, callback) {
    if (!node?.isConnected) return
    const { left, top } = node.getBoundingClientRect()
    callback(...placeIn(node, node.parentElement), left, top)
  },
  measureInWindow(node, callback) {
    if (!node?.isConnected) return
    const at = node.getBoundingClientRect()
    callback(at.left, at.top, ...sizeOf(node, at))
  },
  measureLayout(node, relativeTo, onFail, onSuccess) {
    if (!node?.isConnected || !relativeTo?.isConnected) return void onFail?.()
    const at = node.getBoundingClientRect(), from = relativeTo.getBoundingClientRect()
    onSuccess(at.left - from.left + (relativeTo.scrollLeft ?? 0), at.top - from.top + (relativeTo.scrollTop ?? 0), ...sizeOf(node, at))
  },
  // Later, because those take this along.
  getViewManagerConfig: name => require('./NativeModules').configOf(name),
  hasViewManagerConfig: name => require('./NativeModules').configOf(name) !== null,
  getConstants: () => ({}),
  dispatchViewManagerCommand(node, command, values = []) { node?.[command]?.(...values) },
  setLayoutAnimationEnabledExperimental() {},
}
