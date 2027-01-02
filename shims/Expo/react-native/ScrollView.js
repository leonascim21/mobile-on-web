import { Children, createContext, forwardRef, useLayoutEffect, useMemo, useRef } from 'react'
import StyleSheet from 'real:react-native-web/dist/exports/StyleSheet'
import useMergeRefs from 'real:react-native-web/dist/modules/useMergeRefs'
import { Pull } from './inside/pull'
import { Scroller } from './inside/scroller'
import { addRules, classed } from './inside/sheet'
import { isForKeyboard } from './taps'
import View from './View'

addRules(`
.rn-scroll { flex-grow: 1; flex-shrink: 1; flex-direction: column; overflow-x: hidden; overflow-y: auto; overflow-anchor: none; overscroll-behavior: contain }
.rn-scroll-x { flex-direction: row; overflow-x: auto; overflow-y: hidden }
.rn-still { overflow: hidden !important }
.rn-content-x { flex-direction: row }
.rn-content-middle { justify-content: center; flex-grow: 1 }
.rn-sticky { position: sticky; top: 0; z-index: 10 }
/* What a list is in gets no taller than the screen, as on a phone, where the list then scrolls. */
[data-has-scroll] { max-height: 100% }`)

const scroll = classed('rn-scroll'), scrollX = classed('rn-scroll-x'), still = classed('rn-still'), contentX = classed('rn-content-x'), contentMiddle = classed('rn-content-middle'), sticky = classed('rn-sticky'), unsized = classed('rn-unsized')
const ScrollViewContext = createContext(null)

/** How much of this view is under the status bar and the home indicator, without what an animation of its screen does right now. */
function underBars(node) {
  let top = 0, left = 0, screen = node
  // A screen that draws bars itself (`data-safe`) counts them from its own edges.
  const around = node.closest('[data-safe]')
  for (let one = node; one && one !== around; one = one.offsetParent) { top += one.offsetTop; left += one.offsetLeft; screen = one }
  const safe = side => parseFloat(getComputedStyle(node).getPropertyValue(`--safe-${side}`)) || 0, { clientWidth, clientHeight } = around ?? document.documentElement
  return { top: Math.max(0, safe('top') - top), left: Math.max(0, safe('left') - left), bottom: Math.max(0, top + node.offsetHeight - clientHeight + safe('bottom')), right: Math.max(0, left + node.offsetWidth - clientWidth + safe('right')) }
}

/** Headers that stick to the top, each pushed away by the next one. */
function pushHeaders(node, headers) {
  const all = [...headers.entries()].sort(([a], [b]) => a - b).map(([, header]) => header).filter(Boolean), top = node.getBoundingClientRect().top
  const places = all.map(header => header.getBoundingClientRect().top - top - (header.pushed ?? 0)), heights = all.map(header => header.offsetHeight)
  for (const [index, header] of all.entries()) {
    const pushed = index + 1 < all.length && places[index] < 1 ? Math.min(0, Math.max(0, places[index + 1]) - heights[index]) : 0
    if (pushed === (header.pushed ?? 0)) continue
    header.pushed = pushed
    header.style.translate = pushed ? `0 ${pushed}px` : ''
  }
}

