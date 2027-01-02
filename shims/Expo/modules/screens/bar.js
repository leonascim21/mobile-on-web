// The bar at the top of a screen, as UINavigationBar: the button back, titles, buttons and a search field.
import { Children, Fragment, isValidElement, useContext, useEffect, useImperativeHandle, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cssColor, useLook } from '../../kit/style'
import { glass } from '../../made-for'
import { isRTL } from '../../react-native/inside/direction'
import { Image, View } from '../../react-native'
import { Icon as Symbol } from '../../symbols'
import { InTabs, InScreen } from './contexts'
import { Icon } from './icon'
import { insetsOf, onInsets, setSafe, unsetSafe } from './insets'
import { useMenu } from './menu'
import { call } from './screen'
import { font } from './style'

const rows = glass ? { upright: 54, sheet: 70, sideways: 54 } : { upright: 44, sheet: 56, sideways: 32 }
const large = 52, search = glass ? 56 : 52

const Part = ({ children, style }) => <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>
const kind = name => Object.assign(props => <Part {...props} />, { kind: name })
export const ScreenStackHeaderLeftView = kind('left')
export const ScreenStackHeaderCenterView = kind('center')
export const ScreenStackHeaderRightView = kind('right')
export const ScreenStackHeaderBackButtonImage = Object.assign(() => null, { kind: 'back' })
export const ScreenStackHeaderSearchBarView = Object.assign(({ children }) => children, { kind: 'searchBar' })
export const ScreenStackHeaderSubview = ({ type: _, ...props }) => <Part {...props} />

const all = children => Children.toArray(children).flatMap(one => (isValidElement(one) && one.type === Fragment ? all(one.props.children) : [one]))
const plain = key => Number(/\d+$/.exec(key ?? '')?.[0] ?? -1)
/** The app's own views and the system's buttons for one side, in the order they are seen. */
function itemsOf(views, buttons = [], isRight) {
  const own = views.map((view, at) => ({ view, index: buttons.length || views.length > 1 ? plain(view.key) : at }))
  const list = [...own, ...buttons.map((item, at) => ({ ...item, index: item.index ?? at }))].sort((one, other) => one.index - other.index)
  return isRight ? list.reverse() : list
}

const raw = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').get
/** How far something is scrolled, less than 0 while it is pulled down. React Native's own number starts below the bars. */
function scrolledBy(node) {
  if (!node?.isConnected) return 0
  const by = raw.call(node)
  return by || !(node.scrollTop < 0) ? by : Math.min(0, node.scrollTop + Math.max(0, ...[...node.children].map(one => parseFloat(one.style.marginTop) || 0)))
}

const shiny = glass ? ' mw-glass' : ''

function BarButton({ item, tint }) {
  const [menu, open] = useMenu(item.menu && { title: item.menu.title, items: item.menu.items }), button = useRef(null)
  const { title, icon, titleStyle, disabled, variant, width, badge } = item, color = cssColor(item.tintColor) ?? tint, isSolid = glass && variant === 'prominent'
  return (
    <>
      <div ref={button} role="button" data-testid={item.testID} aria-label={item.accessibilityLabel ?? title} className={`rns-item${icon ? '' : ' text'}`}
        style={{ color: disabled ? 'var(--label3)' : isSolid ? '#fff' : color, pointerEvents: disabled ? 'none' : undefined, width, fontWeight: variant === 'done' || variant === 'prominent' ? 600 : undefined, ...icon ? undefined : { ...titleStyle, fontFamily: font(titleStyle?.fontFamily), color: cssColor(titleStyle?.color) ?? (isSolid ? '#fff' : color) } }}
        onClick={() => (item.menu ? open(button.current) : item.onPress?.())}>
        {item.selected ? <span style={{ position: 'absolute', inset: 4, borderRadius: 99, background: 'var(--fill2)' }} /> : null}
        {icon ? <Icon icon={icon} size={17} box={28} weight={glass ? 'medium' : undefined} color={isSolid ? '#fff' : color} /> : title}
        {badge ? <span className="rns-badge" style={{ ...badge.style, backgroundColor: cssColor(badge.style?.backgroundColor), color: cssColor(badge.style?.color) }}>{badge.value}</span> : null}
      </div>
      {menu}
    </>
  )
}

