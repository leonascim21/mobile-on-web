// What a UIScrollView does that a browser doesn't: it follows a mouse as it does a finger, it can be pulled past its ends, and it
// says when it is dragged and when it comes to rest. A finger on a real phone still scrolls as the browser has it.
import { getResponderNode, terminateResponder } from 'real:react-native-web/dist/modules/useResponderEvents/ResponderSystem'
import { isRTL } from './direction'
import { cancelGestures, hasGesture, hasGestureActive, isGestureActive, isGestureWaiting } from './gestures'
import { glide, landing, rateOf, restOf, restsOf, speedOf, stretched, unstretched } from './physics'
import { hasTouch } from './responder'

const all = new WeakMap()
/** The browser's own, because on the element they get React Native's numbers. */
const plain = Object.fromEntries(['scrollTop', 'scrollLeft'].map(name => [name, Object.getOwnPropertyDescriptor(Element.prototype, name)]))
/** Safari on an iPhone pulls past the ends by itself. */
const isSafari = CSS.supports('-webkit-touch-callout', 'none')
/** How far a finger goes before this scrolls, and before react-native-gesture-handler takes it for a gesture, which hears of it first. */
const slop = 10, gestureSlop = 15

export class Scroller {
  /** How far past its start (less than 0) or its end it is pulled. */
  over = 0
  /** What is around the content: before it and after it. */
  before = 0
  after = 0
  /** How far down a RefreshControl keeps the content. */
  held = 0
  watchers = new Set()
  state = 'rest'
  touches = { touchstart: new Set(), touchmove: new Set(), touchend: new Set() }

  constructor(node, content, props) {
    Object.assign(this, { node, content, props })
    for (const name of ['scrollTop', 'scrollLeft']) {
      const isAxis = () => name === this.axis.scroll
      Object.defineProperty(node, name, {
        configurable: true,
        get: () => (isAxis() ? this.offset : plain[name].get.call(node)),
        set: value => { isAxis() ? this.place(value + this.before) : plain[name].set.call(node, value) },
      })
    }
    node.addEventListener('scroll', this.scrolled)
    node.addEventListener('touchstart', this.touched, { passive: true })
    node.addEventListener('touchend', this.released, { passive: true })
    node.addEventListener('touchcancel', this.released, { passive: true })
    node.addEventListener('wheel', this.wheeled, { passive: true })
    node.addEventListener('scrollend', this.rested)
    node.addEventListener = (name, listener, options) => { this.touches[name]?.add(listener); EventTarget.prototype.addEventListener.call(node, name, listener, options) }
    node.removeEventListener = (name, listener, options) => { this.touches[name]?.delete(listener); EventTarget.prototype.removeEventListener.call(node, name, listener, options) }
  }

  /** Packages keep a finger from scrolling with listeners on the element, as a bottom sheet does. A mouse asks the same ones. */
  asks(type, { clientX, clientY }) {
    let isKept = false
    // Without changed touches react-native-gesture-handler 2.16 does nothing with it: it follows the mouse by itself.
    const event = { type, target: this.node, currentTarget: this.node, touches: type === 'touchend' ? [] : [{ clientX, clientY }], changedTouches: [], cancelable: true, preventDefault() { isKept = true }, stopPropagation() {} }
    for (const listener of this.touches[type]) listener.call(this.node, event)
    return isKept
  }

  add() { all.set(this.node, this) }
  remove() {
    this.stop()
    clearTimeout(this.timer)
    clearTimeout(this.fading)
    this.bar?.parentNode.remove()
    all.delete(this.node)
  }

  get axis() {
    return this.props.horizontal ? { scroll: 'scrollLeft', range: 'scrollWidth', size: 'clientWidth', move: 'x', margin: 'marginInlineEnd' } : { scroll: 'scrollTop', range: 'scrollHeight', size: 'clientHeight', move: 'y', margin: 'marginBottom' }
  }
  /** Less than 0 where more to the left is further on. What is scrolled is always counted from the start. */
  get side() { return this.props.horizontal && isRTL() ? -1 : 1 }
  get size() { return this.node[this.axis.size] }
  /** How far it can scroll. Not asked for while it is pulled, because the page then counts that as well. */
  get range() {
    if (!this.over) this.known = Math.max(0, this.node[this.axis.range] - this.size)
    return this.known ?? 0
  }
  get scrolledBy() { return this.side * plain[this.axis.scroll].get.call(this.node) }
  get at() { return this.over > 0 && this.range ? this.range + this.over : this.scrolledBy + this.over }
  /** React Native's `contentOffset`, which is 0 where the content itself starts. */
  get offset() { return this.at - this.before }

