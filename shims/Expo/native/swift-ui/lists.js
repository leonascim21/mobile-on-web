// Lists and forms: every view in one is a row, and what belongs together is a card.
import { Children, createContext, isValidElement, useContext, useEffect, useImperativeHandle, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { Spinner } from '../../kit/controls'
import { byPage, drag, useMouseScroll } from '../../kit/drag'
import { MenuGap, MenuHead } from '../../kit/popup'
import { css, cssColor, ease, range } from '../../kit/style'
import { Icon } from '../../symbols'
import { glass } from '../../made-for'
import { LabelRow, Pair, Words } from './basics'
import { Env, rows, useEnv, view } from './modifiers'
import { Parts, Place, SlotScope, useSlots } from './slots'
import { refreshed, shared, useShared } from './state'

const [radius, height] = glass ? [26, 52] : [10, 44], pad = 11
css(`
.ui-scroll{overflow:auto;min-width:0;min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.ui-scroll[data-edge*=t]{margin-top:calc(-1*var(--ui-top));padding-top:var(--ui-top)}
.ui-scroll[data-edge*=b]{margin-bottom:calc(-1*var(--ui-bottom));padding-bottom:var(--ui-bottom)}
.ui-list{display:block;width:100%;background:var(--grouped);text-align:start;--card:var(--grouped2);--side:16px}
.ui-list.plain,.ui-list.sidebar{background:var(--background);--card:transparent;--side:0px}
.ui-list.inset{background:var(--background);--card:var(--background)}
.ui-list.grouped{--side:0px}
.ui-list.bare{background:none}
.ui-list>.ui-body{padding:${glass ? 20 : 35}px var(--side) 35px}
.ui-list.plain>.ui-body{padding-top:0}
.ui-list>.ui-body:has(>.ui-section:first-child>.ui-head){padding-top:${glass ? 10 : 17}px}
.ui-section+.ui-section,.ui-section+.ui-row,.ui-row+.ui-section{margin-top:var(--apart,${glass ? 24 : 35}px)}
.ui-section+.ui-section:has(>.ui-head),.ui-row+.ui-section:has(>.ui-head){margin-top:var(--apart,${glass ? 27 : 24}px)}
.plain .ui-section.ui-section{margin-top:0}
.ui-head{display:flex;align-items:center;padding:0 16px ${glass ? 10 : 7}px;color:var(--label2);${glass ? 'font-weight:600' : 'font-size:13px;line-height:16px;text-transform:uppercase'}}
.ui-head.big{font-size:20px;line-height:25px;font-weight:700;color:var(--label);text-transform:none}
.plain .ui-head{position:sticky;top:0;z-index:2;padding:${glass ? '12px 16px 8px' : '6px 16px'};font-size:17px;line-height:22px;font-weight:600;text-transform:none;color:var(--label2);background:${glass ? 'var(--background)' : 'var(--background2)'}}
.ui-foot{padding:8px 16px 0;font-size:13px;line-height:18px;color:var(--label2)}
.ui-row{position:relative;overflow:hidden;background:var(--card)}
.ui-row>.ui-line{position:relative;display:flex;align-items:center;justify-content:flex-start;min-height:${height}px;padding:${pad}px 16px;touch-action:pan-y;gap:8px}
.ui-list:not(.plain,.grouped,.sidebar) .ui-row:not(.ui-row+.ui-row){border-top-left-radius:${radius}px;border-top-right-radius:${radius}px}
.ui-list:not(.plain,.grouped,.sidebar) .ui-row:not(:has(+.ui-row)){border-bottom-left-radius:${radius}px;border-bottom-right-radius:${radius}px}
.ui-list.spaced .ui-row{border-radius:${radius}px!important;margin-top:var(--between)}
.ui-row+.ui-row::before,.plain .ui-row::after{content:"";position:absolute;z-index:1;top:0;left:var(--lead,16px);right:${glass ? 16 : 0}px;height:.5px;background:var(--line,var(--separator))}
.plain .ui-row::after{top:auto;bottom:0}.plain .ui-row+.ui-row::before{display:none}
.ui-row:has(.ui-lead)+.ui-row,.plain .ui-row:has(.ui-lead){--lead:58px}
.ui-row.noabove::before,.ui-row:has(+.noabove)::after,.ui-row.nobelow+.ui-row::before,.ui-row.nobelow::after,.ui-list.spaced .ui-row::before{display:none}
.mw .ui-row .ui-button.ui-whole{max-width:none;justify-content:flex-start;text-align:start;margin:-${pad}px -16px;padding:${pad}px 16px;border-radius:0;min-height:${height}px;align-self:stretch}
.mw .ui-row .ui-button.ui-whole:active:not(:disabled){opacity:1;background:var(--fill3)}
.ui-row [data-u=s]{min-height:0}
.ui-acts{position:absolute;top:0;bottom:0;display:flex;align-items:center;${glass ? 'gap:8px;padding:0 8px' : ''}}
.mw .ui-swipe{height:100%;min-width:74px;padding:0 12px;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;font-size:15px}
${glass ? '.mw .ui-swipe{height:44px;min-width:58px;border-radius:22px}' : ''}
.ui-grip{flex:none;color:var(--label3);touch-action:none;padding:8px 0 8px 8px;cursor:grab}
.ui-spin{display:grid;place-items:center;overflow:hidden;transition:height .25s}
`)

const List = createContext({}), Each = createContext(), Swipes = createContext()

/** One row. It can be swiped for what its view has for that, and be deleted and moved if what it comes from can. */
rows.Row = function Row({ children, background, separator, separatorTint, insets, badge, tag, bare }) {
  const { isEditing, chosen, choose } = useContext(List), each = useContext(Each), env = useEnv(), row = useRef(), [swipes, setSwipes] = useState(), [pulled, setPulled] = useState(0), [isHeld, setHeld] = useState(false)
  const [, again] = useReducer(one => one + 1, 0)
  useLayoutEffect(() => { if (!swipes) return; swipes.views.add(again); again(); return () => swipes.views.delete(again) }, [swipes])
  const canDelete = each?.onDelete && !env.noDelete, canMove = each?.onMove && !env.noMove
  const given = swipes?.all('actions') ?? [], actions = { leading: given.filter(one => one.extraProps?.edge === 'leading'), trailing: given.filter(one => one.extraProps?.edge !== 'leading') }
  const hasTrailing = actions.trailing.length || (canDelete && !isEditing), canSwipe = !!(actions.leading.length || hasTrailing), sides = { leading: useRef(), trailing: useRef() }
  const wide = side => sides[side].current?.scrollWidth ?? 0
  const down = event => {
    if (!canSwipe || event.target.closest('.mw-slider,.mw-switch,.mw-stepper,input,textarea,.ui-acts,.mw-segments')) return
    const from = pulled, target = event.target
    let isMine = false
    drag(event, {
      move: (x, y) => {
        if (!isMine && (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y))) return
        if (!isMine) { isMine = true; setHeld(true) }
        const next = from + x
        setPulled(next > 0 && !actions.leading.length ? next / 6 : next < 0 && !hasTrailing ? next / 6 : next)
      },
      end: (x, y, speed) => {
        setHeld(false)
        if (!isMine) { if (from) setPulled(0); return }
        const block = click => { click.stopPropagation(); click.preventDefault() }
        target.addEventListener('click', block, { capture: true, once: true })
        setTimeout(() => target.removeEventListener('click', block, { capture: true }))
        const at = from + x + speed.x * 100, side = at > 0 ? 'leading' : 'trailing', full = row.current.offsetWidth * 0.6, allowed = side === 'trailing' && canDelete && !actions.trailing.length ? true : actions[side][0]?.extraProps?.allowsFullSwipe !== false
        if (!wide(side)) return setPulled(0)
        if (Math.abs(from + x) > full && allowed) { setPulled(0); const all = sides[side].current.querySelectorAll('.ui-swipe'); all[side === 'trailing' ? all.length - 1 : 0]?.click() } else setPulled(Math.abs(at) > wide(side) / 2 ? Math.sign(at) * wide(side) : 0)
      },
    })
  }
  const move = event => {
    event.stopPropagation()
    const own = row.current, all = [...own.parentElement.querySelectorAll(`.ui-row[data-each="${each.id}"]`)], boxes = all.map(one => one.getBoundingClientRect()), at = all.indexOf(own)
    let to = at
    own.style.zIndex = 5
    drag(event, {
      move: (x, y) => {
        own.style.transform = `translateY(${y}px)`
        const middle = boxes[at].top + boxes[at].height / 2 + y
        to = range(boxes.filter((box, index) => index !== at && box.top + box.height / 2 < middle).length, 0, all.length - 1)
        all.forEach((one, index) => { if (one !== own) Object.assign(one.style, { transition: 'transform .2s', transform: index > at && index <= to ? `translateY(${-boxes[at].height}px)` : index < at && index >= to ? `translateY(${boxes[at].height}px)` : '' }) })
      },
      end: () => { for (const one of all) Object.assign(one.style, { transition: '', transform: '', zIndex: '' }); if (to !== at) each.onMove(at, to) },
    })
  }
  const remove = () => { setPulled(0); each.onDelete(each.index) }, none = separator?.visibility === 'hidden', edges = separator?.edges ?? 'all', value = tag?.tag, isChosen = chosen?.includes(value)
  const canChoose = isEditing && chosen && value !== undefined
  const group = (side, parts) => <div ref={sides[side]} className="ui-acts" style={{ [side === 'leading' ? 'left' : 'right']: 0 }}>{parts}</div>
  const closer = { ...env, place: 'swipe', row: false, given: undefined }
  return (
    <div ref={row} className={`ui-row ${none && edges !== 'bottom' ? 'noabove' : ''} ${none && edges !== 'top' ? 'nobelow' : ''}`} data-each={each?.id} style={{ ...(background && { '--card': cssColor(background.color, true) }), ...(separatorTint?.color && { '--line': cssColor(separatorTint.color, true) }) }}>
      {pulled ? <>
        {pulled > 0 && actions.leading.length ? group('leading', actions.leading.map((one, index) => <Env.Provider key={index} value={closer}><div style={{ display: 'contents' }} onClick={() => setPulled(0)}>{one.children}</div></Env.Provider>)) : null}
        {pulled < 0 && hasTrailing ? group('trailing', actions.trailing.length ? actions.trailing.map((one, index) => <Env.Provider key={index} value={closer}><div style={{ display: 'contents' }} onClick={() => setPulled(0)}>{one.children}</div></Env.Provider>) : <button type="button" className="ui-swipe" style={{ background: 'var(--red)' }} onClick={remove}>{glass ? <Icon name="trash" size={19} /> : 'Delete'}</button>) : null}
      </> : null}
      <Swipes.Provider value={setSwipes}>
        <div className="ui-line" data-root="" data-u="h" onPointerDown={canSwipe ? down : undefined} onClick={canChoose ? () => choose(value) : undefined} style={{ ...(insets && { padding: `${insets.top ?? pad}px ${insets.trailing ?? 16}px ${insets.bottom ?? pad}px ${insets.leading ?? 16}px` }), ...(bare && { padding: 0 }), transform: pulled ? `translateX(${pulled}px)` : undefined, transition: isHeld ? 'none' : `transform .35s ${ease}`, background: isChosen && isEditing ? 'var(--fill3)' : undefined }}>
          {canChoose ? <div data-u="l" style={{ flex: 'none', marginRight: 6 }}><Icon name={isChosen ? 'checkmark.circle.fill' : 'circle'} size={22} color={isChosen ? 'var(--tint)' : 'var(--label3)'} /></div> : isEditing && canDelete ? <button type="button" data-u="l" aria-label="Delete" onClick={() => setPulled(pulled ? 0 : -74)} style={{ flex: 'none', marginRight: 6, color: 'var(--red)' }}><Icon name="minus.circle.fill" size={22} /></button> : null}
          {children}
          {badge?.value ? <div data-u="l" style={{ marginLeft: 'auto', flex: 'none', color: 'var(--label2)' }}>{badge.value}</div> : null}
          {isEditing && canMove ? <div data-u="l" className="ui-grip" aria-label="Reorder" style={{ marginLeft: 'auto' }} onPointerDown={move}><Icon name="line.3.horizontal" size={17} /></div> : null}
        </div>
      </Swipes.Provider>
    </div>
  )
}

