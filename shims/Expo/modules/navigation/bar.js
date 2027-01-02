// The top bar of a screen in a stack, from react-native-navigation's options.
import { useContext, useEffect, useRef, useState } from 'react'
import { cssColor } from '../../kit/style'
import { glass } from '../../made-for'
import { Image, View } from '../../react-native'
import { ScreenStackHeaderBackButtonImage, ScreenStackHeaderCenterView, ScreenStackHeaderConfig, ScreenStackHeaderLeftView, ScreenStackHeaderRightView, ScreenStackHeaderSearchBarView, SearchBar } from '../react-native-screens'
import { InScreen } from '../screens/contexts'
import { Icon } from '../screens/icon'
import { font } from '../screens/style'
import { groundOf, iconOf, isClear, paint, Surface } from './surface'

const system = {
  add: 'plus', edit: 'Edit', done: 'Done', cancel: 'Cancel', save: 'Save', undo: 'Undo', redo: 'Redo', close: 'xmark', search: 'magnifyingglass', refresh: 'arrow.clockwise', trash: 'trash', compose: 'square.and.pencil', reply: 'arrowshape.turn.up.left', action: 'square.and.arrow.up',
  organize: 'folder', bookmarks: 'book', camera: 'camera', play: 'play.fill', pause: 'pause.fill', rewind: 'backward.fill', fastForward: 'forward.fill', stop: 'xmark',
}
const center = { alignItems: 'center', justifyContent: 'center' }

/** A button of one side, or a view of the app's in its place. */
function buttonOf(button, { side, at, press, colors }) {
  const isOff = button.enabled === false, color = paint((isOff ? button.disabledColor ?? colors.disabled : undefined) ?? button.color ?? colors.color), behind = paint(button.backgroundColor ?? colors.background)
  const Part = side === 'left' ? ScreenStackHeaderLeftView : ScreenStackHeaderRightView, key = `${button.id}-${at}`, isBare = button.hideSharedBackground !== false
  if (button.component) return { view: <Part key={key} hidesSharedBackground={isBare}><View style={[center, glass && { minWidth: 44, height: 44 }]} testID={button.testID}><Surface name={button.component.name} componentId={button.component.componentId} /></View></Part> }
  const icon = iconOf({ icon: button.icon, symbol: button.sfSymbol, color: button.disableIconTint ? undefined : color }), inset = button.iconInsets, { iconBackground: plate } = button
  if (icon && (plate || inset || behind != null)) {
    const size = { width: plate?.width ?? (plate ? 34 : undefined), height: plate?.height ?? (plate ? 34 : undefined) }, own = { backgroundColor: cssColor(paint(isOff ? plate?.disabledColor ?? plate?.color : plate?.color) ?? behind), borderRadius: plate?.cornerRadius ?? (behind != null ? 99 : 0) }
    return { view: (
      <Part key={key} hidesSharedBackground={isBare}>
        <div role="button" aria-label={button.accessibilityLabel ?? button.text} data-testid={button.testID} className="rns-item" style={{ padding: '0 5px', pointerEvents: isOff ? 'none' : undefined }} onClick={press}>
          <View style={[center, size, own, inset && { paddingTop: inset.top, paddingLeft: inset.left, paddingBottom: inset.bottom, paddingRight: inset.right }]}><Icon icon={icon} size={17} box={28} color={color} /></View>
        </div>
      </Part>
    ) }
  }
  const known = !icon && !button.text ? system[button.systemItem] : undefined, isWord = /^[A-Z]/.test(known ?? '')
  return { item: {
    type: 'button', index: at, icon: icon ?? (known && !isWord ? { type: 'sfSymbol', name: known } : undefined), title: isWord ? known : button.text, tintColor: color, disabled: isOff, testID: button.testID, accessibilityLabel: button.accessibilityLabel, onPress: press,
    variant: known === 'Done' || known === 'Save' ? 'done' : undefined, hidesSharedBackground: button.hideSharedBackground === true, titleStyle: { fontFamily: button.fontFamily, fontSize: button.fontSize, fontWeight: button.fontWeight },
  } }
}

/** Whether what is in a screen goes on below the bar. */
export const isOver = ({ drawBehind, background }) => !!(drawBehind || background?.translucent)

