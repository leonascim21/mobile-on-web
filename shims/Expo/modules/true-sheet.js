// The native half of react-native-true-sheet, on the sheets that screens have. Of version 2 as well, which hands over other names.
import { forwardRef, useEffect, useImperativeHandle, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useColorScheme, View } from 'react-native'
import { cssColor, layer } from '../kit/style'
import { glass } from '../made-for'
import { materialOf } from '../native/ExpoBlur'
import { provide, provideViews } from '../react-native/NativeModules'
import { call } from './screens/screen'
import { present } from './screens/sheet'
import './screens/style'

/** Those that are there, the last one on top, and all by their elements. */
const open = [], all = new WeakMap()
const sizes = { small: 0.25, medium: 0.5, large: 1 }, auto = -1, peek = -2
const box = () => document.createElement('div')
/** One sheet, as the screen that the code for those knows. */
class Sheet {
  constructor() { Object.assign(this, { window: box(), props: {}, told: {}, parts: [], index: 0, stack: {} }) }
  say(name, event) { this[name]?.(event) }
  tell(name, event = null) { call(this.told[name], event) }
  get element() { return this.card }
  /** The heights as the app wants them, from parts of the largest to what is in it. */
  stops(whole, bottom) {
    const { detents, sizes: old, maxContentHeight, maxHeight, insetAdjustment = 'automatic' } = this.told, room = insetAdjustment === 'never' ? 0 : bottom, most = Math.min(whole, maxContentHeight || maxHeight || whole)
    const wanted = (detents ?? old ?? [0.5, 1]).map(one => (one === 'auto' ? auto : typeof one === 'string' ? sizes[one] ?? (Number.parseFloat(one) / 100 || 1) : one))
    const own = [...this.parts].reduce((sum, one) => sum + (getComputedStyle(one).position === 'absolute' ? 0 : one.offsetHeight), 0)
    // A bar at the bottom has the phone's own room in it.
    const space = [...this.parts].some(one => one.dataset.inset !== undefined && getComputedStyle(one).position !== 'absolute') ? 0 : room
    this.wanted = wanted
    return this.heights = wanted.map(one => Math.round(Math.min(most, one === auto ? own + space : one === peek ? this.peek() + room : one > 1 ? one : one * whole)))
  }
  peek() { const part = this.card.querySelector('[data-peek]'), header = this.card.querySelector('[data-sheet-header]'); return (header?.offsetHeight ?? 0) + (part?.offsetHeight ?? 80) }
  get detent() { const one = this.wanted?.[this.index] ?? 0; return one < 0 ? this.heights[this.index] / (this.window.offsetHeight || 1) : one }
  get info() { const height = this.isHeld ? this.height : this.heights[this.index]; return { index: this.index, position: this.window.offsetHeight - height, detent: this.detent, value: height } }
  moved(height, whole, heights) {
    const at = heights.findLastIndex(one => one <= height + 0.5), next = heights[at + 1], between = at < 0 ? height / (heights[0] || 1) - 1 : next ? at + (height - heights[at]) / (next - heights[at]) : at
    this.height = height
    this.tell('onPositionChange', { index: between, position: whole - height, detent: height / (whole || 1), realtime: true })
  }
  held(what) { this.isHeld = what !== 'End'; this.tell(`onDrag${what}`, this.info) }
  onWillAppear() {
    const below = open.at(-1)
    open.push(this)
    below?.tell('onWillBlur')
    this.tell('onWillPresent', this.info)
    this.tell('onWillFocus')
    this.below = below
  }
  onAppear() {
    this.isThere = true
    this.below?.tell('onDidBlur')
    this.tell('onDidPresent', this.info)
    this.tell('onPresent', this.info)
    this.tell('onDidFocus')
    this.ready?.()
  }
  onSheetDetentChanged({ index }) {
    const isNew = index !== this.index
    this.index = index
    if (isNew) { this.tell('onDetentChange', this.info); this.tell('onSizeChange', this.info) }
    this.changed?.()
  }
  onNativeDismissCancelled() { this.tell('onDismissAttempt') }
  onWillDisappear() {
    // Those over it go with it.
    for (const one of open.slice(open.indexOf(this) + 1)) one.close(false)
    this.tell('onWillBlur')
    this.tell('onWillDismiss')
    this.below = open[open.indexOf(this) - 1]
    this.below?.tell('onWillFocus')
  }
  onDisappear() {
    if (open.includes(this)) open.splice(open.indexOf(this), 1)
    this.sheet?.clean()
    Object.assign(this, { sheet: undefined, isThere: false })
    this.ready?.()
    this.tell('onDidBlur')
    this.below?.tell('onDidFocus')
    this.tell('onDidDismiss')
    this.tell('onDismiss')
  }
  async open(index, isAnimated = true) {
    if (this.sheet) { console.warn('TrueSheet: sheet is already presented. Use resize() to change detent.'); return }
    Object.assign(this.window.style, { display: '', pointerEvents: '' })
    Object.assign(this, { index, props: { ...this.props, sheetInitialDetentIndex: index } })
    this.window.inert = false
    await new Promise(done => { this.ready = done; this.sheet = present(this, { forget() {} }, isAnimated) })
  }
  async resize(index) {
    if (!this.sheet) { console.warn('TrueSheet: sheet is not presented. Use present() first.'); return }
    if (index !== this.index) await new Promise(done => { this.changed = done; this.sheet.select(index); setTimeout(done, 1500) })
  }
  async close(isAnimated = true) { if (this.sheet) await new Promise(done => { this.closed = done; this.sheet.dismiss(isAnimated, done) }) }
  /** The app took it away. Whoever still waits for it to come or go is done. */
  end() {
    if (open.includes(this)) open.splice(open.indexOf(this), 1)
    this.sheet?.clean()
    this.sheet = undefined
    for (const name of ['ready', 'changed', 'closed']) this[name]?.()
  }
}
const find = element => { const sheet = all.get(element); if (!sheet) throw new Error('No sheet found with tag'); return sheet }
const above = sheet => open.slice(open.indexOf(sheet) + 1), shut = async (list, isAnimated) => { const [first] = list; if (first) await first.close(isAnimated) }
const TrueSheetModule = {
  presentByRef: async (element, index, isAnimated) => find(element).open(index, isAnimated), resizeByRef: async (element, index) => find(element).resize(index),
  dismissByRef: async (element, isAnimated) => find(element).close(isAnimated), dismissStackByRef: async (element, isAnimated) => shut(open.includes(find(element)) ? above(find(element)) : [], isAnimated),
  dismissAll: async isAnimated => shut(open, isAnimated), handleBackPress: async () => {},
}
// There, showing one that is there already makes it another height.
provide({ TrueSheetModule, TrueSheetView: { present: async (element, index) => { const sheet = find(element); await (sheet.sheet ? sheet.resize(index) : sheet.open(index)) }, dismiss: async element => find(element).close() } })