/** Since iOS 26 the buttons of a side are on glass, those next to each other on the same. */
function Side({ items, tint, before }) {
  if (!glass) return <>{before}{items.map((item, at) => (item.view ? <Fragment key={at}>{item.view}</Fragment> : item.type === 'spacing' ? <div key={at} style={{ width: item.spacing }} /> : <BarButton key={at} item={item} tint={tint} />))}</>
  const groups = []
  for (const item of items) {
    if (item.type === 'spacing') { groups.push({ space: item.spacing }); continue }
    const isBare = item.hidesSharedBackground || item.view?.props.hidesSharedBackground, isAlone = isBare || item.sharesBackground === false || item.variant === 'prominent', last = groups.at(-1)
    if (last?.items && !isAlone && !last.isAlone) last.items.push(item)
    else groups.push({ items: [item], isBare, isAlone })
  }
  return (
    <>
      {before}
      {groups.map(({ items, space, isBare }, at) => {
        if (!items) return <div key={at} style={{ width: space }} />
        const [first] = items, isRound = items.length === 1 && first.icon && !first.width, isSolid = first.variant === 'prominent'
        return (
          <div key={at} className={`rns-group${isBare ? '' : shiny}${isRound ? ' round' : ''}${isSolid ? ' tinted' : ''}`} style={isSolid ? { '--tintColor': cssColor(first.tintColor) ?? tint } : undefined}>
            {items.map((item, at) => (item.view ? <Fragment key={at}>{item.view}</Fragment> : <BarButton key={at} item={item} tint={item.variant === 'done' ? tint : glass && !item.tintColor ? 'var(--barText)' : tint} />))}
          </div>
        )
      })}
    </>
  )
}

const chevron = <svg width="12" height="21" viewBox="0 0 12 21" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10.2 1.8 1.8 10.5l8.4 8.7" /></svg>

const types = { text: 'text', phone: 'tel', number: 'decimal', email: 'email' }
/** What `SearchBar` has to say, drawn in the bar or below the screen. */
function SearchField({ props, tint, screen }) {
  const input = useRef(null), cancel = useRef(null), [text, setText] = useState(''), [isOn, setOn] = useState(false), [wide, setWide] = useState(0)
  const change = (value, tell = true) => { setText(value); if (tell) call(props.onChangeText, { text: value, eventCount: 0 }) }
  const stop = () => { change('', text !== ''); input.current.blur(); setOn(false); screen?.search?.(false); call(props.onCancelButtonPress) }
  useImperativeHandle(props.ref, () => ({
    focus: () => input.current.focus(), blur: () => input.current.blur(), clearText: () => change(''), setText: value => change(value, false), toggleCancelButton: setOn, cancelSearch: stop,
  }))
  // Only once it is on the page, which it isn't yet when it is made.
  useLayoutEffect(() => { if (isOn) setWide(glass ? 44 : cancel.current.scrollWidth) }, [isOn, props.cancelButtonText])
  useEffect(() => { if (props.autoFocus) input.current.focus() }, [])
  const color = cssColor(props.tintColor) ?? tint
  return (
    <form role="search" style={{ display: 'contents' }} onSubmit={event => { event.preventDefault(); input.current.blur(); call(props.onSearchButtonPress, { text }) }}>
      <div className={`rns-field${shiny}`} style={{ background: cssColor(props.barTintColor) }} onClick={() => input.current.focus()}>
        <Symbol name="magnifyingglass" size={17} style={{ opacity: 0.9 }} />
        <input ref={input} type="search" inputMode={types[props.inputType]} enterKeyHint="search" autoCapitalize={props.autoCapitalize === 'systemDefault' ? undefined : props.autoCapitalize} autoComplete="off" autoCorrect="off" spellCheck={false}
          placeholder={props.placeholder ?? 'Search'} value={text} style={{ color: cssColor(props.textColor), caretColor: color }} onChange={event => change(event.target.value)}
          onFocus={() => { setOn(true); screen?.search?.(true); call(props.onFocus) }} onBlur={() => { if (!text && !glass) { setOn(false); screen?.search?.(false) } call(props.onBlur) }} />
        {text && isOn ? <Symbol name="xmark.circle.fill" size={17} style={{ opacity: 0.6 }} onMouseDown={event => event.preventDefault()} onClick={() => change('')} /> : null}
      </div>
      <div ref={cancel} role="button" aria-label="Cancel" className={`rns-cancel${isOn ? ' on' : ''}`} style={{ width: isOn ? wide : 0, marginLeft: isOn || !glass ? 0 : -10, color: glass ? 'var(--label)' : color, overflow: glass && isOn ? 'visible' : undefined }} onMouseDown={event => event.preventDefault()} onClick={stop}>
        {glass ? <div className={`rns-group round${shiny}`}><Symbol name="xmark" size={17} weight="medium" /></div> : <span style={{ paddingLeft: 12 }}>{props.cancelButtonText ?? 'Cancel'}</span>}
      </div>
    </form>
  )
}
export const SearchBar = () => null

