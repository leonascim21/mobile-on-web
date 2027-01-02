// The view of react-native-web, with the touches and the sizes of an iPhone. Made after its exports/View.
import { forwardRef, useContext, useRef } from 'react'
import createElement from 'real:react-native-web/dist/exports/createElement'
import StyleSheet from 'real:react-native-web/dist/exports/StyleSheet'
import TextAncestorContext from 'real:react-native-web/dist/exports/Text/TextAncestorContext'
import * as forwarded from 'real:react-native-web/dist/modules/forwardedProps'
import pick from 'real:react-native-web/dist/modules/pick'
import useElementLayout from './inside/useElementLayout'
import useMergeRefs from 'real:react-native-web/dist/modules/useMergeRefs'
import usePlatformMethods from 'real:react-native-web/dist/modules/usePlatformMethods'
import { getLocaleDirection, isRTL, useLocaleContext } from './inside/direction'
import { isLayoutOnly, widestOf } from './inside/layout'
import './inside/scroller'
import { shadowOf } from './inside/style'
import { addRules, classed } from './inside/sheet'
import { useResponder } from './inside/responder'

// Whether a touch may land below a view is inherited as `--touch`. So a view can leave its own place to what is behind it, and
// what is in it still knows whether something further up allows a touch at all.
addRules(`
.rn-view { align-content: flex-start; align-items: stretch; background-color: transparent; border: 0 solid black; box-sizing: border-box; display: flex; flex-basis: auto; flex-direction: column; flex-shrink: 0; list-style: none; margin: 0; min-height: 0; min-width: 0; padding: 0; position: relative; text-decoration: none; z-index: 0 }
.rn-fit { max-width: 100% }
.rn-in-text { display: inline-flex }
.rn-through > *, .rn-box-none > * { pointer-events: var(--touch, auto) }
.rn-box-only > * { pointer-events: none; --touch: none }
.rn-through, .rn-box-none { pointer-events: none }
.rn-none, [pointerevents=none] { pointer-events: none; --touch: none }
[pointerevents=auto] { pointer-events: auto; --touch: auto }
/* Something in the page, and not React, set this: a package for gestures listens here, or an animation takes the touches away. */
.rn-through[style*="touch-action"] { pointer-events: var(--touch, auto) }
[style*="pointer-events: none"] { --touch: none }
/* Nobody can touch what nobody can see. */
.rn-view[style*="opacity: 0;"] { pointer-events: none; --touch: none }`)

const view = classed('rn-view'), fit = classed('rn-fit'), inText = classed('rn-in-text')
const touches = { through: classed('rn-through'), none: classed('rn-none'), 'box-none': classed('rn-box-none'), 'box-only': classed('rn-box-only') }

const forwardedNames = { ...forwarded.defaultProps, ...forwarded.accessibilityProps, ...forwarded.clickProps, ...forwarded.focusProps, ...forwarded.keyboardProps, ...forwarded.mouseProps, ...forwarded.touchProps, ...forwarded.styleProps, href: true, lang: true, onScroll: true, onWheel: true, pointerEvents: false }

/** In a row that scrolls and starts on the right, places count from there, as what is scrolled does. */
const fromStart = (host, listener) => event => {
  const { layout } = event.nativeEvent, row = host.current?.parentElement
  if (row?.classList.contains('rn-content-x')) layout.x = row.offsetWidth - layout.x - layout.width
  listener(event)
}

const View = forwardRef((props, forwardedRef) => {
  const { hrefAttrs, onLayout } = props, host = useRef(null)
  const isInText = useContext(TextAncestorContext), { direction } = useLocaleContext()
  useElementLayout(host, onLayout && isRTL() ? fromStart(host, onLayout) : onLayout)
  useResponder(host, props)

  const own = props.dir || (props.lang != null ? getLocaleDirection(props.lang) : null)
  const passed = pick(props, forwardedNames), flat = StyleSheet.flatten(props.style)
  const touch = props.pointerEvents ?? flat.pointerEvents, widest = widestOf(flat)
  passed.dir = own
  passed.style = [view, isInText && inText, widest === '100%' && fit, props.style]
  if (widest && widest !== '100%') passed.style.push({ maxWidth: widest })
  if (flat.pointerEvents) passed.style.push({ pointerEvents: null })
  if (flat.opacity === 0) passed.style.push(touches.none)
  else if (touch && touch !== 'auto') passed.style.push(touches[touch])
  else if (isLayoutOnly(props, flat)) passed.style.push(touches.through)
  if (flat.overflow === 'scroll') passed.style.push({ overflow: 'hidden' })
  if (flat.shadowOpacity > 0) {
    const shadow = shadowOf(flat), background = flat.backgroundColor ?? flat.backgroundImage ?? flat.experimental_backgroundImage
    // It is the shadow of what there is to see, and without a background that is what is in the view.
    if (!background || background === 'transparent') passed.style.push({ boxShadow: 'none', filter: flat.filter, dropShadow: shadow })
    else if (!flat.boxShadow) passed.style.push({ boxShadow: shadow })
  }

  let component = 'div'
  if (props.href != null) {
    component = 'a'
    const { download, rel, target } = hrefAttrs ?? {}
    if (download != null) passed.download = download
    if (rel != null) passed.rel = rel
    if (typeof target === 'string') passed.target = target.startsWith('_') ? target : `_${target}`
  }
  passed.ref = useMergeRefs(host, usePlatformMethods(passed), forwardedRef)
  return createElement(component, passed, { writingDirection: own || direction })
})
View.displayName = 'View'
export default View