export function Bar({ native, stack, node, isScrolledAway }) {
  const { topBar = {} } = native.resolved(node), { title = {}, subtitle, largeTitle = {}, backButton = {}, background = {}, searchBar } = topBar, search = useRef(null)
  // Who asks for the height of the bar gets it from there.
  node.screen = useContext(InScreen)
  const sideOf = side => [topBar[`${side}Buttons`] ?? []].flat().map((button, at) => {
    if (!button.id) console.error(`A button of a top bar needs an id${button.text ? `: ${button.text}` : '.'}`)
    return buttonOf(button, { side, at, press: () => native.pressed(node, button.id), colors: { color: topBar[`${side}ButtonColor`], disabled: topBar[`${side}ButtonDisabledColor`], background: topBar[`${side}ButtonBackgroundColor`] } })
  })
  const left = sideOf('left'), right = sideOf('right'), pick = (all, name) => all.map(one => one[name]).filter(Boolean)
  const text = { fontFamily: font(title.fontFamily), fontSize: title.fontSize, fontWeight: title.fontWeight, color: cssColor(paint(title.color)) }, isLarge = !!largeTitle.visible
  const color = paint(background.color), hasComponent = !!background.component, isBlurred = !glass && (background.blur || (background.translucent && color == null)), backColor = paint(backButton.color)
  const isHidden = topBar.visible === false || isScrolledAway
  // It can be asked to start with the keyboard open.
  useEffect(() => { if (searchBar?.visible && searchBar.focus) search.current?.focus() }, [searchBar?.visible, searchBar?.focus])
  const query = useRef({ text: '', isFocused: false }).current
  const tell = change => { Object.assign(query, change); native.emit('RNN.SearchBarUpdated', { componentId: node.id, ...query }) }
  return (
    <ScreenStackHeaderConfig
      hidden={isHidden} animatesHiding={topBar.animate !== false} translucent={isOver(topBar)} testID={topBar.testID} title={title.text}
      titleColor={paint(title.color)} titleFontFamily={title.fontFamily} titleFontSize={title.fontSize} titleFontWeight={title.fontWeight}
      largeTitle={isLarge} largeTitleColor={paint(largeTitle.color)} largeTitleFontFamily={largeTitle.fontFamily} largeTitleFontSize={largeTitle.fontSize} largeTitleFontWeight={largeTitle.fontWeight}
      backgroundColor={hasComponent ? 'transparent' : color ?? (background.translucent || background.blur ? undefined : groundOf(node))} blurEffect={isBlurred ? 'systemChromeMaterial' : undefined}
      hideShadow={!!topBar.noBorder || isClear(color)} shadowColor={paint(topBar.borderColor)} experimental_userInterfaceStyle={topBar.barStyle === 'black' ? 'dark' : undefined}
      backgroundView={hasComponent ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}><Surface name={background.component.name} componentId={background.component.componentId} /></View> : undefined}
      color={backColor} hideBackButton={backButton.visible === false} backTitle={backButton.title} backButtonDisplayMode={backButton.showTitle === false ? 'minimal' : backButton.displayMode} backTitleFontFamily={backButton.fontFamily} backTitleFontSize={backButton.fontSize}
      backTestID={backButton.testID} backAccessibilityLabel={backButton.accessibilityLabel} backIcon={iconOf({ symbol: backButton.sfSymbol })} onBackPress={() => native.back(stack)}
      headerLeftBarButtonItems={pick(left, 'item')} headerRightBarButtonItems={pick(right, 'item')}>
      {backButton.icon ? <ScreenStackHeaderBackButtonImage key="back" source={backButton.icon} /> : null}
      {pick(left, 'view')}
      {title.component ? (
        <ScreenStackHeaderCenterView key="title" style={title.component.alignment === 'fill' ? { width: '100vw', height: 44, flexShrink: 1, alignItems: 'stretch' } : undefined}>
          <View style={title.component.alignment === 'fill' ? { flex: 1 } : undefined}><Surface name={title.component.name} componentId={title.component.componentId} /></View>
        </ScreenStackHeaderCenterView>
      ) : subtitle?.text && !isLarge ? (
        <ScreenStackHeaderCenterView key="title" style={{ flexDirection: 'column', flexShrink: 1 }}>
          <span className="rns-text" style={{ ...text, maxWidth: '100%' }}>{title.text}</span>
          <span style={{ fontFamily: font(subtitle.fontFamily), fontSize: subtitle.fontSize ?? 12, fontWeight: subtitle.fontWeight, lineHeight: '15px', color: cssColor(paint(subtitle.color)) ?? 'var(--label)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{subtitle.text}</span>
        </ScreenStackHeaderCenterView>
      ) : null}
      {pick(right, 'view')}
      {searchBar?.visible ? (
        <ScreenStackHeaderSearchBarView key="search">
          <SearchBar ref={search} placeholder={searchBar.placeholder ?? ''} cancelButtonText={searchBar.cancelText} tintColor={paint(searchBar.tintColor)} barTintColor={paint(searchBar.backgroundColor)} hideWhenScrolling={!!searchBar.hideOnScroll} hideNavigationBar={searchBar.hideTopBarOnFocus !== false} placement={searchBar.placement === 'integrated' ? undefined : 'stacked'}
            onFocus={() => tell({ isFocused: true })} onBlur={() => tell({ isFocused: false })} onChangeText={({ nativeEvent }) => tell({ text: nativeEvent.text })} onCancelButtonPress={() => native.emit('RNN.SearchBarCancelPressed', { componentId: node.id, componentName: node.name })} />
        </ScreenStackHeaderSearchBarView>
      ) : null}
    </ScreenStackHeaderConfig>
  )
}

/** Has a bar go while what is below it is scrolled down, and come back on the way up. Returns what to listen with. */
export function useScrolledAway(isOn) {
  const [isAway, setAway] = useState(false), last = useRef(0)
  const scrolled = ({ target }) => {
    const { scrollTop: at } = target, way = at - last.current
    if (Math.abs(way) < 12) return
    last.current = at
    setAway(way > 0 && at > 30)
  }
  return [isOn && isAway, isOn ? scrolled : undefined]
}