// A part of its own, to be inside of the row that is made around it.
export const SwipeActionsView = view(({ children }) => <Swiped>{children}</Swiped>)
function Swiped({ children }) {
  const slots = useSlots(), set = useContext(Swipes)
  useLayoutEffect(() => { set?.(slots); return () => set?.() }, [])
  return <SlotScope slots={slots}>{children}</SlotScope>
}

const phases = { idle: 'idle', moving: 'interacting' }
/** What modifiers say about something that scrolls, and hear from it. */
export function useScroll(modifiers, ref, across) {
  const has = type => modifiers.find(one => one?.$type === type), position = has('scrollPosition'), at = useShared(position?.id), last = useRef(), told = useRef(at)
  const geometry = () => { const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = ref.current; return { contentOffsetX: scrollLeft, contentOffsetY: scrollTop, containerWidth: clientWidth, containerHeight: clientHeight, contentWidth: scrollWidth, contentHeight: scrollHeight } }
  useLayoutEffect(() => {
    if (at == null || at === last.current) return
    last.current = at
    ref.current.querySelector(`[data-id="${CSS.escape(at)}"]`)?.scrollIntoView({ block: /^bottom/.test(position.anchor) ? 'end' : position.anchor === 'center' ? 'center' : 'start', inline: 'start', behavior: 'smooth' })
  }, [at])
  useLayoutEffect(() => {
    const first = has('defaultScrollAnchor')?.anchor
    if (/^bottom/.test(first)) ref.current.scrollTop = 1e7
    if (/railing$/.test(first)) ref.current.scrollLeft = 1e7
  }, [])
  const timer = useRef(), phase = useRef('idle')
  useEffect(() => () => clearTimeout(timer.current), [])
  const change = has('onScrollGeometryChange'), phased = has('onScrollPhaseChange'), target = has('scrollTargetBehavior')
  useMouseScroll(ref, across, !target ? undefined : target.behavior === 'paging' ? byPage(ref) : rest => {
    const parts = [...ref.current.querySelectorAll('[data-root]>[data-u]>*,[data-root]>[data-u=c]>*>*')].map(one => (across ? one.offsetLeft : one.offsetTop))
    return parts.length ? parts.reduce((best, one) => (Math.abs(one - rest) < Math.abs(best - rest) ? one : best)) : rest
  })
  const enter = next => { if (phase.current !== next) { phase.current = next; phased?.eventListener?.({ phase: phases[next], geometry: geometry() }) } }
  return {
    style: target ? { scrollSnapType: `${across ? 'x' : 'y'} mandatory` } : undefined, snaps: !!target,
    onScroll: change || phased || position ? () => {
      const now = change && geometry()
      if (change?.workletCallback) shared(change.workletCallback)?.run(now)
      else change?.eventListener?.(now)
      enter('moving')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        enter('idle')
        if (!position) return
        const box = ref.current.getBoundingClientRect(), next = [...ref.current.querySelectorAll('[data-id]')].find(one => { const own = (one.firstElementChild ?? one).getBoundingClientRect(); return across ? own.right > box.left + 1 : own.bottom > box.top + 1 })?.dataset.id
        if (next === undefined) return
        if (next !== last.current) { last.current = next; shared(position.id)?.setValue({ value: next }) }
        if (next !== told.current) { told.current = next; position.eventListener?.({ id: next }) }
      }, 120)
    } : undefined,
  }
}