  /** Scrolls there at once. Outside of the ends it shows the content pulled. */
  place(at) {
    const { range, node, content, axis, side } = this, over = at < 0 ? at : at > range ? at - range : 0
    // More room after long content, because moving it up would leave less to scroll. Anything else just moves.
    const room = over > 0 && range > 0
    if (over !== this.over) {
      content.style[axis.margin] = room || this.after ? `${this.after + (room ? over : 0)}px` : ''
      content.style.translate = over && !room ? (axis.move === 'x' ? `${-over * side}px 0` : `0 ${-over}px`) : ''
      this.over = over
      plain[axis.scroll].set.call(node, side * (room ? at : Math.min(range, Math.max(0, at))))
      // The page only tells when it scrolls itself.
      if (!room) node.dispatchEvent(new Event('scroll'))
    } else plain[axis.scroll].set.call(node, side * at)
  }

  /** Lets a movement run. `then` is for when it came to its end, not for when something stopped it. */
  run({ length, at }, then) {
    this.stop()
    const start = performance.now()
    const step = () => {
      const time = performance.now() - start
      if (time >= length) { this.frame = 0; this.place(at(length)); this.free(); then?.() }
      else { this.place(at(time)); this.frame = requestAnimationFrame(step) }
    }
    this.node.style.scrollSnapType = 'none'
    this.frame = requestAnimationFrame(step)
  }
  stop() {
    if (!this.frame) return false
    cancelAnimationFrame(this.frame)
    this.frame = 0
    if (this.state === 'jump') this.state = 'rest'
    return true
  }
  /** Lets the browser stop at the places again. */
  free() { if (!this.holder) this.node.style.scrollSnapType = this.snaps ?? '' }