export function ScreenStackHeaderConfig(given) {
  // One that is presented is in no stack, and has no bar but that of a stack in it.
  const screen = useContext(InScreen), config = screen?.isPresented ? { ...given, hidden: true } : given, tabs = useContext(InTabs), look = useLook()
  const [, again] = useReducer(count => count + 1, 0), parts = useRef({}).current, mark = useRef(null), [isSearching, setSearching] = useState(false)
  const stack = screen?.stack, below = stack?.below(screen), host = screen?.barHost
  const children = all(config.children), pick = type => children.filter(one => one.type === type || (one.type === ScreenStackHeaderSubview && (one.props.type ?? 'left') === type.kind))
  const [center] = pick(ScreenStackHeaderCenterView), [image] = pick(ScreenStackHeaderBackButtonImage), searchBar = pick(ScreenStackHeaderSearchBarView)[0]?.props.children
  // Until React 19 a ref isn't among the props.
  const field = searchBar && { ...searchBar.props, ref: searchBar.props.ref ?? searchBar.ref }
  const left = itemsOf(pick(ScreenStackHeaderLeftView), config.headerLeftBarButtonItems), right = itemsOf(pick(ScreenStackHeaderRightView), config.headerRightBarButtonItems, true)
  const hasBack = !!below && !config.hideBackButton && (!left.length || config.backButtonInCustomView)
  const isLarge = !!config.largeTitle && !config.hidden, tint = cssColor(config.color) ?? 'var(--blue)', style = config.experimental_userInterfaceStyle
  const color = cssColor(config.titleColor) ?? 'var(--label)'
  // Since iOS 26 a search field is at the bottom, where a thumb gets to it, unless tabs are there.
  const isAtBottom = glass && field && field.allowToolbarIntegration !== false && field.placement !== 'stacked' && (!tabs || tabs.isSearch)
  const isStacked = field && !isAtBottom

  useLayoutEffect(() => stack?.listen(again), [stack])
  useLayoutEffect(() => {
    if (!screen) return
    screen.header = config
    return () => { screen.header = null }
  })

  // A bar that goes or comes while its screen is there slides, if it is told to.
  const isHidden = !!config.hidden, [was, setWas] = useState(isHidden), [slide, setSlide] = useState()
  if (was !== isHidden) { setWas(isHidden); setSlide(config.animatesHiding ? (isHidden ? 'out' : 'in') : undefined) }
  useEffect(() => {
    if (!slide) return
    const timer = setTimeout(() => setSlide(undefined), 300)
    return () => clearTimeout(timer)
  }, [slide])

  const isInTab = isAtBottom && !!tabs && !config.hidden
  useLayoutEffect(() => {
    if (!isInTab) return
    tabs.setField(true)
    return () => tabs.setField(undefined)
  }, [isInTab])

  const footed = room => (isAtBottom || screen.hasToolbar ? room.bottom + (glass ? 54 : 49) : undefined)
  // Where everything is, from the room above it and how far the screen is scrolled.
  const place = () => {
    if (!screen?.content) return
    const { content } = screen, bar = screen.bar, room = insetsOf(screen.element)
    content.style.transition = slide ? 'top .3s' : ''
    if (config.hidden) {
      content.style.top = ''
      unsetSafe(content)
      if (screen.hasToolbar) setSafe(content, { bottom: footed(room) })
      report(0)
      return
    }
    if (config.testID) host.dataset.testid = config.testID
    const isSideways = window.innerWidth > window.innerHeight, top = glass || room.top <= 50 ? room.top : room.top - 5.33
    const row = isSideways ? rows.sideways : room.top === 0 && screen.element.closest('.rns-sheet') ? rows.sheet : rows.upright
    const by = scrolledBy(bar.scroller), scrolled = Math.max(0, by), hides = isStacked && field.hideWhenScrolling !== false && !isSearching
    const rowNow = isSearching && isStacked ? 0 : row, largeAll = isLarge && !isSideways && !isSearching ? large : 0, searchAll = isStacked ? search : 0
    const searchNow = hides ? Math.max(0, searchAll - scrolled) : searchAll, shift = Math.min(largeAll, Math.max(0, scrolled - (searchAll - searchNow)))
    const height = top + rowNow + largeAll + searchAll, now = top + rowNow + largeAll - shift + searchNow, isOver = config.translucent || isLarge
    if (parts.row) Object.assign(parts.row.style, { top: `${top}px`, left: `${room.left}px`, right: `${room.right}px`, height: `${row}px`, opacity: rowNow ? '' : 0, pointerEvents: rowNow ? '' : 'none' })
    if (parts.largeBox) { Object.assign(parts.largeBox.style, { left: `${room.left}px`, right: `${room.right}px`, top: `${top + row - Math.min(0, by)}px`, display: largeAll ? '' : 'none' }); parts.large.style.translate = `0 ${-shift}px`; parts.large.style.scale = by < 0 ? 1 + Math.min(0.1, -by / 1000) : '' }
    if (parts.search) Object.assign(parts.search.style, { left: `${room.left}px`, right: `${room.right}px`, top: `${now - searchNow - Math.min(0, by)}px`, height: `${searchNow}px`, opacity: searchAll ? Math.max(0, (searchNow / searchAll - 0.4) / 0.6) : '' })
    host.style.height = `${now}px`
    if (parts.fades) parts.fades.style.opacity = !largeAll || shift > 36 ? 1 : 0
    const isEdge = scrolled <= (largeAll ? largeAll + searchAll - searchNow : 0)
    if (parts.edge) parts.edge.style.opacity = scrolled > 1 ? 1 : 0
    if (parts.backdrop) {
      const own = largeAll && isEdge && shift < largeAll && config.largeTitleBackgroundColor != null
      parts.backdrop.style.backgroundColor = cssColor(own ? config.largeTitleBackgroundColor : config.backgroundColor) ?? ''
      if (parts.line) parts.line.style.display = config.hideShadow || (largeAll && isEdge && shift < largeAll && config.largeTitleHideShadow) ? 'none' : ''
    }
    content.style.top = isOver ? '' : `${height}px`
    setSafe(content, { top: isOver ? height : 0, bottom: footed(room) })
    report(now)
  }
  const report = height => {
    if (screen.headerHeight === height) return
    screen.headerHeight = height
    for (const listener of screen.heights) listener(height)
    screen.say('onHeaderHeightChange', { headerHeight: height })
  }

  useLayoutEffect(() => {
    if (!screen) return
    // React only gives a screen its own elements after what is in it.
    const content = screen.content ??= mark.current.closest('.rns-content')
    screen.element ??= mark.current.closest('.rns-screen')
    const bar = screen.bar = { ...moves(parts), element: host, scroller: screen.scroller }
    screen.search = on => { if (isStacked && field.hideNavigationBar !== false) setSearching(on) }
    screen.place = place
    place()
    const scrolls = event => {
      const { target } = event
      if (target.scrollHeight <= target.clientHeight + 1 || !content.contains(target) || target.clientHeight < content.clientHeight / 3) return
      if (bar.scroller?.isConnected && bar.scroller !== target && bar.scroller.contains(target)) return
      bar.scroller = screen.scroller = target
      place()
    }
    // A large title is either there or not once scrolling is over.
    const ends = ({ target }) => {
      if (target !== bar.scroller || !isLarge || config.hidden) return
      const at = scrolledBy(target), to = top => Element.prototype.scrollTo.call(target, { top, behavior: 'smooth' }), before = isStacked && field.hideWhenScrolling !== false ? search : 0
      if (at > before && at < before + large) to(at - before < large / 2 ? before : before + large)
      else if (at > 0 && at < before) to(at < before / 2 ? 0 : before)
    }
    content.addEventListener('scroll', scrolls, true)
    content.addEventListener('scrollend', ends, true)
    const stop = onInsets(place)
    return () => { content.removeEventListener('scroll', scrolls, true); content.removeEventListener('scrollend', ends, true); stop() }
  })

  if (!screen) return null
  const shown = {
    fontFamily: font(config.titleFontFamily), fontSize: config.titleFontSize, fontWeight: config.titleFontWeight, letterSpacing: config.titleLetterSpacing, color,
  }
  const bigger = {
    fontFamily: font(config.largeTitleFontFamily ?? config.titleFontFamily), fontSize: config.largeTitleFontSize, fontWeight: config.largeTitleFontWeight, letterSpacing: config.largeTitleLetterSpacing, color: cssColor(config.largeTitleColor) ?? color,
  }
  const title = below?.header?.title, mode = config.backTitleVisible === false ? 'minimal' : config.backButtonDisplayMode ?? 'default'
  // Glass buttons only have a word if the app gives one.
  const label = mode === 'minimal' ? '' : mode === 'generic' ? (glass ? '' : 'Back') : config.backTitle?.trim() ? config.backTitle : config.backTitle !== undefined || glass ? '' : title && title.length > 18 ? 'Back' : title || 'Back'
  const back = hasBack ? (
    <div role="button" aria-label={config.backAccessibilityLabel ?? 'Back'} data-testid={config.backTestID} data-part ref={node => { parts.back = node }} className={glass ? `rns-group${label ? '' : ' round'}${shiny}` : undefined} style={{ '--tintColor': glass && !config.color ? 'var(--barText)' : tint }} onClick={() => (config.onBackPress ? config.onBackPress() : stack.goBack())}>
      <div className="rns-back" style={glass && label ? { padding: '0 14px' } : undefined}>
        {config.backIcon ? <Icon icon={config.backIcon} size={17} box={24} weight="medium" color={tint} /> : image ? <Image source={image.props.source} resizeMode="contain" style={{ width: 24, height: 24, tintColor: tint }} /> : <span style={{ marginInlineStart: glass ? -2 : 0, display: 'flex', transform: `scale(${glass ? 0.86 : 1})${isRTL() ? ' scaleX(-1)' : ''}` }}>{chevron}</span>}
        {label ? <span data-part ref={node => { parts.label = node }} className="rns-text" style={{ fontFamily: font(config.backTitleFontFamily), fontSize: config.backTitleFontSize }}>{label}</span> : null}
      </div>
    </div>
  ) : null
  if (!back) parts.back = parts.label = null
  const found = isAtBottom ? <div className={look} style={{ display: 'flex', flex: 1, minWidth: 0, alignItems: 'center', gap: 10, '--tintColor': tint }}><SearchField props={field} tint={tint} screen={screen} /></div> : null
  const look26 = /^(?:light|dark)$/.test(style) ? (style === 'dark' ? 'mw dark' : 'mw') : look, background = cssColor(config.backgroundColor)
  const blur = config.blurEffect && config.blurEffect !== 'none' ? (/UltraThin/.test(config.blurEffect) ? 'ultraThin' : /Thin/.test(config.blurEffect) ? 'thin' : /Thick/.test(config.blurEffect) ? 'thick' : /Chrome/.test(config.blurEffect) ? 'bar' : 'regular') : undefined
  const isDarkBlur = /dark$/i.test(config.blurEffect ?? ''), isLightBlur = /light$/i.test(config.blurEffect ?? '')
  return (
    <>
      <i ref={mark} hidden style={{ display: 'none' }} />
      {createPortal(config.hidden && slide !== 'out' ? null : (
        <div className={`${look26}${slide ? ` rns-${slide}` : ''}`} style={{ position: 'absolute', inset: 0, '--tintColor': tint, '--barText': 'var(--label)', color, direction: config.direction }}>
          <div data-part ref={node => { parts.backdrop = node }} className={`rns-backdrop${blur ? ` mw-${blur}` : ''}${isDarkBlur ? ' dark' : isLightBlur ? ' light' : ''}`}>{config.backgroundView}{glass && !config.shadowColor ? null : <div ref={node => { parts.line = node }} className="rns-hairline" style={{ background: cssColor(config.shadowColor) }} />}</div>
          {glass && !blur && (!background || background === 'transparent' || config.translucent) ? <div ref={node => { parts.edge = node }} className="rns-edge" /> : null}
          <div ref={node => { parts.row = node }} className="rns-row">
            <div className="rns-side" data-part ref={node => { parts.left = node }}><Side items={left} tint={tint} before={back} /></div>
            <div className="rns-title" data-part ref={node => { parts.title = node }}><div ref={node => { parts.fades = node }} className="rns-fades" style={{ display: 'flex', minWidth: 0, alignItems: 'center' }}>{center ?? <span className="rns-text" style={shown}>{config.title}</span>}</div></div>
            <div className="rns-side right" data-part ref={node => { parts.right = node }}><Side items={right} tint={tint} /></div>
          </div>
          {isLarge ? <div ref={node => { parts.largeBox = node }} className="rns-large"><div data-part ref={node => { parts.large = node }} style={bigger}>{config.title}</div></div> : null}
          {isStacked ? <div ref={node => { parts.search = node }} className="rns-search"><SearchField props={field} tint={tint} screen={screen} /></div> : null}
        </div>
      ), host)}
      {isAtBottom && !config.hidden ? createPortal(screen.searchHost ? found : (
        <div className={`${look26} rns-foot`} style={{ bottom: isInTab ? 23 : insetsOf(screen.element).bottom ? 28 : 16 }}><div className={`rns-toolbar${isInTab ? ' tabbed' : ''}`}>{found}</div></div>
      ), screen.searchHost ?? screen.footHost) : null}
    </>
  )
}

