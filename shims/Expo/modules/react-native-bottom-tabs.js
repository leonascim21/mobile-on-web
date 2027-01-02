import { createContext, memo, useContext, useMemo, useRef, useState } from 'react'
import { glass } from '../made-for'
import { View } from '../react-native'
import { insetsOf } from './screens/insets'
import { Tabs } from './screens/tabs'

export const BottomTabBarHeightContext = createContext(undefined)
export function useBottomTabBarHeight() {
  const height = useContext(BottomTabBarHeightContext)
  if (height === undefined) throw new Error("Couldn't find the bottom tab bar height. Are you inside a screen in Native Bottom Tab Navigator?")
  return height
}

const Scene = memo(({ component: Component, ...rest }) => <Component {...rest} />)
export const SceneMap = scenes => ({ route, jumpTo }) => (scenes[route.key] ? <Scene key={route.key} jumpTo={jumpTo} component={scenes[route.key]} route={route} /> : null)

const own = name => ({ route }) => route[name]
const iconOf = (source, isOriginal) => (source?.sfSymbol ? { type: 'sfSymbol', name: source.sfSymbol } : source ? { [isOriginal ? 'imageSource' : 'templateSource']: source } : undefined)
const fill = { flex: 1 }, symbol = { badge: 'tabBarItemBadgeBackgroundColor', icon: 'tabBarItemIconColor', title: 'tabBarItemTitleFontColor' }

export default function TabView({
  navigationState: { index, routes }, renderScene, onIndexChange, onTabLongPress, tabBarActiveTintColor: tint, tabBarInactiveTintColor: rest, tabBarStyle, tabLabelStyle = {}, labeled = true, tabBar, tabBarHidden, minimizeBehavior, scrollEdgeAppearance, renderBottomAccessoryView,
  getBadge = own('badge'), getBadgeBackgroundColor = own('badgeBackgroundColor'), getLazy = own('lazy'), getLabelText = own('title'), getIcon = ({ route, focused }) => (focused ? route.focusedIcon : route.unfocusedIcon ?? route.focusedIcon), getHidden = own('hidden'), getActiveTintColor = own('activeTintColor'),
  getTestID = own('testID'), getRole = own('role'), getIconRenderingMode = own('iconRenderingMode'), getSceneStyle = own('style'), getPreventsDefault = own('preventsDefault'),
}) {
  // Glass has its own colour for those that aren't selected.
  const quiet = glass ? undefined : rest
  const focused = routes[index].key, loaded = useRef(new Set()).current, [barHeight, setBarHeight] = useState(0), isHidden = tabBarHidden ?? !!tabBar, jumpTo = key => onIndexChange(routes.findIndex(route => route.key === key))
  loaded.add(focused)
  const wanted = useMemo(() => ({ selectedScreenKey: focused, baseProvenance: 0 }), [focused])
  const screens = routes.filter(route => !getHidden({ route })).map(route => {
    const isOriginal = getIconRenderingMode({ route }) === 'original', active = getActiveTintColor({ route }) ?? tint
    const font = { tabBarItemTitleFontFamily: tabLabelStyle.fontFamily, tabBarItemTitleFontSize: tabLabelStyle.fontSize, tabBarItemTitleFontWeight: tabLabelStyle.fontWeight }
    const look = { tabBarBackgroundColor: tabBarStyle?.backgroundColor, stacked: { normal: { ...font, [symbol.badge]: getBadgeBackgroundColor({ route }), [symbol.icon]: quiet, [symbol.title]: quiet }, selected: { [symbol.icon]: active, [symbol.title]: active } } }
    return (
      <Tabs.Screen key={route.key} screenKey={route.key} title={labeled ? getLabelText({ route }) ?? route.key : undefined} badgeValue={getBadge({ route })} preventNativeSelection={getPreventsDefault({ route })}
        ios={{ icon: iconOf(getIcon({ route, focused: false }), isOriginal), selectedIcon: iconOf(getIcon({ route, focused: true }), isOriginal), systemItem: getRole({ route }) === 'search' ? 'search' : undefined, standardAppearance: look, scrollEdgeAppearance: scrollEdgeAppearance === 'opaque' ? look : undefined, tabBarItemTestID: getTestID({ route }) }}>
        {getLazy({ route }) === false || loaded.has(route.key) ? <View style={[fill, getSceneStyle({ route })]}>{renderScene({ route, jumpTo })}</View> : null}
      </Tabs.Screen>
    )
  })
  const held = useRef(0)
  const bars = {
    onContextMenu: event => { const key = event.target.closest('.rns-tabitem')?.dataset.key; if (key) { event.preventDefault(); onTabLongPress?.(routes.findIndex(route => route.key === key)) } },
    onPointerDown: event => { const key = event.target.closest('.rns-tabitem')?.dataset.key; if (key) held.current = setTimeout(() => onTabLongPress?.(routes.findIndex(route => route.key === key)), 500) },
    onPointerUp: () => clearTimeout(held.current), onPointerCancel: () => clearTimeout(held.current),
  }
  return (
    <BottomTabBarHeightContext.Provider value={isHidden ? barHeight : 49 + insetsOf().bottom}>
      <div style={{ display: 'contents' }} {...bars}>
        <Tabs.Host navStateRequest={wanted} tabBarHidden={isHidden} onTabSelected={({ nativeEvent: { selectedScreenKey: key, actionOrigin } }) => { if (actionOrigin === 'user') jumpTo(key) }} onTabSelectionPrevented={({ nativeEvent }) => jumpTo(nativeEvent.preventedScreenKey)}
          ios={{ tabBarTintColor: tint, tabBarMinimizeBehavior: minimizeBehavior, bottomAccessory: renderBottomAccessoryView && (kind => renderBottomAccessoryView({ placement: kind === 'inline' ? 'inline' : 'expanded' })) }}>{screens}</Tabs.Host>
      </div>
      {tabBar ? <View onLayout={({ nativeEvent }) => setBarHeight(nativeEvent.layout.height)}>{tabBar()}</View> : null}
    </BottomTabBarHeightContext.Provider>
  )
}
