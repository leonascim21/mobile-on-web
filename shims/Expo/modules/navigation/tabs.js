// The tabs at the bottom, from react-native-navigation's options.
import { useEffect, useRef, useState } from 'react'
import { cssColor, useLook } from '../../kit/style'
import { glass } from '../../made-for'
import { insetsOf } from '../screens/insets'
import { Tabs } from '../react-native-screens'
import { groundOf, iconOf, isClear, paint, Surface } from './surface'

/** Whether what is in a tab goes on below the bar. Since iOS 26 it does unless the app says otherwise. */
export const isOverTabs = ({ visible, drawBehind = glass, translucent } = {}) => !!(drawBehind || translucent || visible === false)

/** A bar made of the app's own components, one for each tab. */
function Row({ native, items, row = {}, height, selected, onPick, isHidden }) {
  const look = useLook(), [from, setFrom] = useState(0), view = useRef(null), { cornerRadius = glass ? 28 : 0, horizontalMargin: side = glass ? 16 : 0, backgroundColor, backgroundEffect, bottomMargin = 0 } = row
  useEffect(() => { setFrom(insetsOf().bottom) }, [])
  const color = cssColor(paint(backgroundColor)), material = color || backgroundEffect === 'none' ? '' : glass && backgroundEffect !== 'blur' ? 'mw-glass' : 'mw-bar'
  return (
    <div ref={view} role="tablist" className={`${look} rns-tabbar${isHidden ? ' gone' : ''}`} style={{ height: height + from }}>
      <div className={material} style={{ position: 'absolute', top: 0, left: side, right: side, height: height - bottomMargin, bottom: 'auto', width: 'auto', borderRadius: cornerRadius, background: color, overflow: 'hidden', display: 'flex' }}>
        {items.map(({ tab, options, id }, tabIndex) => (
          <div key={id} role="tab" data-key={tab.id} data-testid={options.testID} aria-label={options.accessibilityLabel} aria-selected={tab.id === selected} className="rns-tabitem" style={{ height: '100%', alignItems: 'stretch', fontSize: 'inherit', lineHeight: 'inherit', letterSpacing: 0 }} onClick={() => onPick(tab.id)}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, pointerEvents: 'none' }}><Surface name={options.component.name} componentId={id} tabIndex={tabIndex} selected={tab.id === selected} badge={options.badge ?? null} /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function BottomTabs({ native, node, draw }) {
  const { bottomTabs: all = {} } = native.resolved(node), { current: opened } = useRef(new Set()), held = useRef(0), [isSettled, setSettled] = useState(false)
  const items = node.children.map(tab => { const options = native.resolved(tab).bottomTab ?? {}; return { tab, options, id: options.component?.componentId } })
  const isOwn = items.length > 0 && items.every(({ id }) => id), color = paint(all.backgroundColor), selected = node.front?.id
  opened.add(selected)
  useEffect(() => { setSettled(true) }, [])
  const isThere = tab => opened.has(tab.id) || (all.tabsAttachMode !== 'onSwitchToTab' && (all.tabsAttachMode !== 'afterInitialTab' || isSettled))

  const lookOf = ({ badgeColor, iconColor, selectedIconColor = iconColor, textColor, selectedTextColor, fontFamily, fontSize, selectedFontSize = fontSize, fontWeight }) => {
    const rest = glass ? undefined : { semantic: 'label' }, font = { tabBarItemTitleFontFamily: fontFamily, tabBarItemTitleFontWeight: fontWeight }
    return {
      tabBarBackgroundColor: color ?? (glass || all.translucent ? undefined : groundOf(node)), tabBarBlurEffect: glass || all.translucent ? undefined : 'none',
      // Without one of its own only a bar that lets through has a line.
      tabBarShadowColor: all.hideShadow || isClear(color) || (!all.translucent && paint(all.borderColor) == null) ? 'transparent' : paint(all.borderColor),
      stacked: {
        normal: { ...font, tabBarItemTitleFontSize: fontSize, tabBarItemBadgeBackgroundColor: paint(badgeColor), tabBarItemIconColor: paint(iconColor) ?? rest, tabBarItemTitleFontColor: paint(textColor) ?? rest },
        selected: { tabBarItemTitleFontSize: selectedFontSize, tabBarItemIconColor: paint(selectedIconColor) ?? { semantic: 'label' }, tabBarItemTitleFontColor: paint(selectedTextColor) ?? { semantic: 'label' } },
      },
    }
  }
  const screens = items.map(({ tab, options }) => {
    const { icon, selectedIcon = icon, iconColor, selectedIconColor = iconColor, sfSymbol, sfSelectedSymbol = sfSymbol, dotIndicator: dot } = options, own = lookOf(options)
    return (
      <Tabs.Screen key={tab.id} screenKey={tab.id} title={all.titleDisplayMode === 'alwaysHide' ? undefined : options.text} badgeValue={options.badge || undefined} preventNativeSelection={options.selectTabOnPress === false} overrideScrollViewContentInsetAdjustmentBehavior={false}
        ios={{
          icon: iconOf({ icon, symbol: sfSymbol, color: paint(iconColor) }), selectedIcon: iconOf({ icon: selectedIcon, symbol: sfSelectedSymbol, color: paint(selectedIconColor) }), systemItem: options.role === 'search' ? 'search' : undefined,
          standardAppearance: own, scrollEdgeAppearance: own, tabBarItemTestID: options.testID, tabBarItemAccessibilityLabel: options.accessibilityLabel, dot: dot?.visible ? { size: dot.size ?? 6, color: paint(dot.color) ?? 'red' } : undefined,
        }}>
        {isThere(tab) ? draw(tab) : null}
      </Tabs.Screen>
    )
  })
  const tabOf = key => node.children.find(({ id }) => id === key), longPress = key => { const index = node.children.indexOf(tabOf(key)); if (index >= 0) native.emit('RNN.BottomTabLongPressed', { selectedTabIndex: index }) }, keyOf = event => event.target.closest('.rns-tabitem')?.dataset.key
  const height = all.customRow?.height != null ? all.customRow.height + (all.customRow.bottomMargin ?? 0) : (glass ? 67 : 49) + (all.customRow?.bottomMargin ?? 0), stop = () => clearTimeout(held.current)
  return (
    <div data-testid={all.testID} style={{ display: 'contents' }} onPointerDownCapture={event => { const key = keyOf(event); stop(); if (key) held.current = setTimeout(() => longPress(key), 500) }} onPointerUpCapture={stop} onPointerCancelCapture={stop} onContextMenu={event => { if (keyOf(event)) event.preventDefault() }}>
      <Tabs.Host navStateRequest={{ selectedScreenKey: selected, baseProvenance: 0 }} tabBarHidden={all.visible === false} colorScheme={all.barStyle === 'black' ? 'dark' : undefined}
        onTabSelected={({ nativeEvent: { selectedScreenKey: key, actionOrigin } }) => { if (actionOrigin === 'user') native.tabPressed(node, tabOf(key)) }} onTabSelectionPrevented={({ nativeEvent: { preventedScreenKey: key } }) => native.tabPressed(node, tabOf(key))}
        ownBar={isOwn ? { height: height + insetsOf().bottom, draw: bar => <Row {...bar} {...{ native, items, height }} row={all.customRow} /> } : undefined}>{screens}</Tabs.Host>
    </div>
  )
}