/** Pulling down at the top asks for new content, for what has `refreshable`. */
export function useRefresh(modifiers, ref) {
  const ask = modifiers.find(one => one?.$type === 'refreshable')?.eventListener, [room, setRoom] = useState(0), isBusy = useRef(false), latest = useRef(ask), start = useRef()
  latest.current = ask
  useEffect(() => {
    const element = ref.current
    if (!ask || !element) return
    const go = async () => { isBusy.current = true; setRoom(60); await refreshed(id => latest.current(id)); isBusy.current = false; setRoom(0) }
    const down = event => { start.current = element.scrollTop <= 0 && !isBusy.current ? event.clientY : undefined }
    const touch = event => { if (start.current !== undefined && element.scrollTop <= 0) setRoom(range((event.touches[0].clientY - start.current) / 2.5, 0, 90)) }
    const up = event => { if (start.current === undefined) return; const far = (event.changedTouches?.[0] ?? event).clientY - start.current; start.current = undefined; if (isBusy.current) return; if (far > 150 && element.scrollTop <= 0) go(); else setRoom(0) }
    const move = event => { if (event.pointerType === 'mouse' && event.buttons && start.current !== undefined && element.scrollTop <= 0 && !isBusy.current) setRoom(range((event.clientY - start.current) / 2.5, 0, 90)) }
    const all = [['pointerdown', down], ['touchmove', touch], ['pointermove', move], ['touchend', up], ['mouseup', up]]
    for (const [name, listener] of all) element.addEventListener(name, listener, { passive: true })
    return () => { for (const [name, listener] of all) element.removeEventListener(name, listener) }
  }, [!!ask])
  return ask ? <div className="ui-spin" style={{ height: room, opacity: range(room / 50, 0, 1) }}><Spinner size={28} color="var(--label2)" /></div> : null
}

