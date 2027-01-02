import { forwardRef, useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react'
import WebInput from 'real:react-native-web/dist/exports/TextInput'
import StyleSheet from 'real:react-native-web/dist/exports/StyleSheet'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { useAccessory } from './InputAccessoryView'
import { change } from './inside/change'
import { check, isField } from './Keyboard'
import { inputModes } from './keyboards'
import { color, css, font, isQuiet } from './system'
import { tapsAround } from './taps'
import useColorScheme from './useColorScheme'

css(`
input::selection, textarea::selection { background: color-mix(in srgb, var(--tint, ${color('blue', false)}) 25%, transparent) }
[dir=rtl] :is(input, textarea):placeholder-shown { direction: rtl; unicode-bidi: normal }
input::-webkit-search-cancel-button { display: none }
input:-webkit-autofill, textarea:-webkit-autofill { -webkit-text-fill-color: inherit; transition: background-color 99999s }
`)

// A tap on a list takes the focus from a field, unless the list says otherwise, and a tap anywhere else leaves it there.
// After all others have seen the event, because those who follow a pointer leave one alone that somebody else has taken.
const keep = event => {
  const field = document.activeElement, { target } = event
  if (!isField(field) || isField(target) || !target.closest?.('#app, .ios-modal')) return
  const all = tapsAround(target)
  if (!all.includes('never') && (!all.includes('handled') || target.closest('a, button, [tabindex="0"]'))) event.preventDefault()
}
window.addEventListener('mousedown', () => window.addEventListener('mousedown', keep, { once: true }), true)

const setValue = (node, text) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set.call(node, text)
/** What is in the field, with what is around its text. A field is never said to be smaller than it is, so it is made small for a moment. */
function sizeOf(node) {
  const { cssText } = node.style, { scrollTop } = node
  node.style.cssText += ';height:0!important;min-height:0!important;flex:none!important;field-sizing:fixed!important'
  const { scrollWidth: width, scrollHeight: height } = node
  node.style.cssText = cssText
  node.scrollTop = scrollTop
  return { width, height }
}
const first = (...values) => { const found = values.find(value => value != null); return typeof found === 'number' ? `${found}px` : found ?? '0px' }
const canSize = CSS.supports('field-sizing', 'content')
const cross = color => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><path fill="${color}" fill-rule="evenodd" d="M9 17.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM5.400 6.300l.9-.9L9 8.100l2.700-2.700.9.9L9.900 9l2.700 2.700-.9.9L9 9.900l-2.700 2.700-.9-.9L8.100 9z"/></svg>`)}")`

const TextInput = forwardRef((props, ref) => {
  const {
    keyboardType, inputMode, secureTextEntry, autoComplete, autoCompleteType, textContentType, autoFocus, blurOnSubmit, submitBehavior, clearButtonMode = 'never', clearTextOnFocus, selectTextOnFocus, selectionColor, cursorColor, caretHidden,
    editable = true, readOnly, multiline = false, numberOfLines, rows, placeholderTextColor, spellCheck, style, returnKeyType, enterKeyHint, inputAccessoryViewID, inputAccessoryViewButtonLabel, value,
    onBlur, onChange, onContentSizeChange, onEndEditing, onFocus, onKeyPress, onPress, onPressIn, onPressOut, onSelectionChange, onSubmitEditing, onTextInput, ...rest
  } = props
  const host = useRef(null), dark = useColorScheme() === 'dark', [, draw] = useReducer(count => count + 1, 0), { current: state } = useRef({ count: 0 })
  const isEditable = editable !== false && !readOnly, tint = typeof selectionColor === 'string' ? selectionColor : color('blue', dark), flat = StyleSheet.flatten(style) ?? {}
  const submit = multiline ? submitBehavior ?? (blurOnSubmit ? 'blurAndSubmit' : 'newline') : submitBehavior === 'submit' || (!submitBehavior && blurOnSubmit === false) ? 'submit' : 'blurAndSubmit'
  const text = () => host.current?.value ?? ''
  const event = from => { Object.assign(from.nativeEvent, { text: text(), eventCount: state.count }); return from }
  Object.assign(state, { onContentSizeChange, onPress, onPressIn, onPressOut, onKeyPress })

  const measure = useCallback(() => {
    if (!host.current || !state.onContentSizeChange) return
    const size = sizeOf(host.current)
    if (size.width === state.size?.width && size.height === state.size?.height) return
    state.size = size
    state.onContentSizeChange({ nativeEvent: { contentSize: size, target: host.current } })
  }, [state])
  const edited = () => {
    const isEmpty = !text()
    if (isEmpty !== state.isEmpty) { state.isEmpty = isEmpty; if (clearButtonMode !== 'never') draw() }
    if (!canSize && multiline && flat.height == null && flat.flex == null) host.current.style.height = `${sizeOf(host.current).height}px`
    measure()
  }
  // The text can have come from anywhere.
  useLayoutEffect(edited)
  useLayoutEffect(() => {
    const node = host.current
    node.inputMode = inputMode ?? inputModes[keyboardType] ?? ''
    node.style.setProperty('--tint', tint)
  })
  useLayoutEffect(() => {
    const node = host.current
    // Not again when its screen comes back.
    if (autoFocus && !state.isSeen) node.focus()
    state.isSeen = true
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    const inCross = ({ clientX }) => node.dataset.clears && clientX > node.getBoundingClientRect().right - 30
    const press = { pointerdown: 'onPressIn', pointerup: 'onPressOut', click: 'onPress' }, pressed = given => {
      const { clientX, clientY, pageX, pageY } = given, { left, top } = node.getBoundingClientRect()
      state[press[given.type]]?.({ nativeEvent: { target: node, pageX, pageY, locationX: clientX - left, locationY: clientY - top, timestamp: given.timeStamp }, target: node, currentTarget: node, persist() {}, preventDefault() {}, stopPropagation() {} })
      if (given.type === 'click' && inCross(given)) { setValue(node, ''); node.dispatchEvent(new Event('input', { bubbles: true })) }
    }
    // The keyboards of Android don't say which key it was.
    const typed = ({ inputType, data }) => {
      if (!state.isUnknown) return
      state.isUnknown = false
      const key = inputType === 'deleteContentBackward' ? 'Backspace' : data
      if (key) state.onKeyPress?.({ nativeEvent: { key, target: node, eventCount: state.count }, preventDefault() {} })
    }
    for (const name of Object.keys(press)) node.addEventListener(name, pressed)
    node.addEventListener('beforeinput', typed)
    return () => {
      for (const name of Object.keys(press)) node.removeEventListener(name, pressed)
      node.removeEventListener('beforeinput', typed)
      observer.disconnect()
      setTimeout(check)
    }
  }, [])
  useAccessory(host, inputAccessoryViewID)

  const attach = useCallback(node => {
    if (!node || node.getNativeRef) return
    const focus = node.focus.bind(node)
    Object.assign(node, {
      // A browser scrolls everything around a field until it can be seen, even screens that are just coming in.
      focus: () => focus({ preventScroll: true }),
      clear: () => { node.value = ''; draw() },
      getNativeRef: () => node,
      setSelection: (start, end = start) => node.setSelectionRange(start, end),
      setNativeProps({ text, selection, ...others } = {}) {
        if (typeof text === 'string') { node.value = text; draw() }
        if (selection) node.setSelectionRange(selection.start, selection.end ?? selection.start)
        change(node, others)
      },
    })
  }, [])
  const merged = useMergeRefs(host, attach, ref)

  const shows = clearButtonMode !== 'never' && !multiline && isEditable && !(state.isEmpty ?? !(value ?? props.defaultValue)) && (clearButtonMode === 'always' || (clearButtonMode === 'while-editing') === !!state.isFocused)
  const right = first(flat.paddingRight, flat.paddingEnd, flat.paddingHorizontal, flat.padding), lines = multiline && (rows ?? numberOfLines)
  const hasPadding = [flat.padding, flat.paddingVertical, flat.paddingTop].some(value => value != null)
  const own = useMemo(() => [
    { fontFamily: font, flexShrink: 0, minWidth: 0, maxWidth: '100%', fieldSizing: 'content', caretColor: caretHidden ? 'transparent' : tint, color: 'black' },
    multiline && !hasPadding && { paddingTop: 5 },
  ], [caretHidden, tint, multiline, hasPadding])
  return <WebInput {...rest} ref={merged} value={typeof value === 'string' ? value : undefined} multiline={multiline} readOnly={!isEditable} tabIndex={isEditable ? undefined : -1} spellCheck={false} autoComplete="one-time-code"
    dataSet={{ ...rest.dataSet, ...shows ? { clears: 'true' } : {} }} enterKeyHint={enterKeyHint ?? ({ google: 'search', yahoo: 'search', join: 'go', route: 'go', continue: 'next', 'emergency-call': 'go', default: undefined }[returnKeyType] ?? returnKeyType)}
    placeholderTextColor={placeholderTextColor ?? (dark ? 'rgba(235, 235, 245, .3)' : 'rgba(60, 60, 67, .3)')}
    style={[own, style, !flat.fontFamily && { fontFamily: font }, !isEditable && !onPress && !onPressIn && !multiline && { pointerEvents: 'none' }, secureTextEntry && !multiline && { WebkitTextSecurity: 'disc' },
      lines > 0 && flat.height == null && flat.maxHeight == null && { maxHeight: `calc(${lines} * 1lh + ${first(flat.paddingTop, flat.paddingVertical, flat.padding, 5)} + ${first(flat.paddingBottom, flat.paddingVertical, flat.padding)} + ${2 * (flat.borderWidth ?? 0)}px)` },
      shows && { paddingRight: `calc(${right} + 24px)`, backgroundImage: cross(dark ? '#ebebf54d' : '#3c3c434d'), backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center', backgroundSize: '18px 18px' }]}
    // It has the touch, and what is around it isn't pressed as well.
    onStartShouldSetResponder={rest.onStartShouldSetResponder ?? (() => isEditable)} onResponderTerminationRequest={() => true} onClick={given => { if (isEditable) given.stopPropagation(); rest.onClick?.(given) }}
    onChange={given => { state.count++; onChange?.(event(given)); edited() }}
    onSelectionChange={onSelectionChange && (given => { if (!isQuiet) onSelectionChange(given) })}
    onFocus={given => {
      const isBack = state.isAway
      state.isAway = false
      if (isBack || isQuiet) return
      state.isFocused = true
      if (clearButtonMode !== 'never') draw()
      if (clearTextOnFocus && text()) { setValue(host.current, ''); host.current.dispatchEvent(new Event('input', { bubbles: true })) }
      if (selectTextOnFocus) setTimeout(() => { if (document.activeElement === host.current) host.current.select() })
      onFocus?.(event(given))
    }}
    onBlur={given => {
      // Another window has the focus now, which a phone doesn't know.
      state.isAway = document.activeElement === given.target
      if (state.isAway || isQuiet) return
      state.isFocused = false
      if (clearButtonMode !== 'never') draw()
      onEndEditing?.(event(given))
      onBlur?.(given)
    }}
    onKeyPress={given => {
      const { key, isComposing, keyCode } = given.nativeEvent
      state.isUnknown = key === 'Unidentified' || keyCode === 229
      const isEnter = key === 'Enter' && !isComposing && !state.isUnknown
      if (isEnter && submit !== 'newline') given.preventDefault()
      if (!state.isUnknown && (key.length === 1 ? !given.ctrlKey && !given.metaKey : isEnter || key === 'Backspace' || key === 'Tab')) onKeyPress?.(event(given))
      if (!isEnter || submit === 'newline') return
      onSubmitEditing?.(event(given))
      // Unless the app went on to another field.
      if (submit === 'blurAndSubmit') setTimeout(() => { if (document.activeElement === host.current) host.current.blur() })
    }} />
})
TextInput.displayName = 'TextInput'
TextInput.propTypes = { style: () => null }
const { State } = WebInput
TextInput.State = { ...State, currentlyFocusedField: () => State.currentlyFocusedField(), currentlyFocusedInput: () => State.currentlyFocusedField(), focusTextInput: node => node?.focus(), blurTextInput: node => node?.blur() }
export default TextInput
