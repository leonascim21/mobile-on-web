// The rarer views of SwiftUI: tabs, navigation, grids and what an empty screen shows.
import { useContext, createContext, useLayoutEffect, useRef, useState } from 'react'
import { css, inset } from '../../kit/style'
import { byPage, useMouseScroll } from '../../kit/drag'
import { usePresence } from '../../kit/popup'
import { Icon } from '../../symbols'
import { glass } from '../../made-for'
import { Press, stack, Words } from './basics'
import { placed } from './layout'
import { Search } from './lists'
import { Env, useEnv, view } from './modifiers'
import { Place, SlotScope, SlotView, useSlots } from './slots'

css(`
.ui-pages{display:flex;overflow:auto hidden;scroll-snap-type:x mandatory;height:100%}
.ui-pages>div{flex:0 0 100%;scroll-snap-align:start;min-width:0}
.ui-dots{position:absolute;left:0;right:0;bottom:12px;display:flex;justify-content:center;pointer-events:none}
.ui-dots span{display:flex;gap:9px;padding:8px 10px;border-radius:12px}
.ui-dots i{width:8px;height:8px;border-radius:4px;background:var(--label3);transition:background .2s}
.ui-dots i.on{background:var(--label)}
.ui-tabs{position:absolute;z-index:5;display:flex;${glass ? `left:50%;transform:translateX(-50%);bottom:max(${inset('bottom')} - 10px,12px);border-radius:31px!important;padding:4px` : `left:0;right:0;bottom:0;padding-bottom:${inset('bottom')};border-top:.5px solid var(--separator)`}}
.mw .ui-tabs button{${glass ? 'width:min(88px,22vw);height:54px;border-radius:27px' : 'flex:1;height:49px'};display:grid;place-content:center;justify-items:center;gap:3px;text-align:center;font-size:10px;line-height:12px;font-weight:${glass ? 600 : 500};color:${glass ? 'var(--label)' : 'var(--label2)'}}
.mw .ui-tabs button[aria-selected=true]{color:var(--tint);${glass ? 'background:var(--fill3)' : ''}}
.ui-screen{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--background);transition:transform .45s cubic-bezier(.32,.72,0,1)}
.ui-screen:has(.ui-list:not(.plain,.inset,.sidebar,.bare)){background:var(--grouped)}
.ui-bar{position:relative;z-index:3;flex:none;display:flex;align-items:center;gap:8px;min-height:${glass ? 54 : 44}px;padding:0 16px;padding-top:var(--ui-top,0px)}
.ui-bar>b{position:absolute;left:80px;right:80px;text-align:center;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ui-bar>span{flex:1}
.ui-large{padding:2px 16px 8px;font-size:34px;line-height:41px;font-weight:700}
.mw .ui-bar .ui-round{min-width:44px;height:44px;border-radius:22px;padding:0 ${glass ? 12 : 0}px;display:flex;align-items:center;justify-content:center;gap:6px;color:${glass ? 'var(--label)' : 'var(--tint)'}}
.ui-empty{display:grid;justify-items:center;text-align:center;padding:24px 32px;max-width:100%}
`)

// These take all the room across.
export const LazyVStackView = stack('v', 'x'), LazyHStackView = stack('h', 'y')

export const Tab = view(({ value, label, systemImage, children }) => <SlotView name="tab" extraProps={{ value, label, systemImage }}>{children}</SlotView>, { open: true })
function Pages({ box, ...rest }) {
  useMouseScroll(box, true, byPage(box))
  return <div ref={box} className="ui-pages" {...rest} />
}
export const TabView = view(({ selection, defaultSelection, onSelectionChange, children, env }) => {
  const slots = useSlots(), [own, setOwn] = useState(selection ?? defaultSelection), last = useRef(selection), pages = useRef(), isPaged = env.tabStyle?.type === 'page', tabs = slots.all('tab').map(one => one.extraProps)
  if (last.current !== selection) { last.current = selection; if (selection !== undefined) setOwn(selection) }
  const now = own ?? tabs[0]?.value, index = Math.max(tabs.findIndex(one => one.value === now), 0), choose = value => { if (value === now) return; setOwn(value); onSelectionChange?.({ nativeEvent: { selection: value } }) }
  useLayoutEffect(() => { const box = pages.current; if (box && Math.abs(box.scrollLeft - index * box.clientWidth) > 2) box.scrollTo({ left: index * box.clientWidth, behavior: box.dataset.ready ? 'smooth' : 'auto' }); if (box) box.dataset.ready = '1' }, [index, tabs.length])
  const timer = useRef(), scrolled = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { const box = pages.current; if (box) { const at = tabs[Math.round(box.scrollLeft / box.clientWidth)]; if (at) choose(at.value) } }, 90) }
  const content = (one, style) => <div data-root="" data-u="z" style={style}>{one.children}</div>, dots = (env.indexStyle?.backgroundDisplayMode ?? 'never') === 'always'
  return (
    <SlotScope slots={slots}>{children}
      <div data-u="l" data-g="xy" style={{ minHeight: 0 }}>
        <Env.Provider value={{ ...env, tabStyle: undefined }}>
          {isPaged ? <Pages box={pages} onScroll={scrolled}><Place slots={slots} name="tab" each={one => content(one)} /></Pages>
            : <Place slots={slots} name="tab" each={one => content(one, { position: 'absolute', inset: 0, visibility: one.extraProps.value === now ? undefined : 'hidden', '--ui-bottom': '83px' })} />}
        </Env.Provider>
        {isPaged ? (env.tabStyle.indexDisplayMode === 'never' || (tabs.length < 2 && env.tabStyle.indexDisplayMode !== 'always') ? null : <div className="ui-dots"><span className={dots ? 'mw-thin' : ''}>{tabs.map(one => <i key={one.value} className={one.value === now ? 'on' : ''} />)}</span></div>)
          : <div role="tablist" className={`ui-tabs ${glass ? 'mw-glass' : 'mw-bar'}`}>{tabs.map(one => <button type="button" role="tab" key={one.value} aria-selected={one.value === now} onClick={() => choose(one.value)}><Icon name={one.systemImage} size={one.label ? 20 : 24} weight="medium" />{one.label}</button>)}</div>}
      </div>
    </SlotScope>
  )
})

