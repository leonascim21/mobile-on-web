// The text of react-native-web, as an iPhone sets it. Made after its exports/Text.
import { createContext, forwardRef, isValidElement, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'
import createElement from 'real:react-native-web/dist/exports/createElement'
import StyleSheet from 'real:react-native-web/dist/exports/StyleSheet'
import TextAncestorContext from 'real:react-native-web/dist/exports/Text/TextAncestorContext'
import * as forwarded from 'real:react-native-web/dist/modules/forwardedProps'
import pick from 'real:react-native-web/dist/modules/pick'
import useElementLayout from './inside/useElementLayout'
import useMergeRefs from 'real:react-native-web/dist/modules/useMergeRefs'
import usePlatformMethods from 'real:react-native-web/dist/modules/usePlatformMethods'
import usePressEvents from 'real:react-native-web/dist/modules/usePressEvents'
import { getLocaleDirection, useLocaleContext } from './inside/direction'
import { fontFor, system } from './inside/fonts'
import { useResponder } from './inside/responder'
import { addRules, classed } from './inside/sheet'
import { shadowOf } from './inside/style'
import { shorten } from './inside/shorten'

// A line of San Francisco is 1.193 times as tall as its letters.
addRules(`
.rn-text { background-color: transparent; border: 0 solid black; box-sizing: border-box; color: black; display: inline; font: 14px/1.193 ${system}; list-style: none; margin: 0; padding: 0; position: relative; text-align: start; text-decoration: none; white-space: pre-wrap; word-wrap: break-word }
/* Every text begins on the side where the app does, and reads the way its first letters do. */
:where([dir=rtl]) .rn-text { text-align: right }
.rn-text:empty::before { content: "\\200b" }
.rn-text-in { background-color: transparent; border: 0 solid black; box-sizing: border-box; color: inherit; font: inherit; text-decoration: none; white-space: inherit }
.rn-text-in.rn-pressable:active { background-color: rgba(0, 0, 0, .2); border-radius: 2px }
/* Clipped and not hidden, or it would get lower than a line where there is little room, as in a bar of tabs. */
.rn-line { max-width: 100%; min-width: 0; overflow: clip; text-overflow: ellipsis; white-space: pre; word-wrap: normal }
.rn-lines { display: -webkit-box; max-width: 100%; overflow: clip; -webkit-box-orient: vertical }
.rn-cut { text-overflow: clip }
.rn-pressable { cursor: pointer }
.rn-selectable { cursor: text; -webkit-user-select: text; user-select: text }`)

const text = classed('rn-text'), inText = classed('rn-text-in'), line = classed('rn-line'), lines = classed('rn-lines'), cut = classed('rn-cut'), pressable = classed('rn-pressable'), canSelect = classed('rn-selectable')
const forwardedNames = { ...forwarded.defaultProps, ...forwarded.accessibilityProps, ...forwarded.clickProps, ...forwarded.focusProps, ...forwarded.keyboardProps, ...forwarded.mouseProps, ...forwarded.touchProps, ...forwarded.styleProps, href: true, lang: true, pointerEvents: true }

/** Whether the text around it shrinks to fit. */
const Fits = createContext(false)
const fitted = ({ fontSize, lineHeight, letterSpacing }) => Object.fromEntries(Object.entries({ fontSize, lineHeight, letterSpacing }).filter(([, value]) => typeof value === 'number').map(([name, value]) => [name, `calc(${value}px * var(--fit, 1))`]))

/** Makes text smaller until it fits its box and its number of lines, as `adjustsFontSizeToFit` does. */
function useFit(host, isOn, smallest) {
  useLayoutEffect(() => {
    const node = host.current
    if (!isOn || !node) return
    let width, height
    const fits = scale => {
      node.style.setProperty('--fit', scale)
      return node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 2
    }
    const fit = () => {
      // Its own size changes with its text, and that isn't a reason to measure again.
      if (Math.abs(node.parentElement.clientWidth - width) < 1 && Math.abs(node.parentElement.clientHeight - height) < 1) return
      ;({ clientWidth: width, clientHeight: height } = node.parentElement)
      if (fits(1)) return
      let low = smallest, high = 1
      for (let step = 0; step < 7; step++) fits((low + high) / 2) ? low = (low + high) / 2 : high = (low + high) / 2
      fits(low)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node.parentElement)
    return () => observer.disconnect()
  })
}

/** What is left of a text whose start or middle is left out to fit. A browser only leaves out an end. */
function useShort(host, children, mode, count) {
  const whole = typeof children === 'string' ? children : Array.isArray(children) && children.every(one => typeof one === 'string' || typeof one === 'number') ? children.join('') : undefined
  const isOn = (mode === 'head' || mode === 'middle') && count > 0 && whole !== undefined
  const [short, setShort] = useState(whole)
  useLayoutEffect(() => {
    const node = host.current
    if (!isOn || !node) return
    const measure = () => {
      const fits = part => {
        node.textContent = part
        return node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight + 2
      }
      const before = node.textContent, next = shorten(whole, mode, fits)
      // React only changes what it put there itself.
      node.textContent = before
      setShort(next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node.parentElement)
    return () => observer.disconnect()
  }, [whole, mode, count, isOn])
  return isOn ? short ?? whole : children
}

/** Only for text that asks for more than `onPress`, because most text asks for nothing. */
const PressableText = forwardRef(({ onLongPress, onPressIn, onPressOut, onPress, delayLongPress, ...props }, ref) => {
  const host = useRef(null)
  const events = usePressEvents(host, { onLongPress, onPressStart: onPressIn, onPressEnd: onPressOut, onPress, delayLongPress: delayLongPress ?? 500, disabled: props.disabled })
  return <Text {...props} {...events} canPress ref={useMergeRefs(host, ref)} />
})

const Text = forwardRef((props, forwardedRef) => {
  if (props.onLongPress || props.onPressIn || props.onPressOut) return <PressableText {...props} ref={forwardedRef} />
  return <PlainText {...props} ref={forwardedRef} />
})
const PlainText = forwardRef((props, forwardedRef) => {
  const { hrefAttrs, numberOfLines, onClick, onPress, selectable, adjustsFontSizeToFit, minimumFontScale, ellipsizeMode, disabled, canPress } = props
  const host = useRef(null), isInText = useContext(TextAncestorContext), fits = useContext(Fits) || !!adjustsFontSizeToFit, { direction } = useLocaleContext()
  useElementLayout(host, props.onLayout)
  useResponder(host, props)
  useFit(host, !!adjustsFontSizeToFit && !isInText, minimumFontScale || 0.1)
  const children = useShort(host, props.children, ellipsizeMode, isInText ? 0 : numberOfLines)
  const press = useCallback(event => {
    if (onClick) onClick(event)
    else if (onPress && !disabled) { event.stopPropagation(); onPress(event) }
  }, [onClick, onPress, disabled])

  const own = props.dir || (props.lang != null ? getLocaleDirection(props.lang) : null), flat = StyleSheet.flatten(props.style)
  const passed = { ...pick(props, forwardedNames), children }
  // The direction of a text is that of its first letters.
  passed.dir = own ?? (isInText ? null : 'auto')
  if (onClick || onPress) passed.onClick = press
  const style = passed.style = [isInText ? inText : text]
  if (!isInText && numberOfLines === 1 && !(typeof children === 'string' && children.includes('\n'))) style.push(line)
  else if (!isInText && numberOfLines > 0) style.push(lines, { WebkitLineClamp: numberOfLines })
  if (!isInText && ellipsizeMode === 'clip') style.push(cut)
  // A font of the app's own has its own height.
  if (!isInText && flat.fontFamily && !fontFor(flat.fontFamily).isSystem) style.push({ lineHeight: 'normal' })
  // It can get narrower than its longest word, which then goes on in the next line.
  if (flat.flex > 0 || flat.flexShrink > 0) style.push({ minWidth: 0 })
  // All of a text that is in another one, as in most links, still says where its lines go.
  if (!isInText && isValidElement(children)) style.push({ textAlign: StyleSheet.flatten(children.props.style)?.textAlign })
  style.push(props.style)
  if (fits) style.push(fitted(adjustsFontSizeToFit && !isInText ? { fontSize: 14, ...flat } : flat))
  if (flat.shadowOpacity > 0) style.push({ boxShadow: 'none', filter: flat.filter, dropShadow: shadowOf(flat) })
  if (selectable) style.push(canSelect)
  if (onPress || canPress) style.push(pressable)

  let component = isInText ? 'span' : 'div'
  if (props.href != null) {
    component = 'a'
    const { download, rel, target } = hrefAttrs ?? {}
    if (download != null) passed.download = download
    if (rel != null) passed.rel = rel
    if (typeof target === 'string') passed.target = target.startsWith('_') ? target : `_${target}`
  }
  passed.ref = useMergeRefs(host, usePlatformMethods(passed), forwardedRef)
  const element = createElement(component, passed, { writingDirection: own || direction })
  if (isInText) return element
  const whole = <TextAncestorContext.Provider value={true}>{element}</TextAncestorContext.Provider>
  return adjustsFontSizeToFit ? <Fits.Provider value={true}>{whole}</Fits.Provider> : whole
})
Text.displayName = 'Text'
Text.propTypes = { style: () => null }
export default Text