/** The one below a screen, with the search field of its header if that is at the bottom as well. */
export function Toolbar({ items, screen }) {
  const look = useLook(), slot = <div key="search" ref={node => { screen.searchHost = node }} className="rns-slot" />, tint = 'var(--blue)'
  useLayoutEffect(() => {
    screen.hasToolbar = true
    screen.place?.()
    screen.stack?.tell()
    return () => { screen.hasToolbar = false; screen.place?.(); screen.stack?.tell() }
  }, [screen])
  // Between those that take all the room there is.
  const parts = [[]]
  for (const item of items) {
    if (item.type === 'space' || item.type === 'searchBar') parts.push(item, [])
    else parts.at(-1).push(item)
  }
  const { bottom } = insetsOf(screen.element)
  return (
    <div className={`${look} rns-foot`} style={glass ? { bottom: bottom ? 28 : 16 } : { height: 49 + bottom, paddingBottom: bottom, boxSizing: 'border-box' }}>
      {glass ? null : <div className="rns-backdrop mw-bar"><div className="rns-hairline" style={{ top: 0, bottom: 'auto' }} /></div>}
      <div className="rns-toolbar" style={{ '--tintColor': tint, '--barText': 'var(--label)' }}>
        {parts.map((part, at) => (Array.isArray(part) ? part.length ? <Side key={at} items={part} tint={tint} /> : null : part.type === 'searchBar' ? slot : <div key={at} style={{ flex: 1 }} />))}
        {items.some(item => item.type === 'searchBar') ? null : slot}
      </div>
    </div>
  )
}

