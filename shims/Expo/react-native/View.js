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
import { useShape } from './inside/shape'

// Whether a touch may land below a view is inherited as `--touch`. So a view can leave its own place to what is behind it, and
// what is in it still knows whether something further up allows a touch at all.
addRules(`
.rn-view { align-content: flex-start; align-items: stretch; background-color: transparent; border: 0 solid black; box-sizing: border-box; display: flex; flex-basis: auto; flex-direction: column; flex-shrink: 0; list-style: none; margin: 0; min-height: 0; min-width: 0; padding: 0; position: relative; text-decoration: none; z-index: 0 }
.rn-fit { max-width: 100% }
.rn-in-text { display: inline-flex }
/* What grows starts at the size of what is in it, unless its parent has a size of its own. To a browser, all that scrolls has one. */
.rn-unsized > .rn-grows, .rn-unsized > .flex-1 { flex-basis: auto !important }
/* An animation that changes who gets a touch says so in an attribute, which then counts and not the class from React. */
.rn-through > *, .rn-box-none:where(:not([pointerevents])) > *, [pointerevents=box-none] > * { pointer-events: var(--touch, auto) }
.rn-box-only:where(:not([pointerevents])) > *, [pointerevents=box-only] > * { pointer-events: none; --touch: none }
.rn-through, .rn-box-none, [pointerevents=box-none] { pointer-events: none }
.rn-none:where(:not([pointerevents])), [pointerevents=none] { pointer-events: none; --touch: none }
[pointerevents=auto], [pointerevents=box-only] { pointer-events: var(--touch, auto) }
/* Something in the page, and not React, set this: a package for gestures listens here, or an animation takes the touches away. */
.rn-through[style*="touch-action"] { pointer-events: var(--touch, auto) }
[style*="pointer-events: none"] { --touch: none }
/* Nobody can touch what nobody can see. An animation shows it without React, which then still has it as it was at first. */
.rn-hidden:not([style*="opacity:"]), .rn-view[style*="opacity: 0;"] { pointer-events: none; --touch: none }`)

const view = classed('rn-view'), fit = classed('rn-fit'), inText = classed('rn-in-text'), grows = classed('rn-grows')
const touches = { through: classed('rn-through'), none: classed('rn-none'), hidden: classed('rn-hidden'), 'box-none': classed('rn-box-none'), 'box-only': classed('rn-box-only') }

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
  const passed = pick(props, forwardedNames), flat = StyleSheet.flatten(props.style), shaped = useShape(host, flat)
  const touch = props.pointerEvents ?? flat.pointerEvents, widest = widestOf(flat)
  passed.dir = own
  passed.style = [view, isInText && inText, widest === '100%' && fit, flat.flex > 0 && flat.flexBasis == null && grows, props.style]
  if (widest && widest !== '100%') passed.style.push({ maxWidth: widest })
  if (shaped) passed.style.push(shaped)
  if (flat.pointerEvents) passed.style.push({ pointerEvents: null })
  if (flat.opacity === 0) passed.style.push(touches.hidden)
  if (touch && touch !== 'auto') passed.style.push(touches[touch])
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