const kinds = { automatic: 'insetGrouped', insetGrouped: 'insetGrouped', grouped: 'grouped', plain: 'plain', inset: 'inset', sidebar: 'sidebar' }
const list = isForm => view(({ children, listStyle, selection, onSelectionChange, onDeleteItem, onMoveItem, moveEnabled, deleteEnabled, selectEnabled, editModeEnabled, scrollEnabled = true, modifiers, env }) => {
  const ref = useRef(), scroll = useScroll(modifiers, ref), refresh = useRefresh(modifiers, ref), search = modifiers.find(one => one?.$type === 'searchable'), isEditing = env.editMode === 'active' || !!editModeEnabled
  const [own, setOwn] = useState(selection ?? []), chosen = selection ?? own, kind = isForm ? 'insetGrouped' : kinds[env.listStyle ?? listStyle] ?? 'insetGrouped'
  const choose = value => { const next = chosen.includes(value) ? chosen.filter(one => one !== value) : [...chosen, value]; setOwn(next); onSelectionChange?.({ nativeEvent: { selection: next } }) }
  // Until SDK 54 the list itself deleted and moved, and its rows were known by their place.
  const isOld = deleteEnabled || moveEnabled || selectEnabled, body = isOld ? <Items items={children} isTagged={selectEnabled} onDelete={deleteEnabled ? index => onDeleteItem?.({ nativeEvent: { index } }) : undefined} onMove={moveEnabled ? (from, to) => onMoveItem?.({ nativeEvent: { from, to: to > from ? to + 1 : to } }) : undefined} /> : children
  return (
    <div ref={ref} data-u="l" data-g="xy" className={`ui-scroll ui-list ${kind} ${env.rowSpacing ? 'spaced' : ''} ${env.scrollBackground === 'hidden' ? 'bare' : ''}`} style={{ ...scroll.style, ...(env.rowSpacing && { '--between': `${env.rowSpacing}px` }), ...(env.sectionSpacing !== undefined && { '--apart': `${env.sectionSpacing}px` }), ...((!scrollEnabled || env.noScroll) && { overflow: 'hidden' }) }} onScroll={scroll.onScroll}>
      {refresh}
      {search && !env.up?.hasSearch ? <div style={{ padding: '10px 16px 0' }}><Search {...search} /></div> : null}
      <div className="ui-body"><List.Provider value={{ isEditing, chosen: selection || onSelectionChange || selectEnabled ? chosen : undefined, choose }}><Env.Provider value={{ ...env, inRow: false, row: true, inList: true, listStyle: undefined, pickerPlace: 'row', given: undefined }}>{body}</Env.Provider></List.Provider></div>
    </div>
  )
})
export const ListView = list(false), FormView = list(true)

