// Tabs as UITabBarController has them: each keeps its screens, and the bar below says which are in front.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { css, cssColor, spring, useLook } from '../../kit/style'
import { glass } from '../../made-for'
import { StyleSheet, View } from '../../react-native'
import { isRTL } from '../../react-native/inside/direction'
import { InTabs } from './contexts'
import { Icon } from './icon'
import { insetsOf, onInsets, setSafe } from './insets'
import { call, inFront, Screen } from './screen'
import { gap, layoutOf, side } from './sizes'
import { stackIn } from './stack'
import { font } from './style'

const size = glass ? 62 : 49
css(`
.rns-tabs{position:absolute;inset:0;overflow:hidden;will-change:opacity}
.rns-tab{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden}
.rns-tabbar{position:absolute;left:0;right:0;bottom:0;z-index:50;pointer-events:none;transition:transform .35s cubic-bezier(.32,.72,0,1);touch-action:none}
.rns-tabbar.gone{transform:translateY(120%)}
.rns-tabbar>*{pointer-events:auto}
.rns-tabbar{--rest:#999}
.rns-tabbar.dark{--rest:#757575}
.rns-tabitem{position:relative;display:flex;flex-direction:column;align-items:center;min-width:0;flex:1;font-size:10px;line-height:12px;letter-spacing:.06px;-webkit-user-select:none;user-select:none}
.rns-tabitem>span{max-width:100%;padding:0 2px;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:${glass ? 600 : 500}}
.rns-tabicon{position:relative;display:flex;align-items:center;justify-content:center;height:${glass ? 28 : 30}px;min-width:30px}
.rns-tabicon>b{position:absolute;left:calc(50% + 5px);top:${glass ? -3 : -1}px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:var(--red);color:#fff;font-size:13px;font-weight:400;line-height:18px;text-align:center;letter-spacing:0;white-space:nowrap}
${glass ? `
.rns-tabbar>div{position:absolute;bottom:${side}px;height:${size}px;border-radius:${size / 2}px;box-sizing:border-box;transition:left .45s ${spring},width .45s ${spring},height .3s,opacity .2s,bottom .3s}
.rns-capsule{display:flex;padding:4px;overflow:hidden}
.rns-capsule .rns-tabitem{padding-top:7px;z-index:1;transition:opacity .2s}
.rns-pill{position:absolute;inset-inline-start:4px;top:4px;bottom:4px;border-radius:27px;background:rgba(0,0,0,.08);transition:transform .4s ${spring},scale .2s}
.dark .rns-pill{background:rgba(255,255,255,.14)}
.rns-pill.held{scale:1.06 1.1}
.rns-alone{display:flex;align-items:center;justify-content:center}
.rns-alone .rns-tabitem{flex:none;padding:0}
.rns-inline .rns-tabitem{flex-direction:row;justify-content:center;gap:6px;padding-top:0;font-size:13px;line-height:18px}
.rns-below{position:absolute;left:0;right:0;bottom:0;height:110px;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);-webkit-mask-image:linear-gradient(transparent,#000 70%);mask-image:linear-gradient(transparent,#000 70%);background:linear-gradient(transparent,rgba(255,255,255,.4));pointer-events:none!important;transition:opacity .25s}
.dark .rns-below{background:linear-gradient(transparent,rgba(0,0,0,.45))}
.rns-accessory{overflow:hidden;display:flex;flex-direction:column}
` : `
.rns-tabbar>.rns-capsule{display:flex;padding-top:2px;box-sizing:border-box}
.rns-tabbar>.rns-plate{position:absolute;inset:0;transition:opacity .2s}
.rns-plate::before{content:"";position:absolute;left:0;right:0;top:0;height:.33px;background:var(--shadow,rgba(0,0,0,.3))}
.dark .rns-plate::before{background:var(--shadow,rgba(255,255,255,.18))}
.rns-capsule .rns-tabitem{padding-top:3px}
.rns-inline .rns-tabitem{flex-direction:row;justify-content:center;gap:6px;padding-top:0;font-size:13px;line-height:18px}
`}
`)

const system = {
  bookmarks: ['Bookmarks', 'book'], contacts: ['Contacts', 'person.crop.circle'], downloads: ['Downloads', 'square.and.arrow.down'], favorites: ['Favorites', 'star'], featured: ['Featured', 'star'], history: ['History', 'clock'],
  more: ['More', 'ellipsis'], mostRecent: ['Most Recent', 'clock'], mostViewed: ['Most Viewed', 'list.number'], recents: ['Recents', 'clock'], search: ['Search', 'magnifyingglass'], topRated: ['Top Rated', 'star'],
}
/** One of the buttons, as its own look has it. */
function Item({ item, isOn, tint, onlyIcon, isInline }) {
  const { stacked } = item.look ?? {}, normal = stacked?.normal ?? {}, state = isOn ? { ...normal, ...stacked?.selected } : normal
  const rest = glass ? 'var(--label)' : 'var(--rest)', main = tint ?? 'var(--tint)'
  const own = one => (isOn ? cssColor(stacked?.selected?.[one]) ?? main : cssColor(normal[one]) ?? rest)
  return (
    <div data-key={item.key} role="tab" aria-selected={isOn} aria-label={item.label ?? item.title} className="rns-tabitem" style={{ color: own('tabBarItemTitleFontColor'), opacity: item.isOff ? 0.4 : undefined }} data-testid={item.testID}>
      <div className="rns-tabicon" style={{ color: own('tabBarItemIconColor'), ...isInline && { height: 24 } }}>
        <Icon icon={isOn ? item.selectedIcon ?? item.icon : item.icon} size={isInline ? 15 : 18} weight="medium" color={own('tabBarItemIconColor')} box={28} />
        {item.badge != null && item.badge !== '' ? <b style={{ background: cssColor(normal.tabBarItemBadgeBackgroundColor) }}>{item.badge === ' ' ? '' : item.badge}</b> : null}
        {item.dot ? <i style={{ position: 'absolute', left: 'calc(50% + 10px)', top: 1, width: item.dot.size, height: item.dot.size, borderRadius: item.dot.size, background: cssColor(item.dot.color) }} /> : null}
      </div>
      {onlyIcon || !item.title ? null : <span style={{ fontFamily: font(state.tabBarItemTitleFontFamily), fontSize: state.tabBarItemTitleFontSize, fontWeight: state.tabBarItemTitleFontWeight, fontStyle: state.tabBarItemTitleFontStyle }}>{item.title}</span>}
    </div>
  )
}

/** The bar itself. `onPick(key)` is for what the visitor chooses. */
function TabBar({ items, selected, tint: given, isHidden, isSmall, isSearching, isAtEnd, accessory, onPick, onGrow, look: ownLook, style }) {
  const bar = useRef(null), [held, setHeld] = useState(), [width, setWidth] = useState(() => window.innerWidth), [room, setRoom] = useState(() => insetsOf()), look = useLook()
  const tint = cssColor(given), current = items.find(one => one.key === selected) ?? items[0], isInline = window.innerWidth > window.innerHeight
  const alone = glass ? items.find(one => one.isAlone) : undefined, row = items.filter(one => one !== alone)
  useLayoutEffect(() => {
    const measure = () => { setWidth(bar.current.offsetWidth); setRoom(insetsOf(bar.current.parentElement)) }
    measure()
    return onInsets(measure)
  }, [])

  const shown = current?.look ?? {}, atEnd = current?.edgeLook ?? {}
  const press = event => {
    if (event.button) return
    const { currentTarget: node, pointerId } = event, from = event.clientX
    const keyAt = ({ clientX, clientY }) => document.elementsFromPoint(clientX, Math.min(Math.max(clientY, node.getBoundingClientRect().top + 4), node.getBoundingClientRect().bottom - 4)).map(one => one.closest?.('.rns-tabitem')).find(one => one && node.contains(one))?.dataset.key
    let key = keyAt(event) ?? node.querySelector('.rns-tabitem')?.dataset.key
    const isSlid = { current: false }
    event.stopPropagation()
    node.setPointerCapture(pointerId)
    setHeld(key)
    const go = event => {
      if (Math.abs(event.clientX - from) > 10) isSlid.current = true
      if (!isSlid.current) return
      const next = keyAt(event)
      if (next && next !== key) { key = next; setHeld(next) }
    }
    const stop = event => {
      node.removeEventListener('pointermove', go)
      node.removeEventListener('pointerup', stop)
      node.removeEventListener('pointercancel', stop)
      setHeld(undefined)
      if (event.type !== 'pointerup' || !key) return
      if (isSmall && !isSearching && node.classList.contains('rns-capsule')) onGrow()
      else onPick(key)
    }
    node.addEventListener('pointermove', go)
    node.addEventListener('pointerup', stop)
    node.addEventListener('pointercancel', stop)
  }

  if (!glass) {
    const { tabBarBackgroundColor: background = undefined, tabBarBlurEffect: blur, tabBarShadowColor: shadow } = isAtEnd ? atEnd : shown, isClear = isAtEnd && !cssColor(background) && (!blur || blur === 'none')
    return (
      <div ref={bar} role="tablist" className={`${ownLook ?? look} rns-tabbar${isInline ? ' rns-inline' : ''}${isHidden ? ' gone' : ''}`} style={{ height: (isInline ? 32 : size) + room.bottom, ...style }}>
        <div className={`rns-plate${blur === 'none' ? '' : ' mw-bar'}`} style={{ opacity: isClear ? 0 : 1, backgroundColor: cssColor(background), '--shadow': cssColor(shadow) }} />
        <div className="rns-capsule" style={{ height: isInline ? 32 : size, paddingLeft: room.left, paddingRight: room.right, position: 'relative' }} onPointerDown={press}>
          {items.map(item => <Item key={item.key} item={item} isOn={item.key === current?.key} tint={tint} isInline={isInline} />)}
        </div>
      </div>
    )
  }
  const place = layoutOf(width, row.length, { hasAlone: !!alone && !isSearching, isSmall, isSearching, isInline, inset: Math.max(0, room.left - side) }), isTight = !!(isSmall || isSearching), at = row.findIndex(one => one.key === (held ?? current?.key)), background = cssColor(shown.tabBarBackgroundColor)
  const only = isSearching ? row.find(one => one.key === isSearching) ?? row[0] : row.includes(current) ? current : row[0], bottom = room.bottom ? side : 12
  return (
    <div ref={bar} role="tablist" className={`${ownLook ?? look} rns-tabbar${isInline ? ' rns-inline' : ''}${isHidden ? ' gone' : ''}`} style={{ height: bottom + size, ...style }}>
      <div className="rns-below" style={{ position: 'absolute', bottom: 0, height: 110, borderRadius: 0, opacity: isAtEnd || isSearching ? 0 : 1 }} />
      {accessory ? (
        <div className="rns-accessory mw-glass" style={{ ...place.free, height: 48, bottom: isTight ? bottom : bottom + place.height + gap }}>
          {['regular', 'inline'].map(kind => <div key={kind} style={{ position: 'absolute', inset: 0, display: (kind === 'inline') === isTight ? 'flex' : 'none', flexDirection: 'column' }}>{accessory(kind)}</div>)}
        </div>
      ) : null}
      <div className={`rns-capsule mw-glass${isTight ? ' rns-alone' : ''}`} style={{ ...place.capsule, height: place.height, bottom, backgroundColor: background }} onPointerDown={press}>
        {isTight ? <Item item={{ ...only, badge: undefined }} isOn={!isSearching && only === current} tint={tint} onlyIcon /> : <>
          {at >= 0 ? <div className={`rns-pill${held ? ' held' : ''}`} style={{ width: place.item, transform: `translateX(${(isRTL() ? -at : at) * place.item}px)` }} /> : null}
          {row.map(item => <Item key={item.key} item={item} isOn={item.key === (held ?? current?.key)} tint={tint} isInline={isInline} />)}
        </>}
      </div>
      {place.alone ? <div className="rns-alone mw-glass" style={{ ...place.alone, height: place.height, bottom, backgroundColor: background }} onPointerDown={press}><Item item={alone} isOn={alone === current} tint={tint} onlyIcon /></div> : null}
    </div>
  )
}

const HostContext = createContext(null)
const isScroller = one => one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)
const first = element => { for (const one of element?.querySelectorAll('*') ?? []) if (isScroller(one) && one.clientHeight > element.clientHeight / 3) return one }