  scrollTo(offset, isAnimated) {
    const from = this.at, to = Math.min(Math.max(-this.held, offset + this.before), this.range)
    if (!isAnimated || Math.abs(to - from) < 0.5) { this.stop(); this.node.style.scrollSnapType = 'none'; this.place(to); this.free(); return }
    const length = 300
    this.stop()
    this.state = 'jump'
    this.run({ length, at: time => { const part = time / length; return from + (to - from) * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2) } }, () => { this.state = 'rest'; this.tell('onMomentumScrollEnd') })
  }

  hold(points) {
    this.held = points
    if (!this.holder && this.at < 0 && this.at !== -points) this.run(glide({ from: this.at, speed: 0, rate: 0.998, to: -points, low: 0, high: this.range }))
  }

  /** A mouse took hold of it, or a finger where the browser doesn't scroll. */
  grab(pointer, time) {
    this.stop()
    this.holder = pointer
    this.node.style.scrollSnapType = 'none'
    this.start = this.from = this.at
    this.pointer = pointer
    // Where a finger would be that pulled it this far.
    if (this.at < -this.held || this.at > this.range) this.start = this.at < 0 ? unstretched(this.at, this.size) : this.range + unstretched(this.at - this.range, this.size)
    this.samples = [{ time, at: this.at }]
    this.begin()
  }
  drag(pointer, time) {
    const { range, size, held, props } = this, low = -held
    if (this.stop()) this.state = 'drag'
    let at = this.start - (pointer - this.pointer)
    if (at < low) at = props.bounces === false ? low : low + stretched(at - low, size)
    else if (at > range) at = props.bounces === false ? range : range + stretched(at - range, size)
    this.place(at)
    this.samples.push({ time, at: this.at })
    if (this.samples.length > 30) this.samples.shift()
  }
  drop(time) {
    const { at, range, size, props, before } = this, speed = speedOf(this.samples, time), rate = rateOf(props.decelerationRate)
    const isSent = this.state === 'jump'
    this.holder = undefined
    const target = landing(at, speed, rate), isOut = at < 0 || at > range
    const rest = isOut ? undefined : restOf(props, { at: at - before, from: this.from - before, target: target - before, speed, size, end: Math.max(0, range - before - this.after) })
    const to = rest === undefined ? undefined : Math.min(range, rest + before)
    this.end(speed, to ?? Math.min(Math.max(0, target), range))
    // Where the app sends it as a finger lets go is where it goes on a phone.
    if (isSent && this.frame) { this.state = 'jump'; return }
    if (this.state === 'jump' || this.at !== at) return
    // Asked only now: a RefreshControl holds on to the content when it is let go.
    const low = at < 0 ? -this.held : 0
    const way = glide({ from: at, speed, rate, to, low, high: range, bounces: props.bounces !== false })
    if (!way.length || (to !== undefined && Math.abs(to - at) < 0.5) || (!isOut && !speed && to === undefined)) { this.free(); return }
    this.state = 'glide'
    this.tell('onMomentumScrollBegin')
    this.run(way, this.rest)
  }
  rest = () => { this.state = 'rest'; this.tell('onMomentumScrollEnd') }

  begin() {
    this.state = 'drag'
    if (this.props.keyboardDismissMode && this.props.keyboardDismissMode !== 'none' && document.activeElement?.matches('input, textarea, [contenteditable]')) document.activeElement.blur()
    this.tell('onScrollBeginDrag')
  }
  /** In points per millisecond, as an iPhone says it. */
  end(speed, target) {
    const { move } = this.axis
    this.state = 'rest'
    this.tell('onScrollEndDrag', { velocity: { x: 0, y: 0, [move]: speed }, targetContentOffset: { x: 0, y: 0, [move]: target - this.before } })
    for (const watcher of this.watchers) watcher({ pulled: Math.max(0, -this.at), isHeld: false })
  }

  touched = event => {
    const { state } = this
    if (this.stop()) { this.free(); if (state !== 'rest') this.rest() }
    this.isTouched = true
    this.samples = [{ time: event.timeStamp, at: this.at }]
  }
  released = event => {
    this.isTouched = event.touches.length > 0
    if (this.isTouched || this.holder !== undefined || this.state !== 'drag') return
    const speed = speedOf(this.samples, event.timeStamp)
    this.end(speed, Math.min(Math.max(0, landing(this.at, speed, 0.998)), this.range))
    this.state = 'glide'
    this.tell('onMomentumScrollBegin')
    this.wait()
  }
  wheeled = () => { if (this.stop()) this.free() }
  wait() { clearTimeout(this.timer); this.timer = setTimeout(this.rested, 150) }
  /** The page has come to rest after it scrolled by itself. */
  rested = () => {
    clearTimeout(this.timer)
    if (this.frame || this.holder !== undefined || this.isTouched) return
    if (this.isWheel) {
      this.isWheel = false
      this.end(0, this.at)
      this.tell('onMomentumScrollBegin')
      this.rest()
    } else if (this.state === 'glide') this.rest()
    this.emit(true)
  }

  scrolled = event => {
    if (event.target !== this.node) return
    const isOwn = this.frame || this.holder !== undefined || this.state === 'jump'
    if (!isOwn) {
      if (this.isTouched) {
        this.samples.push({ time: event.timeStamp, at: this.at })
        if (this.samples.length > 30) this.samples.shift()
        // What was still on its way to the page when the finger stopped it is no drag.
        if (this.state !== 'drag' && this.at !== this.samples[0].at) this.begin()
      } else if (this.state === 'rest' && this.hasWheel()) { this.isWheel = true; this.begin() }
      this.wait()
    }
    this.emit()
    this.showBar()
    for (const watcher of this.watchers) watcher({ pulled: Math.max(0, -this.at), isHeld: this.holder !== undefined || !!this.isTouched })
  }
  hasWheel() { return performance.now() - lastWheel < 200 }

  emit(isLast) {
    const { props } = this, now = performance.now()
    if (isLast && !this.isLate) return
    // A phone tells of every frame for numbers up to 16.
    this.isLate = props.scrollEventThrottle > 17 && now - this.told < props.scrollEventThrottle
    if (this.isLate && !isLast) return this.wait()
    this.isLate = false
    this.told = now
    this.onMove?.()
    this.tell('onScroll')
  }

  tell(name, more) {
    const listener = this.props[name]
    if (listener) listener(this.event(more))
  }
  event(more) {
    const { node, content, before, after, offset } = this, { horizontal, contentInset } = this.props, across = plain[horizontal ? 'scrollTop' : 'scrollLeft'].get.call(node)
    return {
      nativeEvent: {
        contentOffset: horizontal ? { x: offset, y: across } : { x: across, y: offset },
        contentSize: { width: content.offsetWidth, height: content.offsetHeight }, layoutMeasurement: { width: node.offsetWidth, height: node.offsetHeight },
        contentInset: { top: 0, left: 0, bottom: 0, right: 0, ...contentInset, ...horizontal ? { left: before, right: after } : { top: before, bottom: after } }, zoomScale: 1, target: node, ...more,
      },
      target: node, currentTarget: node, timeStamp: Date.now(), persist() {}, preventDefault() {}, stopPropagation() {}, isDefaultPrevented: () => false, isPropagationStopped: () => false,
    }
  }

  /** Where the browser has to stop by itself, for a finger or a wheel: a mark at each place. */
  mark() {
    const { props, content, node } = this, rests = restsOf(props, this.size, Math.max(0, this.range - this.before - this.after)), { move } = this.axis, key = `${move} ${rests}`
    if (key === this.marked) return
    this.marked = key
    this.marks?.remove()
    this.marks = undefined
    this.snaps = rests.length ? `${move} ${props.snapToOffsets && (props.snapToEnd === false || props.snapToStart === false) ? 'proximity' : 'mandatory'}` : ''
    if (rests.length) {
      const isStrict = props.disableIntervalMomentum || (props.pagingEnabled && !props.snapToInterval && !props.snapToOffsets), marks = document.createElement('div')
      marks.style.cssText = 'position:absolute;top:0;inset-inline-start:0;visibility:hidden;pointer-events:none'
      marks.append(...rests.map(place => {
        const mark = document.createElement('div')
        mark.style.cssText = `position:absolute;${move === 'x' ? 'inset-inline-start' : 'top'}:${place}px;width:1px;height:1px;scroll-snap-align:start;${isStrict ? 'scroll-snap-stop:always' : ''}`
        return mark
      }))
      content.append(marks)
      this.marks = marks
    }
    if (!this.frame && this.holder === undefined) node.style.scrollSnapType = this.snaps
  }

  /** The thin bar that shows for a moment where the content is. */
  showBar() {
    const { props, node, range, size, side } = this, isX = !!props.horizontal
    if ((isX ? props.showsHorizontalScrollIndicator : props.showsVerticalScrollIndicator) === false || range < 1) return
    if (!this.bar?.isConnected) {
      const place = document.createElement('div')
      place.style.cssText = `position:sticky;flex:none;z-index:99;pointer-events:none;${isX ? 'inset-inline-end:0;width:0;align-self:stretch' : 'bottom:0;height:0'}`
      this.bar = document.createElement('div')
      this.bar.style.cssText = `position:absolute;border-radius:2px;transition:opacity .25s;opacity:0;${isX ? 'inset-inline-start:0;bottom:3px;height:3px' : 'top:0;right:3px;width:3px'}`
      place.append(this.bar)
      node.append(place)
    }
    const insets = props.scrollIndicatorInsets ?? {}, first = 3 + Math.max(insets[isX ? 'left' : 'top'] ?? 0, this.safe?.[0] ?? 0), last = 3 + Math.max(insets[isX ? 'right' : 'bottom'] ?? 0, this.safe?.[1] ?? 0)
    const track = size - first - last, { over } = this, whole = Math.max(36, track * size / (range + size)), length = Math.max(8, whole - Math.abs(over))
    const from = first + (over < 0 ? 0 : over > 0 ? track - length : (track - length) * Math.min(1, Math.max(0, this.at) / range)) - size
    Object.assign(this.bar.style, {
      [isX ? 'width' : 'height']: `${length}px`, transform: isX ? `translateX(${side * from}px)` : `translateY(${from}px)`, opacity: 1,
      background: props.indicatorStyle === 'white' ? 'rgba(255,255,255,.5)' : props.indicatorStyle === 'black' ? 'rgba(0,0,0,.35)' : 'light-dark(rgba(0,0,0,.35), rgba(255,255,255,.5))',
    })
    clearTimeout(this.fading)
    this.fading = setTimeout(this.hideBar, 600)
  }
  hideBar = () => {
    if (this.holder !== undefined || this.frame) this.fading = setTimeout(this.hideBar, 600)
    else if (this.bar) this.bar.style.opacity = 0
  }
}