const Stack = createContext()
const group = placement => (['cancellationAction', 'navigation', 'topBarLeading'].includes(placement) ? 'leading' : ['bottomBar', 'status'].includes(placement) ? 'bottom' : placement === 'principal' ? 'middle' : placement === 'keyboard' || placement === 'largeTitle' ? '' : 'trailing')
function Items({ slots, place }) {
  const env = useEnv(), own = { ...env, row: false, given: undefined, buttonStyle: 'plain', labelStyle: 'iconOnly' }
  return slots ? <Env.Provider value={own}><Place slots={slots} name="item" with={own} each={one => (group(one.extraProps?.placement) === place ? <div data-root="" data-u="h" className={glass && place !== 'middle' ? 'ui-round mw-glass' : 'ui-round'}>{one.children}</div> : null)} /></Env.Provider> : null
}
function Screen({ children, back, depth, isIn }) {
  const [said, setSaid] = useState({}), env = useEnv(), up = useRef(Object.assign(next => setSaid(now => (Object.entries(next).every(([name, one]) => now[name] === one || (name !== 'toolbar' && JSON.stringify(now[name]) === JSON.stringify(one) && now[name].eventListener === one.eventListener)) ? now : { ...now, ...next })), { hasSearch: true }))
  const title = said.navigationTitle?.title, mode = said.navigationBarTitleDisplayMode?.displayMode ?? said.toolbarTitleDisplayMode?.mode ?? 'automatic', isLarge = title && (mode === 'large' || mode === 'inlineLarge' || (mode === 'automatic' && !depth)), hasBar = title || back || said.toolbar
  return (
    <div className="ui-screen" style={{ zIndex: depth, transform: isIn ? 'none' : 'translateX(100%)' }}>
      {hasBar ? <div className="ui-bar">{back ? <button type="button" aria-label="Back" className={`ui-round ${glass ? 'mw-glass' : ''}`} onClick={back}><Icon name="chevron.left" size={glass ? 19 : 20} weight="semibold" />{glass ? null : 'Back'}</button> : null}<Items slots={said.toolbar} place="leading" /><span />{isLarge ? null : <b>{title}</b>}<Items slots={said.toolbar} place="middle" /><Items slots={said.toolbar} place="trailing" /></div> : null}
      {isLarge ? <div className="ui-large">{title}</div> : null}
      {said.searchable ? <div style={{ padding: '4px 16px 8px' }}><Search {...said.searchable} /></div> : null}
      <div data-root="" data-u="z" style={{ flex: 1, minHeight: 0, ...(hasBar && { '--ui-top': '0px' }) }}><Env.Provider value={{ ...env, up: up.current, row: false, given: undefined }}>{children}</Env.Provider></div>
      <div style={{ position: 'absolute', bottom: 24, left: 16, right: 16, display: 'flex', justifyContent: 'space-between' }}><Items slots={said.toolbar} place="bottom" /></div>
    </div>
  )
}
function Pushed({ isOpen, ...rest }) {
  const [isThere, isIn] = usePresence(isOpen, 450)
  return isThere ? <Screen {...rest} isIn={isIn} /> : null
}
export const NavigationStackView = view(({ path, onPathChange, children }) => {
  const slots = useSlots(), [own, setOwn] = useState(path ?? []), now = path ?? own, go = next => { setOwn(next); onPathChange?.({ nativeEvent: { path: next } }) }
  return (
    <SlotScope slots={slots}>
      <Stack.Provider value={value => go([...now, value])}>
        <div data-u="l" data-g="xy" style={{ overflow: 'hidden', marginBlock: 'calc(-1*var(--ui-top)) calc(-1*var(--ui-bottom))' }}>
          <Screen depth={0} isIn>{children}</Screen>
          <Place slots={slots} name="destination" each={one => { const at = now.indexOf(one.extraProps.value); return <Pushed isOpen={at >= 0} depth={Math.max(at, 0) + 1} back={() => go(now.slice(0, Math.max(at, 0)))}>{one.children}</Pushed> }} />
        </div>
      </Stack.Provider>
    </SlotScope>
  )
})
export const NavigationLinkView = view(({ value, children, env }) => {
  const push = useContext(Stack), inner = env.inRow ? <><div data-u="h" data-g="x" style={{ justifyContent: 'flex-start' }}><Env.Provider value={{ ...env, inButton: false, asRow: true }}>{children}</Env.Provider></div><Icon name="chevron.right" size={14} weight="semibold" color="var(--label3)" /></> : children
  return <Press onPress={() => push?.(value)} style={env.inRow ? { color: 'inherit' } : undefined}>{inner}</Press>
})
export const ToolbarView = view(({ children, env }) => {
  const slots = useSlots()
  useLayoutEffect(() => { env.up?.({ toolbar: slots }) }, [])
  return <SlotScope slots={slots}>{children}<div hidden><SlotContent slots={slots} /></div></SlotScope>
})
/** The items are in a part of their own, which has to be there for them. */
const SlotContent = ({ slots }) => <SlotScope slots={slots}>{slots.all('content').map((one, index) => <div key={index}>{one.children}</div>)}</SlotScope>

