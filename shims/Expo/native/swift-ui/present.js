// What opens something: menus, pickers, sheets, popovers, alerts and dates.
import { useLayoutEffect, useRef, useState } from 'react'
import { Segments } from '../../kit/controls'
import { DatePicker } from '../../kit/dates'
import { Alert, ContextMenu as Long, Menu, MenuGap, MenuHead, MenuItem, MenuMore, MenuStrip, placeOf, Popover, Sheet, useLongPress } from '../../kit/popup'
import { cssColor, css } from '../../kit/style'
import { Wheel, Wheels } from '../../kit/wheel'
import { Icon } from '../../symbols'
import { glass } from '../../made-for'
import { Area, LabelRow, Pair, Press, Words } from './basics'
import { backdrop, Env, view } from './modifiers'
import { Parts, Place, SlotScope, SlotView, useSlots } from './slots'

css(`
.ui-value{display:flex;align-items:center;gap:5px;min-width:0;max-width:100%}
.mw-sheet .ui{flex:1 1 auto;width:100%}
`)
const menuEnv = env => ({ ...env, place: 'menu', row: false, inRow: false, inButton: false, given: undefined, ink: undefined, labelStyle: undefined, labelsHidden: undefined })

export const MenuView = view(({ label, systemImage, hasPrimaryAction, onPrimaryAction, children, env }) => {
  const slots = useSlots(), [anchor, setAnchor] = useState(), [isOpen, setOpen] = useState(false), place = useRef(), named = <Parts>{children}</Parts>, inner = <SlotScope><Env.Provider value={menuEnv(env)}>{children}</Env.Provider></SlotScope>
  const open = () => { setAnchor(placeOf(place.current.firstElementChild)); setOpen(true) }, press = useLongPress(hasPrimaryAction && !env.disabled ? open : undefined)
  // What the label is made of, as one of a menu's lines can show it.
  if (env.place === 'menu') return <SlotScope slots={slots}>{named}<MenuMore title={label ?? <Place slots={slots} name="label" with={{ inText: true }} />} symbol={systemImage} disabled={env.disabled}>{inner}</MenuMore></SlotScope>
  return (
    <SlotScope slots={slots}>{named}
      <div ref={place} data-u="c" {...press}>
        <Env.Provider value={{ ...env, buttonStyle: env.buttonStyle ?? (env.menuStyle === 'button' ? 'bordered' : undefined) }}><Press label={label} symbol={systemImage} onPress={hasPrimaryAction ? () => onPrimaryAction?.({ nativeEvent: {} }) : open}>{label == null ? <Place slots={slots} name="label" /> : null}</Press></Env.Provider>
      </div>
      <Menu open={isOpen} onClose={() => setOpen(false)} anchor={anchor} gap={glass ? -8 : 8}>{inner}</Menu>
    </SlotScope>
  )
})

// Until SDK 54 these were views, and named parts after that.
const named = name => function Part({ children }) { return <SlotView name={name}>{children}</SlotView> }
export const ContextMenuActivationElement = named('trigger'), ContextMenuPreview = named('preview'), ContextMenuContent = named('items')

export const ContextMenu = view(({ activationMethod, children, env }) => {
  const slots = useSlots(), [target, setTarget] = useState(), [isOpen, setOpen] = useState(false), place = useRef(), isTap = activationMethod === 'singlePress'
  const items = <Env.Provider value={menuEnv(env)}><Place slots={slots} name="items" /></Env.Provider>
  const open = () => { const one = place.current.querySelector('[data-u]:not([data-u=c])') ?? place.current; setTarget(one.closest('.ui-row')?.contains(place.current) && env.inRow ? one.closest('.ui-row') : one); setOpen(true) }
  const press = useLongPress(isTap || env.disabled ? undefined : open)
  if (env.place === 'menu') return <SlotScope slots={slots}>{children}<MenuMore title={<Place slots={slots} name="trigger" with={{ inText: true }} />}>{items}</MenuMore></SlotScope>
  return (
    <SlotScope slots={slots}>{children}
      <div ref={place} data-u="c" {...press} onClickCapture={isTap ? event => { event.stopPropagation(); open() } : press.onClickCapture}><Place slots={slots} name="trigger" /></div>
      {isTap ? <Menu open={isOpen} onClose={() => setOpen(false)} anchor={target && placeOf(target)}>{items}</Menu>
        : <Long open={isOpen} onClose={() => setOpen(false)} target={target} preview={slots.has('preview') ? <Area><Place slots={slots} name="preview" with={{ row: false }} /></Area> : undefined}>{items}</Long>}
    </SlotScope>
  )
})