/** The field that looks through a list or a screen. */
export function Search({ text, prompt = 'Search', eventListener }) {
  const state = shared(text), value = useShared(text) ?? '', set = next => { state?.setValue({ value: next }); eventListener?.({ text: next }) }
  return (
    <label className={glass ? 'mw-glass' : ''} style={{ display: 'flex', alignItems: 'center', gap: 6, height: glass ? 44 : 36, padding: glass ? '0 14px' : '0 8px', borderRadius: glass ? 22 : 10, ...(!glass && { background: 'var(--fill3)' }) }}>
      <Icon name="magnifyingglass" size={17} color="var(--label2)" />
      <input type="text" className="ui-field" inputMode="search" enterKeyHint="search" placeholder={prompt} value={value} onChange={event => set(event.target.value)} style={{ flex: 1 }} />
      {value ? <button type="button" aria-label="Clear text" onClick={event => { event.preventDefault(); set('') }}><Icon name="xmark.circle.fill" size={17} color="var(--label2)" /></button> : null}
    </label>
  )
}

let lists = 0
function Items({ items, onDelete, onMove, isTagged }) {
  const [id] = useState(() => ++lists), env = useEnv(), all = Children.toArray(items)
  return all.map((item, index) => {
    const own = <Each.Provider key={item.key ?? index} value={{ id, index, onDelete, onMove }}>{item}</Each.Provider>
    return isTagged && isValidElement(item) ? <Env.Provider key={item.key ?? index} value={{ ...env, given: [{ $type: 'tag', tag: index }, ...env.given ?? []] }}>{own}</Env.Provider> : own
  })
}
const deletes = ({ deleteEnabled, onDelete, revision }) => (deleteEnabled ? index => onDelete?.({ nativeEvent: { indices: [index], revision } }) : undefined)
// SwiftUI counts where something goes before it is taken away.
const moves = ({ moveEnabled, onMove, revision }) => (moveEnabled ? (from, to) => onMove?.({ nativeEvent: { sourceIndices: [from], destination: to > from ? to + 1 : to, revision } }) : undefined)
export const ListForEachView = view(({ children, ...props }) => <Items items={children} onDelete={deletes(props)} onMove={moves(props)} />, { open: true })