/** How what is in the bar changes while one screen goes to another. `part` is how much of the upper one is there. */
function moves(parts) {
  const put = (node, x, opacity, more = '') => { if (node) { node.style.transform = `${x ? `translateX(${x}px)` : ''}${more}`; node.style.opacity = opacity } }
  const middle = node => { if (!node) return; const { left, width } = node.getBoundingClientRect(); return left + width / 2 }
  let way
  const measure = (own, other, width) => {
    // At the very start or end nothing of the way shows, and React may not have drawn the button back yet.
    const title = middle(other.title?.querySelector('.rns-text') ?? other.title), label = middle(own.label)
    return title !== undefined && label !== undefined ? title - label : width * 0.3
  }
  return {
    enter(part, width, sign, { parts: other }) {
      if (!way && part > 0) way = measure(parts, other, width)
      const left = 1 - part
      put(parts.title, sign * left * width * (glass ? 0.18 : 0.5), part)
      put(parts.label, left * (way ?? 0), part)
      put(parts.back, 0, other.back ? 1 : part, glass && !other.back ? ` scale(${0.5 + part * 0.5})` : '')
      put(parts.left, 0, parts.back ? 1 : part)
      put(parts.right, 0, part)
      put(parts.large, sign * left * width, part > 0 ? 1 : 0)
      put(parts.backdrop, 0, part)
      if (parts.search) parts.search.style.opacity = part
    },
    leave(part, width, sign, { parts: other }) {
      if (!way && part > 0 && part < 1) way = measure(other, parts, width)
      const left = Math.max(0, 1 - part * 1.6)
      put(parts.title, -sign * part * (glass ? width * 0.18 : way ?? width * 0.3), left)
      put(parts.label, -sign * part * 60, left)
      put(parts.back, 0, other.back ? 0 : left)
      put(parts.left, 0, parts.back ? 1 : left)
      put(parts.right, 0, left)
      put(parts.large, -sign * part * width * 0.3, left)
      if (parts.search) parts.search.style.opacity = left
    },
    rest() {
      way = undefined
      for (const node of Object.values(parts)) if (node?.dataset.part !== undefined) node.style.transform = node.style.opacity = ''
    },
    parts,
  }
}