/** What react-native-screens had of tabs in any version, as one. */
const itemOf = ({ screenKey, tabKey, title, badgeValue, ios, icon, selectedIcon, ...rest }) => {
  const own = { ...rest, icon, selectedIcon, ...ios }, known = system[own.systemItem], picture = own.icon?.ios ?? own.icon, other = own.selectedIcon?.ios ?? own.selectedIcon, isSearch = own.role === 'search' || own.systemItem === 'search'
  return {
    key: screenKey ?? tabKey, title: title || known?.[0], label: own.tabBarItemAccessibilityLabel, testID: own.tabBarItemTestID, badge: badgeValue, dot: own.dot, isAlone: isSearch, isSearch, look: own.standardAppearance, edgeLook: own.scrollEdgeAppearance,
    icon: picture ?? (known && { type: 'sfSymbol', name: known[1] }), selectedIcon: other,
  }
}

function Host({ children, style, navStateRequest: wanted, rejectStaleNavStateUpdates, tabBarHidden, nativeContainerStyle, colorScheme, direction, ios, onTabSelected, onTabSelectionRejected, onTabSelectionPrevented, onNativeFocusChange, tabBarBackgroundColor, ownBar, ...rest }) {
  const given = { ...rest, ...ios }, screens = useRef(new Map()).current, view = useRef(null), [, again] = useReducer(count => count + 1, 0)
  const now = useRef({ selected: wanted?.selectedScreenKey, provenance: 0, before: undefined }).current, [small, setSmall] = useState(false), [isAtEnd, setAtEnd] = useState(true), [field, setField] = useState()
  const all = [...screens.values()].sort((one, other) => (one.element.compareDocumentPosition(other.element) & 4 ? -1 : 1)), items = all.map(({ props }) => itemOf(props))
  const latest = useRef(); latest.current = { all, items }

  const show = (key, origin) => {
    const { all } = latest.current, next = all.find(one => one.key === key), from = all.find(one => one.key === now.selected)
    if (!next) return
    const isRepeated = next === from, { popToRoot = true, scrollToTop = true } = next.props.specialEffects?.repeatedTabSelection ?? {}
    let isSpecial = false
    if (isRepeated && origin === 'user') {
      const scroller = first(next.element)
      if (popToRoot) isSpecial = !!stackIn(next.element)?.popToRoot()
      if (!isSpecial && scrollToTop && scroller?.scrollTop > 0) { Element.prototype.scrollTo.call(scroller, { top: 0, behavior: 'smooth' }); isSpecial = true }
    } else if (!isRepeated) {
      if (from) now.before = from.key
      now.selected = key
      from?.say('onWillDisappear')
      next.say('onWillAppear')
      setSmall(false)
      again()
      from?.say('onDidDisappear')
      next.say('onDidAppear')
      if (from) inFront(from, false)
      inFront(next, true)
    }
    if (!isRepeated || origin === 'user') now.provenance++
    call(onTabSelected, { selectedScreenKey: key, provenance: now.provenance, isRepeated, hasTriggeredSpecialEffect: isSpecial, actionOrigin: origin })
    if (origin === 'user') call(onNativeFocusChange, { tabKey: key, repeatedSelectionHandledBySpecialEffect: isSpecial })
  }
  const pick = key => {
    const screen = latest.current.all.find(one => one.key === key)
    if (screen?.props.preventNativeSelection) call(onTabSelectionPrevented, { selectedScreenKey: now.selected, provenance: now.provenance, preventedScreenKey: key })
    else show(key, 'user')
  }

  // What the app wants, which it may have asked for before it knew what the visitor did since.
  const asked = wanted?.selectedScreenKey ?? all.find(({ props }) => props.isFocused)?.key
  useLayoutEffect(() => {
    if (asked === undefined) return
    if (now.selected === undefined) { now.selected = asked; again(); return }
    if (wanted && rejectStaleNavStateUpdates && wanted.baseProvenance < now.provenance && asked !== now.selected) {
      call(onTabSelectionRejected, { selectedScreenKey: now.selected, provenance: now.provenance, rejectedScreenKey: asked, rejectedBaseProvenance: wanted.baseProvenance, rejectionReason: 'stale' })
    } else if (asked !== now.selected) show(asked, 'programmatic-js')
  }, [asked, wanted?.baseProvenance])
  useLayoutEffect(() => {
    // The one in front is gone.
    if (all.length && !all.some(one => one.key === now.selected)) show(all[0].key, 'implicit')
  })

  const isHidden = !!tabBarHidden, selected = items.find(one => one.key === now.selected), isSearching = glass && selected?.isSearch && field ? now.before ?? items.find(one => !one.isSearch)?.key : undefined
  const hasAccessory = glass && !!given.bottomAccessory && !given.bottomAccessoryHidden && !isHidden
  useLayoutEffect(() => {
    const place = () => {
      const isInline = window.innerWidth > window.innerHeight, page = insetsOf(view.current)
      const height = isHidden ? undefined : ownBar ? ownBar.height : glass ? (page.bottom ? side : 12) + (isInline ? 48 : size) + (hasAccessory ? 48 + gap : 0) : (isInline ? 32 : size) + page.bottom
      for (const { key, element } of latest.current.all) {
        setSafe(element, { bottom: height })
        const isOn = key === now.selected
        element.style.visibility = isOn ? '' : 'hidden'
        element.inert = !isOn
      }
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  })

  // The bar makes room while one scrolls down, and has nothing behind it at the end.
  useEffect(() => {
    const element = all.find(one => one.key === now.selected)?.element
    if (!element) return
    const last = new WeakMap(), behavior = given.tabBarMinimizeBehavior
    const look = scroller => setAtEnd(!scroller || scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 2)
    const scrolled = ({ target }) => {
      if (!isScroller(target) || target.clientHeight < element.clientHeight / 3) return
      look(target)
      const before = last.get(target) ?? 0, { scrollTop: at } = target, way = at - before
      if (Math.abs(way) < 6) return
      last.set(target, at)
      if (behavior === 'onScrollDown' && glass) setSmall(way > 0 && at > 10 && at < target.scrollHeight - target.clientHeight)
      if (behavior === 'onScrollUp' && glass) setSmall(way < 0)
    }
    element.addEventListener('scroll', scrolled, true)
    const timer = setTimeout(() => look(first(element)), 50)
    return () => { clearTimeout(timer); element.removeEventListener('scroll', scrolled, true) }
  }, [now.selected, all.length, given.tabBarMinimizeBehavior])

  const host = useMemo(() => ({ add: screen => { screens.set(screen.key, screen); again(); return () => { if (screens.get(screen.key) === screen) screens.delete(screen.key); inFront(screen, false); again() } }, changed: again, setField }), [])
  const look = colorScheme === 'light' ? 'mw' : colorScheme === 'dark' ? 'mw dark' : undefined
  return (
    <View style={[{ flex: 1, direction: direction === 'inherit' ? undefined : direction }, style, nativeContainerStyle]}>
      <div ref={view} className="rns-tabs">
        <HostContext.Provider value={host}>{children}</HostContext.Provider>
        {ownBar ? ownBar.draw({ selected: now.selected, onPick: pick, isHidden }) : <TabBar {...{ items, selected: now.selected, isHidden, isSmall: small, isSearching, isAtEnd, look }} tint={given.tabBarTintColor} accessory={hasAccessory ? given.bottomAccessory : undefined} onPick={pick} onGrow={() => setSmall(false)} />}
      </div>
    </View>
  )
}

function Tab({ children, style, ...props }) {
  const host = useContext(HostContext), view = useRef(null), key = props.screenKey ?? props.tabKey, isSearch = itemOf(props).isSearch, [screen] = useState(() => new Screen())
  const adjusts = (props.ios?.overrideScrollViewContentInsetAdjustmentBehavior ?? props.overrideScrollViewContentInsetAdjustmentBehavior) !== false
  useLayoutEffect(() => {
    const isNew = ['title', 'badgeValue', 'isFocused', 'icon', 'selectedIcon', 'ios', 'standardAppearance', 'systemItem'].some(name => JSON.stringify(props[name]) !== JSON.stringify(screen.props[name]))
    screen.props = { ...props, screenOrientation: props.orientation === 'inherit' ? undefined : props.orientation }
    if (isNew && screen.element) host.changed()
  })
  useLayoutEffect(() => { Object.assign(screen, { key, element: view.current }); return host.add(screen) }, [key])
  const inside = useMemo(() => ({ isSearch, setField: host.setField }), [isSearch])
  const { backgroundColor } = StyleSheet.flatten(style) ?? {}
  return <div ref={view} role="tabpanel" id={props.nativeID} data-testid={props.testID} data-scrolls={adjusts ? 'automatic' : undefined} className="rns-tab" style={{ backgroundColor: cssColor(backgroundColor) }}><InTabs.Provider value={inside}>{children}</InTabs.Provider></div>
}

export const Tabs = { Host, Screen: Tab }
export const BottomTabs = Host
export const BottomTabsScreen = Tab
export const BottomTabsAccessory = ({ children }) => children
