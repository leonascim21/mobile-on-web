// What react-native-screens tries out, on top of the screens it has.
import { useRef } from 'react'
import { View } from '../react-native'
import { useSafeAreaInsets } from './react-native-safe-area-context'
import { Screen, ScreenStack, ScreenStackHeaderCenterView, ScreenStackHeaderConfig, ScreenStackHeaderLeftView, ScreenStackHeaderRightView } from './react-native-screens'

const fill = { flex: 1 }, sides = ['top', 'right', 'bottom', 'left']
const empty = { nativeEvent: {} }

const Host = ({ children }) => <ScreenStack style={fill}>{children}</ScreenStack>
const StackScreen = ({ activityMode, screenKey, onDidAppear, onDidDisappear, onDismiss, onNativeDismiss, onNativeDismissPrevented, ...rest }) => (
  <Screen {...rest} activityState={activityMode === 'detached' ? 0 : 2} onAppear={onDidAppear} onDisappear={() => { onDidDisappear?.(empty); if (activityMode === 'detached') onDismiss?.(screenKey) }}
    onDismissed={() => onNativeDismiss?.(screenKey)} onNativeDismissCancelled={onNativeDismissPrevented} />
)
const buttons = items => items.map((item, index) => (item.type === 'spacer' ? { type: 'spacing', spacing: item.width ?? 8, index } : item.render ? undefined : { ...item, type: item.menu ? 'menu' : 'button', index })).filter(Boolean)
const views = (items, Side) => items.map((item, index) => (item.render ? <Side key={`${item.id}-${index}`}>{item.render()}</Side> : null))
function HeaderConfig({ title, hidden, transparent, backButtonHidden, ios: { leadingItems = [], trailingItems = [], titleItem, largeTitleEnabled } = {} }) {
  return (
    <ScreenStackHeaderConfig title={title} hidden={hidden} translucent={transparent} hideBackButton={backButtonHidden} backButtonInCustomView largeTitle={largeTitleEnabled} headerLeftBarButtonItems={buttons(leadingItems)} headerRightBarButtonItems={buttons(trailingItems)}>
      {views(leadingItems, ScreenStackHeaderLeftView)}
      {titleItem ? <ScreenStackHeaderCenterView>{titleItem.render()}</ScreenStackHeaderCenterView> : null}
      {views(trailingItems, ScreenStackHeaderRightView)}
    </ScreenStackHeaderConfig>
  )
}
export const Stack = { Host, Screen: StackScreen, HeaderConfig }

/** On an iPhone the columns are on top of each other, as the screens of a stack. */
const columns = ['primary', 'supplementary', 'secondary']
function SplitHost({ children, topColumnForCollapsing: top = 'secondary' }) {
  const all = [children].flat(Infinity).filter(one => one?.type === Column), shown = all.slice(0, Math.max(1, columns.indexOf(top) + 1 - (columns.length - Math.max(all.length, 1))))
  return <ScreenStack style={fill}>{shown.map((one, index) => <Screen key={index} {...one.props} activityState={2} />)}</ScreenStack>
}
const Column = ({ children }) => children
export const Split = { Host: SplitHost, Column, Inspector: () => null }

/** Keeps clear of the edges that it is asked for. */
export function SafeAreaView({ edges = {}, insetType: _, style, ...props }) {
  const insets = useSafeAreaInsets(), padding = Object.fromEntries(sides.filter(side => edges[side]).map(side => [`padding${side[0].toUpperCase()}${side.slice(1)}`, insets[side]]))
  return <View {...props} style={[fill, style, padding]} />
}
export const ScrollViewMarker = ({ scrollEdgeEffects: _, ...props }) => <View {...props} />
export const ScrollToTopGuard = ({ children }) => children ?? null

export function FormSheet({ children, isOpen, detents = [1], prefersGrabberVisible, preferredCornerRadius, largestUndimmedDetentIndex, initialDetentIndex, prefersScrollingExpandsWhenScrolledToEdge, preventNativeDismiss, nativeContainerStyle, onDidAppear, onDidDisappear, onDismiss, onNativeDismiss, onDetentChanged, onNativeDismissPrevented, ...rest }) {
  // What the visitor pulled away is still open for the app at first.
  const isWanted = useRef(isOpen)
  isWanted.current = isOpen
  return (
    <ScreenStack style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' }}>
      <Screen key="under" activityState={2} />
      {isOpen ? (
        <Screen key="sheet" {...rest} activityState={2} stackPresentation="formSheet" sheetAllowedDetents={detents} sheetGrabberVisible={prefersGrabberVisible} sheetCornerRadius={preferredCornerRadius === 'systemDefault' ? undefined : preferredCornerRadius} sheetLargestUndimmedDetentIndex={largestUndimmedDetentIndex} sheetInitialDetentIndex={initialDetentIndex}
          sheetExpandsWhenScrolledToEdge={prefersScrollingExpandsWhenScrolledToEdge} preventNativeDismiss={preventNativeDismiss} style={nativeContainerStyle} onAppear={onDidAppear} onDisappear={() => { onDidDisappear?.(empty); if (!isWanted.current) onDismiss?.(empty) }}
          onDismissed={() => onNativeDismiss?.(empty)} onSheetDetentChanged={onDetentChanged} onNativeDismissCancelled={onNativeDismissPrevented}>{children}</Screen>
      ) : null}
    </ScreenStack>
  )
}
