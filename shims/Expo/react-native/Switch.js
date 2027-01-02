import { forwardRef, useEffect, useReducer, useRef } from 'react'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { glass } from '../made-for'
import { View } from './index'
import { color, css } from './system'
import useColorScheme from './useColorScheme'

/** In iOS 26 a wide pill in a wider track, before that a ball. */
const [width, height, thumb, around] = glass ? [63, 28, [37, 24], 2] : [51, 31, [27, 27], 2], travel = width - thumb[0] - 2 * around
css(`
.ios-switch { position: relative; display: block; width: ${width}px; height: ${height}px; border-radius: ${height / 2}px; cursor: pointer; touch-action: none; -webkit-tap-highlight-color: transparent; transition: background-color .25s }
.ios-switch.disabled { opacity: .5; cursor: default }
.ios-switch i { position: absolute; top: ${around}px; left: ${around}px; width: ${thumb[0]}px; height: ${thumb[1]}px; border-radius: ${thumb[1] / 2}px; background: #fff; transition: transform .35s cubic-bezier(.3, 1.3, .5, 1), width .2s, background-color .2s, box-shadow .2s; ${glass ? '' : 'box-shadow: 0 0 0 .5px #0000000a, 0 3px 8px #00000026, 0 1px 1px #00000029' } }
${glass ? '.ios-switch.held i { background: #ffffff59 !important; box-shadow: inset 0 0 4px #ffffffe0, inset 0 0 0 .5px #ffffffc0, 0 2px 10px #00000030; -webkit-backdrop-filter: blur(1px) brightness(1.08); backdrop-filter: blur(1px) brightness(1.08) }' : `.ios-switch.held i { width: ${thumb[0] + 7}px }`}
`)

const Switch = forwardRef((props, ref) => {
  const { disabled: isOff, accessibilityState, value, onValueChange, onChange, trackColor, thumbColor, ios_backgroundColor, style, ...rest } = props
  const disabled = isOff ?? accessibilityState?.disabled ?? false, dark = useColorScheme() === 'dark', host = useRef(null), merged = useMergeRefs(ref, host)
  const [, draw] = useReducer(count => count + 1, 0), held = useRef(null), { current: now } = useRef({})
  const isOn = value === true, shown = held.current?.isOn ?? now.sent ?? isOn
  Object.assign(now, { isOn, disabled, onChange, onValueChange })
  // It follows the finger at once, and goes back if the app keeps its value.
  const change = next => {
    if (next === now.isOn) return
    now.sent = next
    const event = { nativeEvent: { value: next, target: host.current }, target: host.current, currentTarget: host.current }
    now.onChange?.(event)
    now.onValueChange?.(next)
    setTimeout(() => { now.sent = undefined; draw() })
  }
  useEffect(() => {
    const track = host.current.querySelector('.ios-switch')
    const down = event => {
      if (event.button || now.disabled) return
      event.stopPropagation()
      held.current = { x: event.clientX, from: now.isOn, isOn: now.isOn }
      track.setPointerCapture(event.pointerId)
      draw()
    }
    const move = event => {
      const { current } = held
      if (!current) return
      const by = event.clientX - current.x
      if (Math.abs(by) > 8) current.moved = true
      if (!current.moved) return
      const next = Math.abs(by) > travel / 2 ? by > 0 : current.isOn
      if (next !== current.isOn) { current.isOn = next; draw() }
    }
    const up = event => {
      const { current } = held
      if (!current) return
      held.current = null
      draw()
      if (event.type === 'pointerup') change(current.moved ? current.isOn : !current.from)
    }
    const handlers = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up }
    for (const [name, handler] of Object.entries(handlers)) track.addEventListener(name, handler)
    return () => { for (const [name, handler] of Object.entries(handlers)) track.removeEventListener(name, handler) }
  }, [])
  // Nothing around it is pressed along with it.
  const own = event => event.stopPropagation()
  const off = trackColor?.false || ios_backgroundColor || (dark ? '#78788052' : '#78788029')
  return <View {...rest} ref={merged} role="switch" aria-checked={isOn} aria-disabled={disabled} tabIndex={disabled ? -1 : 0} onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
    onKeyDown={event => { if (!disabled && (event.key === ' ' || event.key === 'Enter')) { event.preventDefault(); own(event); change(!isOn) } }}
    onClick={event => { own(event); if (!event.nativeEvent.detail && !disabled) change(!isOn) }}
    style={[{ alignSelf: 'flex-start', borderRadius: 16 }, style]}>
    <span className={`ios-switch ${held.current ? 'held' : ''} ${disabled ? 'disabled' : ''}`} style={{ backgroundColor: shown ? trackColor?.true || color('green', dark) : off }}>
      <i style={{ transform: `translateX(${shown ? travel - (held.current && !glass ? 7 : 0) : 0}px) ${held.current && glass ? 'scale(1.35)' : ''}`, backgroundColor: thumbColor ?? '' }} />
    </span>
  </View>
})
Switch.displayName = 'Switch'
export default Switch