const Window = createContext()
/** Long lists only have the rows around those that are seen. */
export const DataListForEachView = view(({ children, itemKeys = [], revision, estimatedItemSize = 64, axis, onWindowChange, env, ...props }) => {
  const count = itemKeys.length, above = useRef(), sizes = useRef(estimatedItemSize), [shown, setShown] = useState([0, Math.min(count, 30) - 1]), isAcross = axis === 'horizontal', isAll = count <= 60
  const [first, last] = isAll ? [0, count - 1] : [range(shown[0], 0, Math.max(count - 1, 0)), Math.min(shown[1], count - 1)], latest = useRef(onWindowChange)
  latest.current = onWindowChange
  useLayoutEffect(() => { latest.current?.({ nativeEvent: { first, last, revision } }) }, [first, last, revision])
  useEffect(() => {
    if (isAll) return
    const scroll = above.current.closest('.ui-scroll')
    if (!scroll) return
    const look = () => {
      const box = scroll.getBoundingClientRect(), from = above.current.getBoundingClientRect(), size = sizes.current, start = isAcross ? box.left - from.left : box.top - from.top, room = isAcross ? box.width : box.height
      const all = [...above.current.parentElement.children].filter(one => one.matches('.ui-row,[data-u]:not([data-gap])')), one = all.length > 1 ? (isAcross ? all.at(-1).getBoundingClientRect().right - all[0].getBoundingClientRect().left : all.at(-1).getBoundingClientRect().bottom - all[0].getBoundingClientRect().top) / all.length : size
      if (one > 1) sizes.current = one
      const next = [Math.max(Math.floor(start / sizes.current) - 8, 0), Math.min(Math.ceil((start + room) / sizes.current) + 8, count - 1)]
      setShown(now => (Math.abs(now[0] - next[0]) < 4 && Math.abs(now[1] - next[1]) < 4 ? now : next))
    }
    look()
    scroll.addEventListener('scroll', look, { passive: true })
    return () => scroll.removeEventListener('scroll', look)
  }, [count, isAll])
  return <Window.Provider value={{ onDelete: deletes({ ...props, revision }), onMove: moves({ ...props, revision }), above, sizes, count, isAcross, isAll }}>{children}</Window.Provider>
}, { open: true })
export function DataListForEachPoolView({ children }) {
  const { onDelete, onMove, above, sizes, count, isAcross, isAll } = useContext(Window), [id] = useState(() => ++lists), items = [...Children.toArray(children)].sort((a, b) => a.props.index - b.props.index)
  const gap = (rows, ref) => <div key={ref ? 'above' : 'below'} ref={ref} data-gap="" data-u="l" style={{ flex: 'none', [isAcross ? 'width' : 'height']: Math.max(rows * sizes.current, 0) }} />
  const all = items.map(item => <Each.Provider key={item.key} value={{ id, index: item.props.index, onDelete, onMove }}>{item}</Each.Provider>)
  return isAll ? all : [gap(items[0]?.props.index ?? 0, above), ...all, gap(items.length ? count - 1 - items.at(-1).props.index : count)]
}
export const DataListForEachItemView = ({ children }) => children