/** The choices of a picker as they are written in what came for it, with their text and symbol. */
function useOptions() {
  const [options, setOptions] = useState([]), box = useRef()
  useLayoutEffect(() => {
    // The first versions got them as a list.
    if (!box.current) return
    const read = () => {
      const next = [...box.current.querySelectorAll('[data-tag]')].map(one => ({ tag: JSON.parse(one.dataset.tag), title: one.textContent, symbol: one.querySelector('[data-symbol]')?.dataset.symbol }))
      setOptions(now => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(box.current, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-tag'] })
    return () => observer.disconnect()
  }, [])
  return [options, children => <div ref={box} hidden>{children}</div>]
}
const shown = ({ title, symbol }) => (symbol && title ? <><Icon name={symbol} size={14} />{title}</> : symbol ? <Icon name={symbol} size={17} /> : title)

export const PickerView = view(({ label, systemImage, selection, onSelectionChange, options: given, selectedIndex, variant, color, onOptionSelected, children, env }) => {
  const slots = useSlots(), [found, hidden] = useOptions(), isOld = Array.isArray(given), options = isOld ? given.map((title, tag) => ({ tag, title })) : found, [own, setOwn] = useState(isOld ? selectedIndex : selection), told = isOld ? selectedIndex : selection, last = useRef(told)
  const [anchor, setAnchor] = useState(), [isOpen, setOpen] = useState(false)
  if (last.current !== told) { last.current = told; setOwn(told) }
  const index = options.findIndex(one => one.tag === own), choose = at => {
    const { tag, title } = options[at]
    setOwn(tag)
    if (isOld) onOptionSelected?.({ nativeEvent: { index: at, label: title } })
    else if (tag !== own) onSelectionChange?.({ nativeEvent: { selection: tag } })
  }
  const { inList } = env, style = env.pickerStyle ?? variant ?? 'automatic', kind = style === 'automatic' || style === 'navigationLink' ? 'menu' : style, tint = color == null ? undefined : { '--tint': cssColor(color) }
  const hasLabel = (label || systemImage || slots.has('label')) && !env.labelsHidden, head = hasLabel ? (label || systemImage ? <LabelRow title={label} symbol={systemImage} /> : <Place slots={slots} name="label" />) : null
  const source = isOld ? null : hidden(<Env.Provider value={{ options: true }}>{children}<Place slots={slots} name="content" with={{ options: true }} /></Env.Provider>)
  const lines = options.map((one, at) => <MenuItem key={at} title={one.title} symbol={one.symbol} isOn={at === index} disabled={env.disabled} keepsOpen={env.keepsMenu} onPress={() => choose(at)} />)
  let body
  if (env.place === 'menu') {
    if (kind === 'palette' || kind === 'segmented') body = <MenuStrip>{options.map((one, at) => <MenuItem key={at} title={one.title || undefined} icon={one.symbol && <Icon name={one.symbol} size={20} color={at === index ? 'var(--tint)' : undefined} />} onPress={() => choose(at)} />)}</MenuStrip>
    else if (kind === 'menu' && style !== 'automatic') body = <MenuMore title={label ?? <Place slots={slots} name="label" with={{ inText: true }} />} symbol={systemImage} subtitle={options[index]?.title}>{lines}</MenuMore>
    else body = <><MenuGap />{label ? <MenuHead>{label}</MenuHead> : null}{lines}<MenuGap /></>
  } else if (kind === 'segmented' || kind === 'palette') body = <div data-u="l" data-g="x" role="group" aria-label={label} style={tint}><Segments items={options.map(shown)} index={index} onChange={choose} disabled={env.disabled} style={color == null ? undefined : { '--pill': cssColor(color) }} /></div>
  else if (kind === 'wheel') body = <div data-u="l" data-g="x" style={{ width: 320, maxWidth: '100%', ...tint }}><Wheels><Wheel label={label} items={options.map(shown)} index={Math.max(index, 0)} onChange={choose} disabled={env.disabled} /></Wheels></div>
  else if (kind === 'inline') {
    const row = (one, at) => <button type="button" key={at} data-u="h" data-g="x" disabled={env.disabled} className={`ui-button ${inList ? 'ui-whole' : ''}`} style={{ justifyContent: 'space-between' }} onClick={() => choose(at)}><span data-u="l" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{shown(one)}</span>{at === index ? <Icon name="checkmark" size={17} weight="semibold" color="var(--tint)" /> : null}</button>
    // Here it is not one row, but as many as there are choices.
    return <SlotScope slots={slots}>{env.inRow ? <div data-u="v" data-g="x" style={{ gap: 0, margin: '-11px 0', alignItems: 'stretch', flex: 1, ...tint }}>{head ? <div data-u="l" style={{ padding: '11px 0', color: 'var(--label2)' }}>{head}</div> : null}{options.map((one, at) => <div key={at} data-u="v" data-g="x" style={{ padding: '11px 0', minHeight: glass ? 52 : 44, alignItems: 'stretch', borderTop: at || head ? '.5px solid var(--separator)' : undefined }}>{row(one, at)}</div>)}</div> : <div data-u="v" data-g="x" style={{ gap: 12, ...tint }}>{head}{options.map(row)}</div>}{source}</SlotScope>
  } else {
    const isBare = env.labelsHidden || !inList
    const value = (
      <button type="button" data-u="h" disabled={env.disabled} aria-haspopup="menu" aria-label={label} className="ui-button" style={{ color: env.disabled ? 'var(--label3)' : isBare ? 'var(--tint)' : 'var(--label2)', gap: 5, padding: isBare && !env.inRow ? (glass ? '8px 12px' : '6px 0') : 0 }} onClick={event => { event.stopPropagation(); setAnchor(placeOf(event.currentTarget)); setOpen(true) }}>
        <span data-u="l" className="ui-value">{options[index] ? shown(options[index]) : ''}</span><Icon name="chevron.up.chevron.down" size={13} weight="medium" />
      </button>
    )
    body = <div data-u="c" style={tint}>{inList && head ? <Pair label={head}>{value}</Pair> : value}<Menu open={isOpen} onClose={() => setOpen(false)} anchor={anchor} align="end">{lines}</Menu></div>
  }
  return <SlotScope slots={slots}>{source}{body}</SlotScope>
})

const dateKinds = { automatic: 'compact', compact: 'compact', graphical: 'inline', wheel: 'wheels', inline: 'inline', spinner: 'wheels' }
const dates = view(({ title, selection, initialDate, range = {}, displayedComponents = ['date'], variant, color, onDateChange, onDateSelected, env }) => {
  const given = selection ?? initialDate, [own, setOwn] = useState(() => new Date(given ?? Date.now())), last = useRef(given)
  if (last.current !== given) { last.current = given; if (given != null) setOwn(new Date(given)) }
  const all = [displayedComponents].flat(), hasDate = all.includes('date') || all.includes('dateAndTime'), hasTime = all.includes('hourAndMinute') || all.includes('dateAndTime'), kind = dateKinds[env.dateStyle ?? variant] ?? 'compact'
  const change = next => { setOwn(next); (onDateChange ?? onDateSelected)?.({ nativeEvent: { date: next.toISOString() } }) }
  const picker = <DatePicker value={own} onChange={change} mode={hasDate && hasTime ? 'datetime' : hasTime ? 'time' : 'date'} kind={kind} min={range?.start && new Date(range.start)} max={range?.end && new Date(range.end)} locale={env.locale?.replaceAll('_', '-')} zone={env.timeZone} disabled={env.disabled} />
  const label = title && !env.labelsHidden ? <Words>{title}</Words> : null, tint = color == null ? undefined : { '--tint': cssColor(color) }
  if (kind === 'compact') return <div data-u="c" style={tint}><Pair label={label}><div data-u="l" style={{ margin: env.inRow ? '-6px 0' : undefined, flex: 'none' }}>{picker}</div></Pair></div>
  return <div data-u="l" data-g="x" style={{ minWidth: kind === 'inline' ? 300 : 280, ...tint }}>{kind === 'wheels' && label ? label : null}{picker}</div>
})
export const DatePickerView = dates, DateTimePickerView = dates

const detentOf = one => (typeof one === 'number' ? { fraction: one } : one)
export const BottomSheetView = view(({ isPresented, isOpened = isPresented, fitToContents, onIsPresentedChange, onIsOpenedChange, onDismiss, presentationDetents, presentationDragIndicator, interactiveDismissDisabled, children, env }) => {
  const slots = useSlots(), [said, setSaid] = useState({})
  // What is in it says how it is shown.
  const up = useRef(next => setSaid(now => (Object.entries(next).every(([name, one]) => JSON.stringify(now[name]) === JSON.stringify(one) && now[name]?.eventListener === one.eventListener) ? now : { ...now, ...next })))
  const own = said.presentationDetents, detents = own?.detents ?? presentationDetents?.map(detentOf), indicator = said.presentationDragIndicator?.visibility ?? presentationDragIndicator, { interactionType, detent: until } = said.presentationBackgroundInteraction ?? {}
  const close = () => { onIsPresentedChange?.({ nativeEvent: { isPresented: false } }); onIsOpenedChange?.({ nativeEvent: { isOpened: false } }) }
  const back = said.presentationBackground && backdrop(said.presentationBackground.style), all = detents ?? ['large']
  return (
    <SlotScope slots={slots}>
      <Place slots={slots} name="anchor" />
      <Sheet open={!!isOpened} onClose={close} onClosed={() => onDismiss?.({ nativeEvent: {} })} fits={fitToContents && !detents} detents={all} detent={own?.selection} onDetent={detent => own?.eventListener?.({ detent })} grabber={indicator === 'visible' || (indicator !== 'hidden' && all.length > 1)} corner={said.presentationCornerRadius?.cornerRadius ?? undefined} className={back?.className} background={back ? back.style?.background ?? 'transparent' : undefined}
        dismissable={!(said.interactiveDismissDisabled ? said.interactiveDismissDisabled.isDisabled !== false : interactiveDismissDisabled)} interactive={interactionType === 'enabled' ? true : interactionType === 'enabledUpThrough' ? all.findIndex(one => JSON.stringify(one) === JSON.stringify(until)) : undefined} scheme={env.scheme}>
        <Env.Provider value={{ up: up.current }}>
          {slots.has('presentationBackground') ? <Area style={{ position: 'absolute', inset: 0 }}><Place slots={slots} name="presentationBackground" /></Area> : null}
          <Area style={{ '--ui-top': indicator === 'hidden' || all.length < 2 && indicator !== 'visible' ? '0px' : '16px', '--ui-bottom': 'var(--safe-bottom,0px)', flex: fitToContents && !detents ? 'none' : undefined }}>{children}</Area>
        </Env.Provider>
      </Sheet>
    </SlotScope>
  )
})

/** Where the view that opens something is. */
function useAnchor(isOpen) {
  const place = useRef(), [anchor, setAnchor] = useState()
  useLayoutEffect(() => { if (isOpen && place.current) { const one = place.current.querySelector('[data-u]:not([data-u=c])') ?? place.current.parentElement; setAnchor(placeOf(one)) } }, [isOpen])
  return [place, anchor]
}
const sideOf = { top: 'bottom', bottom: 'top' }
export const PopoverView = view(({ isPresented, onIsPresentedChange, arrowEdge, children }) => {
  const slots = useSlots(), [place, anchor] = useAnchor(isPresented), close = () => onIsPresentedChange?.({ nativeEvent: { isPresented: false } })
  return <SlotScope slots={slots}>{children}<div ref={place} data-u="c"><Place slots={slots} name="trigger" /></div><Popover open={!!isPresented && !!anchor} onClose={close} anchor={anchor} align="center" arrow side={sideOf[arrowEdge] ?? 'bottom'} gap={14}><Area><Place slots={slots} name="popover" with={{ row: false, inRow: false }} /></Area></Popover></SlotScope>
})

const asks = dialog => view(({ title, titleVisibility, isPresented, onIsPresentedChange, children, env }) => {
  const slots = useSlots(), [place, anchor] = useAnchor(isPresented), close = () => onIsPresentedChange?.({ nativeEvent: { isPresented: false } }), plain = { scheme: env.scheme, place: 'alert' }
  const [count, setCount] = useState(0), box = useRef()
  // An alert puts two buttons next to each other and more on top of each other, and always has one.
  useLayoutEffect(() => { if (box.current) setCount(box.current.querySelectorAll('button').length) })
  const actions = <Place slots={slots} name="actions" with={{ ...plain, row: false, given: undefined }} />
  return (
    <SlotScope slots={slots}>{children}
      <div ref={place} data-u="c"><Place slots={slots} name="trigger" /></div>
      <div ref={box} hidden>{isPresented ? actions : null}</div>
      <Alert open={!!isPresented && (!dialog || !!anchor)} onClose={close} dialog={dialog} anchor={anchor} title={titleVisibility === 'hidden' || (dialog && titleVisibility !== 'visible') ? undefined : title} message={slots.has('message') ? <Env.Provider value={{ inText: true }}><Place slots={slots} name="message" with={{ inText: true, row: false, given: undefined }} /></Env.Provider> : undefined} cancel={dialog && !glass ? <button type="button" className="cancel" onClick={close}>Cancel</button> : undefined} count={count}>{actions}{!count && !dialog ? <button type="button" className="cancel" onClick={close}>OK</button> : null}</Alert>
    </SlotScope>
  )
})
export const AlertView = asks(false), ConfirmationDialogView = asks(true)

export const ControlGroupView = view(({ children, env }) => {
  const slots = useSlots()
  if (env.place === 'menu') return <SlotScope slots={slots}><MenuStrip>{children}</MenuStrip></SlotScope>
  return <SlotScope slots={slots}><div data-u="h" className={glass ? 'mw-glass' : ''} style={{ gap: 20, borderRadius: 99, padding: '8px 16px', ...(!glass && { background: 'var(--fill3)', borderRadius: 8 }) }}><Env.Provider value={{ ...env, buttonStyle: 'plain', labelStyle: 'iconOnly' }}>{children}</Env.Provider></div></SlotScope>
})