const ScrollView = forwardRef((props, forwardedRef) => {
  const {
    children, style, contentContainerStyle, horizontal, centerContent, stickyHeaderIndices, refreshControl, scrollEnabled, contentInset, contentInsetAdjustmentBehavior, contentOffset, maintainVisibleContentPosition,
    onContentSizeChange, onScroll, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollBegin, onMomentumScrollEnd, onScrollToTop, onScrollAnimationEnd, innerViewRef, scrollViewRef, experimental_endDraggingSensitivityMultiplier,
    alwaysBounceHorizontal, alwaysBounceVertical, automaticallyAdjustContentInsets, automaticallyAdjustKeyboardInsets, automaticallyAdjustsScrollIndicatorInsets, bounces, bouncesZoom, canCancelContentTouches, decelerationRate, directionalLockEnabled,
    disableIntervalMomentum, disableScrollViewPanResponder, endFillColor, fadingEdgeLength, indicatorStyle, invertStickyHeaders, keyboardDismissMode, keyboardShouldPersistTaps, maximumZoomScale, minimumZoomScale, nestedScrollEnabled, overScrollMode,
    pagingEnabled, persistentScrollbar, pinchGestureEnabled, scrollEventThrottle, scrollIndicatorInsets, scrollPerfTag, scrollsToTop, scrollToOverflowEnabled, showsHorizontalScrollIndicator, showsVerticalScrollIndicator, snapToAlignment, snapToEnd,
    snapToInterval, snapToOffsets, snapToStart, StickyHeaderComponent, stickyHeaderHiddenOnScroll, zoomScale, removeClippedSubviews,
    ...others
  } = props
  const host = useRef(null), content = useRef(null), scroller = useRef(null), headers = useRef(new Map()), seen = useRef(null), offset = useRef(undefined), sized = useRef(null)

  useLayoutEffect(() => {
    const node = host.current
    // A screen that was hidden comes back with the same element.
    const one = scroller.current ??= new Scroller(node, content.current, props)
    one.add()
    Object.assign(node, {
      scrollTo(y, x, animated) {
        const to = typeof y === 'object' ? y : { x, y, animated }, isX = one.props.horizontal
        one.scrollTo((isX ? to?.x : to?.y) ?? 0, to?.animated !== false && to?.behavior !== 'auto' && to?.behavior !== 'instant')
      },
      scrollToEnd: options => one.scrollTo(Infinity, options?.animated !== false),
      flashScrollIndicators: () => one.showBar(),
      setScrolls: can => { one.props = { ...one.props, scrollEnabled: can }; node.classList.toggle('rn-still', !can) },
      getScrollResponder: () => node, getScrollableNode: () => node, getNativeScrollRef: () => node, getInnerViewNode: () => content.current, getInnerViewRef: () => content.current,
      scrollResponderScrollTo: (x, y, animated) => node.scrollTo(typeof x === 'object' ? x : { x, y, animated }), scrollResponderScrollToEnd: options => node.scrollToEnd(options), scrollResponderFlashScrollIndicators: () => one.showBar(),
      scrollResponderZoomTo() {}, scrollResponderScrollNativeHandleToKeyboard() {},
    })
    if (!horizontal) {
      const around = []
      let above = node.parentElement
      // What is placed absolutely is as tall as what is in it, as a bottom sheet is.
      for (; above && above.id !== 'root' && !above.classList.contains('rn-scroll') && !('hasScroll' in above.dataset) && getComputedStyle(above).position !== 'absolute'; above = above.parentElement) if (above.classList.contains('rn-view')) around.push(above)
      // In another one there is as much room as it takes.
      if (!above?.classList.contains('rn-scroll')) for (const one of around) one.dataset.hasScroll = ''
    }
    const observer = new ResizeObserver(() => sized.current?.())
    observer.observe(node)
    observer.observe(content.current)
    // Bars that change without a change of size.
    const bars = () => sized.current?.()
    window.addEventListener('safearea', bars)
    return () => { observer.disconnect(); window.removeEventListener('safearea', bars); one.remove() }
  }, [])

  // After every render, because what is in it can have changed.
  useLayoutEffect(() => {
    const one = scroller.current, node = host.current, inner = content.current
    one.props = props
    const arrange = () => {
      const bars = underBars(node), isFirst = !horizontal && node.closest('[data-scrolls]')?.querySelector('.rn-scroll:not(.rn-scroll-x)') === node, adjusts = isFirst || contentInsetAdjustmentBehavior === 'always' || (!horizontal && (contentInsetAdjustmentBehavior === 'automatic' || contentInsetAdjustmentBehavior === 'scrollableAxes'))
      const { top = 0, left = 0, bottom = 0, right = 0 } = contentInset ?? {}, isAtStart = one.at <= 0
      const [before, after] = horizontal ? [left + (adjusts ? bars.left : 0), right + (adjusts ? bars.right : 0)][one.side < 0 ? 'reverse' : 'slice']() : [top + (adjusts ? bars.top : 0), bottom + (adjusts ? bars.bottom : 0)]
      one.safe = automaticallyAdjustsScrollIndicatorInsets === false ? undefined : horizontal ? [bars.left, bars.right] : [bars.top, bars.bottom]
      if (before !== one.before || after !== one.after) {
        const { at } = one
        inner.style[horizontal ? 'marginInlineStart' : 'marginTop'] = before ? `${before}px` : ''
        inner.style[horizontal ? 'marginInlineEnd' : 'marginBottom'] = after ? `${after}px` : ''
        if (!isAtStart) one.place(at + before - one.before)
        Object.assign(one, { before, after })
      }
      one.mark()
      if (headers.current.size) pushHeaders(node, headers.current)
    }
    one.onMove = () => {
      if (headers.current.size) pushHeaders(node, headers.current)
      if (maintainVisibleContentPosition) remember()
    }
    arrange()
    sized.current = arrange

    const wanted = contentOffset && (horizontal ? contentOffset.x : contentOffset.y)
    if (wanted !== undefined && wanted !== offset.current) one.scrollTo(offset.current = wanted, false)

    // What was on top stays where it was, even if something came before it.
    const remember = () => {
      const from = maintainVisibleContentPosition.minIndexForVisible ?? 0, side = horizontal ? 'left' : 'top', edge = node.getBoundingClientRect()[side]
      const first = [...inner.children].slice(from).find(child => child.getBoundingClientRect()[horizontal ? 'right' : 'bottom'] > edge)
      seen.current = first && { first, place: first[horizontal ? 'offsetLeft' : 'offsetTop'] }
    }
    if (maintainVisibleContentPosition) {
      const { first, place } = seen.current ?? {}, { autoscrollToTopThreshold } = maintainVisibleContentPosition
      if (first?.isConnected && one.holder === undefined) {
        const moved = first[horizontal ? 'offsetLeft' : 'offsetTop'] - place, { offset: before } = one
        if (Math.abs(moved) > 0.5) {
          one.place(one.at + moved)
          if (autoscrollToTopThreshold != null && before <= autoscrollToTopThreshold) one.scrollTo(0, true)
        }
      }
      remember()
    }
  })

  const pull = useMemo(() => ({
    watch: listener => { scroller.current.watchers.add(listener); return () => scroller.current.watchers.delete(listener) },
    hold: points => scroller.current.hold(points),
  }), [])
  const sticks = !horizontal && stickyHeaderIndices?.length ? new Set(stickyHeaderIndices) : undefined
  if (!sticks) headers.current.clear()
  const inside = sticks ? Children.toArray(children).map((child, index) => (sticks.has(index)
    ? <View key={child.key ?? index} collapsable={false} style={sticky} ref={node => { if (node) headers.current.set(index, node); else headers.current.delete(index) }}>{child}</View> : child)) : children

  const own = StyleSheet.flatten(contentContainerStyle) ?? {}, along = own.flexDirection ?? (horizontal ? 'row' : 'column')
  const isSized = own.flex > 0 || own.flexBasis != null || own.$$css || along.startsWith('row') !== !!horizontal || own[horizontal ? 'width' : 'height'] != null

  // Whether a touch belongs to a list as soon as it starts is up to the list, on a phone as well, whatever is asked of it.
  return (
    <ScrollViewContext.Provider value={horizontal ? horizontalContext : verticalContext}>
      <View {...others} dataSet={{ ...others.dataSet, taps: keyboardShouldPersistTaps }} collapsable={false} onStartShouldSetResponder={undefined} onStartShouldSetResponderCapture={isForKeyboard} ref={useMergeRefs(host, forwardedRef, scrollViewRef)} style={[scroll, horizontal && scrollX, style, scrollEnabled === false && still]}>
        {refreshControl && <Pull.Provider value={pull}>{refreshControl}</Pull.Provider>}
        <View collapsable={false} ref={useMergeRefs(content, innerViewRef)} onLayout={onContentSizeChange && (({ nativeEvent: { layout } }) => onContentSizeChange(layout.width, layout.height))}
          style={[{ maxWidth: 'none' }, !isSized && unsized, horizontal && contentX, centerContent && contentMiddle, contentContainerStyle]}>{inside}</View>
      </View>
    </ScrollViewContext.Provider>
  )
})
const horizontalContext = { horizontal: true }, verticalContext = { horizontal: false }
ScrollView.displayName = 'ScrollView'
ScrollView.Context = ScrollViewContext
export default ScrollView