export const SectionView = view(({ title, children, isExpanded, onIsExpandedChange, modifiers, env }) => {
  const slots = useSlots(), [own, setOwn] = useState(isExpanded ?? true), isOpen = isExpanded ?? own, canFold = isExpanded !== undefined
  const plain = { ...env, row: false, given: undefined }, hasHead = title || slots.has('header'), content = <Place slots={slots} name="content" />
  if (env.place === 'menu') return <SlotScope slots={slots}><MenuGap />{hasHead ? <MenuHead>{title ?? <Place slots={slots} name="header" with={{ place: undefined }} />}</MenuHead> : null}{children}{content}<MenuGap /></SlotScope>
  if (!env.inList) return <SlotScope slots={slots}>{title ? <Env.Provider value={plain}><Words style={{ color: 'var(--label2)' }}>{title}</Words></Env.Provider> : null}<Place slots={slots} name="header" />{children}{content}<Place slots={slots} name="footer" /></SlotScope>
  const margins = modifiers.find(one => one?.$type === 'listSectionMargins'), big = (modifiers.find(one => one?.$type === 'headerProminence')?.prominence ?? env.prominence) === 'increased', toggle = () => { setOwn(!isOpen); onIsExpandedChange?.({ nativeEvent: { isExpanded: !isOpen } }) }
  const sides = margins && { all: ['margin'], top: ['marginTop'], bottom: ['marginBottom'], leading: ['marginLeft'], trailing: ['marginRight'], horizontal: ['marginLeft', 'marginRight'], vertical: ['marginTop', 'marginBottom'] }[margins.edges ?? 'all']
  return (
    <SlotScope slots={slots}>
      <div className="ui-section" style={margins && Object.fromEntries(sides.map(side => [side, margins.length]))}>
        {hasHead || canFold ? <Env.Provider value={plain}><div className={`ui-head ${big ? 'big' : ''}`} role="heading" onClick={canFold ? toggle : undefined}><div data-root="" data-u="h" style={{ flex: 1, justifyContent: 'flex-start' }}>{title ? <Words>{title}</Words> : <Place slots={slots} name="header" />}</div>{canFold ? <Icon name="chevron.right" size={14} weight="semibold" color="var(--tint)" style={{ rotate: isOpen ? '90deg' : '0deg', transition: 'rotate .25s' }} /> : null}</div></Env.Provider> : null}
        {children}{isOpen ? content : null}
        {slots.has('footer') && isOpen ? <Env.Provider value={plain}><div className="ui-foot"><div data-root="" data-u="v" style={{ alignItems: 'flex-start' }}><Place slots={slots} name="footer" /></div></div></Env.Provider> : null}
      </div>
    </SlotScope>
  )
}, { open: true })

