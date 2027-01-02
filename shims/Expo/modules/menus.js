// A view that opens a menu of iOS: with a tap next to it, or with a long press over the app.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'
import { ContextMenu, Menu, MenuGap, MenuHead, MenuItems, placeOf, useLongPress } from '../kit/popup'

/** Lines only leave room for a check mark if one of them has one. */
const hasMark = items => items.some(one => one && (one.isOn || (one.inline && hasMark(one.items))))
const aligned = (items, isRoomy = hasMark(items)) => items.map(one => one && { ...one, isOn: isRoomy && !one.inline ? one.isOn ?? false : undefined, ...(one.items && { items: aligned(one.items, one.inline && !one.strip ? isRoomy : undefined) }) })

/**
 * `items` are those of `MenuItems`, or a function that gives them. `isLong` opens it over the app, and `waits` opens the small one with a long press too.
 * What is chosen is told once the menu is gone.
 */
export const MenuHost = forwardRef(function MenuHost({ items, title, isLong, waits, disabled, scheme, radius, preview, onPreview, beside, onOpen, onOpened, onClose, onClosed, children, ...props }, ref) {
  const box = useRef(), [target, setTarget] = useState(), [isOpen, setOpen] = useState(false), state = useRef({}).current
  const lines = isOpen || state.lines ? (state.lines = typeof items === 'function' ? items() : items) : []
  if (isOpen && preview) state.preview = preview()
  const open = () => {
    if (disabled || state.isOpen) return
    state.isOpen = true
    setTarget(box.current)
    setOpen(true)
    onOpen?.()
    state.timer = setTimeout(() => state.latest.onOpened?.(), 350)
  }
  const close = () => {
    if (!state.isOpen) return
    state.isOpen = false
    clearTimeout(state.timer)
    setOpen(false)
    onClose?.()
    setTimeout(() => { state.latest.onClosed?.(); const press = state.chosen; state.chosen = undefined; press?.() }, 280)
  }
  state.latest = { onOpened, onClosed }
  const later = items => items.map(one => one && { ...one, ...(one.items ? { items: later(one.items) } : { onPress: one.keepsOpen ? one.onPress : () => { state.chosen = one.onPress } }) })
  useImperativeHandle(ref, () => Object.assign(box.current, { show: open, hide: close }))
  const hold = useLongPress(disabled || !(isLong || waits) ? undefined : open)
  const tap = event => { event.stopPropagation(); event.preventDefault(); open() }
  const all = <>{title ? <><MenuHead>{title}</MenuHead><MenuGap /></> : null}<MenuItems items={later(aligned(lines))} /></>
  return (
    <>
      <div style={{ display: 'contents' }} {...hold} onClickCapture={isLong || waits || disabled ? hold.onClickCapture : tap}><View {...props} ref={box}>{children}</View></div>
      {isLong ? <ContextMenu open={isOpen} onClose={close} target={target} scheme={scheme} radius={radius} preview={state.preview} onPreview={onPreview} beside={beside}>{all}</ContextMenu>
        : <Menu open={isOpen} onClose={close} anchor={target && placeOf(target)} scheme={scheme}>{all}</Menu>}
    </>
  )
})