const kebab = tint => tint.replace(/-./g, one => one[1].toUpperCase())
const blurred = (tint, isDark) => { const [blur, [red, green, blue, alpha]] = materialOf(kebab(tint), isDark), backdropFilter = `blur(${blur}px) saturate(1.8)`; return { background: `rgba(${red},${green},${blue},${alpha})`, backdropFilter, WebkitBackdropFilter: backdropFilter } }
const TrueSheetView = forwardRef(function TrueSheetView({ children, style, ...props }, ref) {
  const { detents, sizes: old, initialDetentIndex, initialIndex, initialDetentAnimated = true, initialIndexAnimated = true, dismissible = true, draggable = true, grabber = true, grabberOptions, cornerRadius = -1, dimmed = true, dimmedDetentIndex, dimmedIndex, dimColor, dimOpacity, dimBlur, backgroundColor, background, backgroundBlur, blurTint, detentBackgrounds, testID } = props
  const [sheet] = useState(() => new Sheet()), place = useRef(null), isDark = useColorScheme() === 'dark', [at, setAt] = useState(0), from = dimmed ? (dimmedDetentIndex ?? dimmedIndex ?? 0) - 1 : 99, count = (detents ?? old ?? []).length, first = initialDetentIndex ?? initialIndex ?? -1
  sheet.told = { ...props, onPositionChange: event => { const next = Math.max(0, Math.round(event.nativeEvent.index)); if (detentBackgrounds?.length && next !== at) setAt(next); props.onPositionChange?.(event) } }
  sheet.isFixed = !draggable
  sheet.props = { ...sheet.props, stackPresentation: 'formSheet', gestureEnabled: dismissible, preventNativeDismiss: !dismissible, sheetCornerRadius: cornerRadius ?? -1, sheetLargestUndimmedDetentIndex: Math.min(from, count), statusBarStyle: undefined }
  useImperativeHandle(ref, () => place.current)
  useInsertionEffect(() => { layer().append(sheet.window); return () => sheet.window.remove() }, [])
  useLayoutEffect(() => { sheet.window.className = `rns-window${isDark ? ' rns-dark' : ''}`; if (!sheet.sheet) sheet.window.style.display = 'none' }, [isDark])
  useLayoutEffect(() => {
    all.set(place.current, sheet)
    return () => sheet.end()
  }, [])
  useEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = layer()
    sheet.tell('onContainerSizeChange', { width, height })
    sheet.tell('onMount')
  }, [!!children])
  useEffect(() => { if (first >= 0 && !sheet.sheet) sheet.open(first, initialDetentAnimated && initialIndexAnimated) }, [first])
  useEffect(() => { sheet.sheet?.fit() }, [JSON.stringify(detents ?? old)])
  const own = detentBackgrounds?.[at] ?? {}, tint = own.blur ?? backgroundBlur ?? blurTint, paint = own.color ?? backgroundColor ?? background, solid = paint === undefined || paint === null ? undefined : cssColor(paint)
  const look = tint && tint !== 'none' ? { ...blurred(tint, isDark), ...solid && { background: solid } } : { background: solid ?? (glass ? undefined : isDark ? '#1c1c1e' : '#fff') }
  const { width = 36, height = 5, topMargin = 5, color, cornerRadius: round = -1 } = grabberOptions ?? {}
  return (
    <>
      <div ref={place} style={{ display: 'none' }} />
      {createPortal(
        <>
          <div ref={node => { sheet.dim = node }} className="rns-dim" onClick={() => { if (!dismissible) sheet.tell('onDismissAttempt') }} style={{ background: dimColor ? cssColor(dimColor) : `rgba(0,0,0,${dimOpacity >= 0 ? dimOpacity : 0.2})`, ...dimBlur && dimBlur !== 'none' && blurred(dimBlur, isDark) }} />
          <div ref={node => { sheet.card = node }} className="rns-screen" data-testid={testID} style={look}>
            {grabber ? <div className="rns-grabber" style={{ width, height, marginLeft: -width / 2, top: topMargin, borderRadius: round >= 0 ? round : height / 2, ...color !== undefined && color !== null && { background: cssColor(color) } }} /> : null}
            <div ref={node => { sheet.content = node; if (node) sheet.parts = partsOf(node, !!old) }} className="rns-content">{children}</div>
          </div>
        </>, sheet.window,
      )}
    </>
  )
})
/** What is under each other in a sheet, and so makes it as tall as it is. */
function partsOf(content, isOld) {
  // What is above it in the tree can be without a box.
  const held = isOld ? content.firstElementChild : content.querySelector('[data-sheet-content]')?.parentElement
  if (!held) return []
  if (isOld) Object.assign(held.lastElementChild.style, { position: 'absolute', left: 0, right: 0, bottom: 0 })
  return [...held.children]
}
const marked = name => forwardRef(function Part({ autoBottomInset, children, ...props }, ref) { return <View {...props} ref={ref} dataSet={{ [name]: '', ...autoBottomInset && { inset: '' } }}>{children}{autoBottomInset ? <div style={{ height: 'var(--safe-bottom,0px)' }} /> : null}</View> })
const Overlay = ({ children, style }) => createPortal(<div style={{ position: 'absolute', inset: 0, zIndex: 4000, pointerEvents: 'none', display: 'flex', flexDirection: 'column' }}><View style={[style, { flex: 1 }]} pointerEvents="box-none">{children}</View></div>, layer())
provideViews({ TrueSheetView, TrueSheetContainerView: View, TrueSheetContentView: marked('sheetContent'), TrueSheetHeaderView: marked('sheetHeader'), TrueSheetFooterView: marked('sheetFooter'), TrueSheetPeekView: marked('peek'), TrueSheetOverlayView: Overlay })