export const DisclosureGroupView = view(({ label, isExpanded, onIsExpandedChange, onStateChange, children, env }) => {
  const slots = useSlots(), [own, setOwn] = useState(isExpanded ?? false), isOpen = isExpanded ?? own, plain = { ...env, row: false, inRow: env.row, given: undefined }
  const head = (
    <button type="button" data-u="h" data-g="x" aria-expanded={isOpen} className={`ui-button ${env.row ? 'ui-whole' : ''}`} style={{ justifyContent: 'space-between', color: env.row ? undefined : 'var(--tint)' }} onClick={() => { setOwn(!isOpen); (onIsExpandedChange ?? onStateChange)?.({ nativeEvent: { isExpanded: !isOpen } }) }}>
      <Env.Provider value={plain}>{label ? <Words>{label}</Words> : <Place slots={slots} name="label" />}</Env.Provider>
      <Icon name="chevron.right" size={14} weight="semibold" color="var(--tint)" style={{ rotate: isOpen ? '90deg' : '0deg', transition: 'rotate .25s' }} />
    </button>
  )
  const named = <SlotScope slots={slots}><Parts>{children}</Parts></SlotScope>, content = isOpen ? <SlotScope>{children}</SlotScope> : null
  if (env.row) return <><rows.Row>{head}</rows.Row>{named}{content}</>
  return <div data-u="v" data-g="x">{head}{named}{content}</div>
}, { open: true })

export const LabeledContentView = view(({ label, children, env }) => {
  const slots = useSlots(), content = { ink: env.ink ?? 'secondary', inRow: false }
  return <SlotScope slots={slots}><Pair label={env.labelsHidden ? null : label ? <LabelRow title={label} /> : <Place slots={slots} name="label" />}><div data-u="h" style={{ color: 'var(--label2)', textAlign: 'end' }}>{children}<Place slots={slots} name="content" with={content} /></div></Pair></SlotScope>
})

export const ScrollViewComponent = view(({ children, axes = 'vertical', modifiers, env, nativeRef }) => {
  const ref = useRef(), across = axes === 'horizontal', scroll = useScroll(modifiers, ref, across), refresh = useRefresh(modifiers, ref)
  useImperativeHandle(nativeRef, () => ({ scrollTo: ({ x, y, animated } = {}) => ref.current.scrollTo({ left: x, top: y, behavior: animated === false ? 'auto' : 'smooth' }) }))
  return (
    <div ref={ref} data-u="l" data-g={axes === 'both' ? 'xy' : across ? 'x' : 'xy'} className={`ui-scroll ${scroll.snaps ? 'ui-snaps' : ''}`} onScroll={scroll.onScroll} style={{ ...scroll.style, overflow: env.noScroll ? 'hidden' : across ? 'auto hidden' : axes === 'both' ? 'auto' : 'hidden auto' }}>
      {refresh}
      <div data-root="" data-u={across ? 'h' : 'v'} style={{ justifyContent: 'flex-start', ...(across && { width: 'max-content', minWidth: '100%' }) }}><Env.Provider value={{ ...env, axis: across ? 'h' : 'v', inRow: false }}>{children}</Env.Provider></div>
    </div>
  )
})
css('.ui-scroll>[data-root][data-fy]{height:100%}.ui-snaps [data-root]>[data-u]>*,.ui-snaps [data-root]>[data-u=c]>*>*{scroll-snap-align:start}')