// One set of listeners for all of them. They come after those of the page's own elements, which can have the pointer first.
let lastWheel = -1000, press, eatsClick = false
window.addEventListener('mousedown', event => { if (!event.button) down(event, event) })
window.addEventListener('mousemove', event => { if (press && !event.buttons) up(event); else move(event, event) })
window.addEventListener('touchstart', event => { if (event.touches.length === 1) down(event, event.touches[0], true); else press = undefined }, { passive: true })
window.addEventListener('touchmove', event => move(event, event.touches[0]), { passive: true })
for (const name of ['touchend', 'touchcancel', 'blur']) window.addEventListener(name, up)
// Once something scrolls, nothing else follows the pointer.
window.addEventListener('mousemove', event => { if (press?.owner && event.buttons) { event.stopImmediatePropagation(); move(event, event) } }, true)
window.addEventListener('mouseup', up, true)
window.addEventListener('wheel', () => { lastWheel = performance.now() }, { passive: true, capture: true })
window.addEventListener('dragstart', event => { if (press) event.preventDefault() }, true)
window.addEventListener('pointerdown', event => { eatsClick = false; halt(event) }, true)
for (const name of ['mousedown', 'touchstart']) window.addEventListener(name, event => { if (eatsClick) { event.stopImmediatePropagation(); if (name === 'mousedown') down(event, event) } }, { capture: true, passive: true })
window.addEventListener('click', event => {
  if (!eatsClick) return
  eatsClick = false
  event.preventDefault()
  event.stopImmediatePropagation()
}, true)