const columns = ['sidebar', 'content', 'detail']
/** On a phone only one column is there at a time. */
export const NavigationSplitViewView = view(({ preferredCompactColumn, onPreferredCompactColumnChange, children }) => {
  const slots = useSlots(), there = columns.filter(name => slots.has(name)), [own, setOwn] = useState(), now = preferredCompactColumn ?? own ?? there[0], index = Math.max(there.indexOf(now), 0)
  const go = column => { setOwn(column); onPreferredCompactColumnChange?.({ nativeEvent: { column } }) }
  return <SlotScope slots={slots}>{children}<div data-u="l" data-g="xy" style={{ overflow: 'hidden' }}>{there.map((name, at) => <Screen key={name} depth={at} isIn={at <= index} back={at ? () => go(there[at - 1]) : undefined}><Place slots={slots} name={name} /></Screen>)}</div></SlotScope>
})

export const GridView = view(({ alignment, verticalSpacing = 8, horizontalSpacing = 8, children }) => <div data-u="l" style={{ display: 'table', borderSpacing: `${horizontalSpacing}px ${verticalSpacing}px`, margin: `${-verticalSpacing}px ${-horizontalSpacing}px` }}><Grid.Provider value={alignment}>{children}</Grid.Provider></div>)
const Grid = createContext()
export const GridRowView = view(({ children }) => {
  const [y, x] = placed(useContext(Grid)).split(' '), vertical = { start: 'top', end: 'bottom' }[y] ?? 'middle'
  return <div className="ui-gridrow" style={{ display: 'table-row', '--x': x, '--y': vertical }}>{children}</div>
})
css('.ui-gridrow>[data-u],.ui-gridrow>[data-u=c]>[data-u]{display:table-cell;vertical-align:var(--y);text-align:var(--x)}.ui-gridrow>[data-u=c]{display:contents}')

export const ContentUnavailableView = view(({ title, systemImage, description, children }) => {
  const slots = useSlots()
  return (
    <SlotScope slots={slots}>{children}
      <div data-u="l" data-g="xy" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="ui-empty">
          {systemImage ? <div style={{ color: 'var(--label2)', marginBottom: 16 }}><Icon name={systemImage} size={48} /></div> : null}
          {title ? <Words style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700 }}>{title}</Words> : null}
          {description ? <Words style={{ fontSize: 15, lineHeight: '20px', color: 'var(--label2)', marginTop: 3 }}>{description}</Words> : null}
          {slots.has('actions') ? <div data-root="" data-u="v" style={{ marginTop: 16 }}><Place slots={slots} name="actions" /></div> : null}
        </div>
      </div>
    </SlotScope>
  )
})
/** It is for phones that fold. On others the first is over the second. */
export const ArrangementViewView = view(({ children }) => {
  const slots = useSlots()
  return <SlotScope slots={slots}>{children}<div data-u="v" style={{ gap: 0 }}><div data-u="z" data-g="xy"><Place slots={slots} name="primary" /></div>{slots.has('secondary') ? <div data-u="z" data-g="xy"><Place slots={slots} name="secondary" /></div> : null}</div></SlotScope>
})