const chainOf = event => event.composedPath().map(node => all.get(node)).filter(Boolean)

/** A touch on content that still moves only stops it. */
function halt(event) {
  for (const one of chainOf(event)) {
    if (one.state !== 'glide' || !one.stop()) continue
    one.free()
    one.rest()
    eatsClick = true
    event.stopImmediatePropagation()
  }
}

function down(event, { clientX, clientY }, isTouch = false) {
  press = undefined
  // With this an element says that it has the pointer for itself.
  if (event.defaultPrevented || event.target.closest?.('input, textarea, select, [contenteditable]')) return
  press = { x: clientX, y: clientY, target: event.target, chain: chainOf(event), isTouch }
  if (!isTouch) for (const one of press.chain) one.asks('touchstart', event)
}

/** Whether something between the pointer and this view keeps it from scrolling this way, as `touch-action` does. */
function isKept(scroller, { target, isTouch }) {
  const other = scroller.props.horizontal ? 'pan-y' : 'pan-x'
  let hasOwn = false
  for (let node = target; node && node !== scroller.node; node = node.parentElement) {
    if (hasGesture(node)) { hasOwn = true; continue }
    const action = getComputedStyle(node).touchAction
    if (action === 'none' || action === other) return true
  }
  // The browser scrolls for a finger, except where a gesture listens, and past an end where it does nothing.
  return isTouch && !hasOwn && (isSafari || !scroller.watchers.size)
}

const isFlipped = ({ node }, isX) => { const { transform } = getComputedStyle(node); return transform.startsWith('matrix') && Number(transform.slice(7, -1).split(',')[isX ? 0 : 3]) < 0 }

function move(event, { clientX, clientY }) {
  if (!press) return
  const { owner } = press
  if (owner) return void owner.drag(owner.sign * (owner.props.horizontal ? clientX : clientY), event.timeStamp)
  const x = clientX - press.x, y = clientY - press.y, isFar = Math.max(Math.abs(x), Math.abs(y)) >= slop, node = press.chain[0]?.node
  if (!press.isTaken && hasGestureActive()) {
    press.isTaken = true
    if (getResponderNode()) terminateResponder()
  }
  // What is around it has to be quicker than it to get the pointer.
  if (press.isLeft || !node || hasTouch() || isGestureActive(node, !isFar)) { press.isLeft = isFar || press.isLeft || !!node && press.isTaken; return }
  // On a phone both wait as long, and what is further inside wins.
  if (!isFar || (Math.hypot(x, y) < gestureSlop && isGestureWaiting(node))) return
  const isX = Math.abs(x) > Math.abs(y), way = isX ? x : y
  const fits = press.chain.filter(one => one.props.scrollEnabled !== false && !!one.props.horizontal === isX && !isKept(one, press))
  const signed = fits.map(one => [one, one.side * (isFlipped(one, isX) ? -1 : 1)])
  const canMove = ([one, sign]) => one.range > 0 && (sign * way > 0 ? one.at > 0.5 : one.at < one.range - 0.5)
  const canPull = ([one]) => one.props.bounces !== false && (one.range > 0 || (isX ? one.props.alwaysBounceHorizontal : one.props.alwaysBounceVertical !== false))
  const found = signed.find(canMove) ?? signed.find(canPull)
  if (!found) return
  // Past an end a finger only needs help where there is something to pull for.
  if (press.isTouch && !press.target.closest('[style*="touch-action"]') && (!found[0].watchers.size || way < 0 || canMove(found))) return
  const [next, sign] = found
  if (!press.isTouch && next.asks('touchmove', event)) { press.isLeft = true; return }
  press.owner = next
  next.sign = sign
  if (getResponderNode()) terminateResponder()
  cancelGestures(next.node)
  next.grab(sign * (isX ? clientX : clientY), event.timeStamp)
}

function up(event) {
  const { owner, isTaken, isTouch, chain = [] } = press ?? {}
  if (!isTouch) for (const one of chain) one.asks('touchend', event)
  press = undefined
  if (!owner && !isTaken) return
  owner?.drop(event.timeStamp)
  // The click that a browser makes of it.
  eatsClick = true
  setTimeout(() => { eatsClick = false }, 50)
}
