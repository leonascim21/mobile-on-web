// What a UINavigationController does with its screens: which are there, how they come and go, and the swipe back.
import { glass } from '../../made-for'
import { isRTL } from '../../react-native/inside/direction'
import { isTaken, onDrag } from './drag'
import { move, project } from './motion'
import { call, inFront, isModal } from './screen'
import { present } from './sheet'

/** How a screen and the one below it look when it is `part` there (0 to 1). */
const ways = {
  slide: (part, width, _, sign = 1) => ({ top: `translateX(${sign * (1 - part) * width}px)`, below: `translateX(${sign * -0.3 * part * width}px)`, dim: part, sideways: sign }),
  simple: (part, width, _, sign = 1) => ({ top: `translateX(${sign * (1 - part) * width}px)`, below: `translateX(${-sign * part * width}px)`, sideways: 1 }),
  up: (part, _, height) => ({ top: `translateY(${(1 - part) * height}px)` }),
  fade: part => ({ opacity: part }),
  rise: (part, _, height) => ({ top: `translateY(${(1 - part) * height * 0.08}px)`, opacity: part }),
  flip: (part, width) => ({ top: `perspective(${width * 3}px) rotateY(${(part < 0.5 ? 90 : 180 - part * 180)}deg)`, below: `perspective(${width * 3}px) rotateY(${part < 0.5 ? -part * 180 : -90}deg)`, opacity: part < 0.5 ? 0 : 1 }),
}
const wayOf = ({ stackAnimation = 'default' }) => ({
  simple_push: 'simple', slide_from_bottom: 'up', fade: 'fade', fade_from_bottom: 'rise', flip: 'flip', none: 'none',
}[stackAnimation] ?? 'slide')
const signOf = ({ stackAnimation }) => (/left$/.test(stackAnimation ?? '') === isRTL() ? 1 : -1)

/** The stacks by their elements. */
const stacks = new WeakMap()
/** The outermost one in an element. */
export const stackIn = element => stacks.get(element?.querySelector('[data-stack]'))

export class Stack {
  constructor() {
    this.screens = new Map() // by the keys of their elements
    this.order = []
    this.leaving = []
    this.forgotten = new Set()
    this.listeners = new Set()
    this.element = null
    this.dim = Object.assign(document.createElement('div'), { className: 'rns-dim' })
  }

  /** Once it is drawn. Returns what takes it away. */
  attach(element) {
    this.element = element
    element.dataset.stack = ''
    stacks.set(element, this)
    element.append(this.dim)
    const stop = onDrag(element, this.swipe())
    return () => { stop(); this.isHeld = false; this.transition?.(false) }
  }

  get pushed() { return this.order.map(key => this.screens.get(key)).filter(screen => screen && !isModal(screen.props)) }
  get top() { return this.pushed.at(-1) }
  tell() { for (const listener of [...this.listeners]) listener() }
  below(screen) { const all = this.pushed; return all[all.indexOf(screen) - 1] }

  listen(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener) }

  /**
   * Takes the screens there are now, and has those come and go that do. `leaving` are still drawn for that, until `release`
   * is called with their keys.
   */
  sync(wanted, leaving, release) {
    // What was swiped away is gone, though the app only takes it out now. What still moves is let go of once it is over.
    for (const key of this.forgotten) {
      if (wanted.includes(key)) continue
      this.forgotten.delete(key)
      if (leaving.includes(key) && this.screens.get(key) !== this.going) release(key)
    }
    const order = wanted.filter(key => !this.forgotten.has(key)), wasDrawn = this.order.length > 0
    this.release = release
    if (order.length === this.order.length && order.every((key, index) => key === this.order[index])) return
    this.transition?.()
    // The app has another screen in front now than the one under the finger.
    this.isHeld = false
    const previous = this.order.map(key => this.screens.get(key)).filter(Boolean)
    this.order = order
    this.leaving = leaving.map(key => this.screens.get(key)).filter(Boolean)
    const now = order.map(key => this.screens.get(key)).filter(Boolean), sheets = previous.filter(one => isModal(one.props) && !now.includes(one))
    const from = previous.findLast(one => !isModal(one.props)), to = now.findLast(one => !isModal(one.props))

    // Of several, only the last one is seen going.
    for (const one of sheets) one.sheet?.dismiss(one === sheets.at(-1), () => this.drop(one))
    for (const one of this.leaving) if (!isModal(one.props) && one !== from) this.drop(one)
    if (from === to || !to) this.place()
    else if (!from) {
      to.say('onWillAppear')
      this.place()
      this.arrived(to)
    } else {
      // As react-native-screens: a screen in place of another is pushed over it, unless the app wants it the other way round.
      const isNew = !previous.includes(to), isGone = !now.includes(from)
      if (isNew && (!isGone || (to.props.replaceAnimation ?? 'push') === 'push')) this.run(to, from, true)
      else if (isGone) this.run(from, to, false)
      else { from.say('onWillDisappear'); to.say('onWillAppear'); this.place(); this.left(from); this.arrived(to) }
    }
    for (const one of now) if (isModal(one.props) && !one.sheet) one.sheet = present(one, this, wasDrawn)
    this.tell()
  }

  /** The visitor took a screen away. The app is told after this, and then has it leave its list. */
  forget(screen) {
    const [key] = [...this.screens].find(([, one]) => one === screen)
    this.forgotten.add(key)
    this.order = this.order.filter(one => one !== key)
  }
  goBack() {
    const { top } = this, below = top && this.below(top)
    if (!below || this.transition || this.isHeld) return
    if (top.props.preventNativeDismiss) return top.say('onNativeDismissCancelled', { dismissCount: 1 })
    this.forget(top)
    this.run(top, below, false, () => top.say('onDismissed', { dismissCount: 1 }))
  }

  /** What the button of a tab does when it is in front already. Returns whether there was anything to take away. */
  popToRoot() {
    const all = this.pushed, top = all.at(-1)
    if (all.length < 2 || this.transition || this.isHeld) return false
    for (const screen of all.slice(1)) this.forget(screen)
    this.run(top, all[0], false, () => top.say('onDismissed', { dismissCount: all.length - 1 }))
    return true
  }

  drop(screen) {
    for (const [key, one] of this.screens) if (one === screen && !this.order.includes(key)) this.release(key)
  }
  arrived(screen) { inFront(screen, true); screen.say('onAppear') }
  left(screen) { inFront(screen, false); screen.say('onDisappear'); this.drop(screen) }

  /** At rest: only the last one shows. */
  place() {
    const all = this.pushed
    this.dim.style.display = 'none'
    for (const [index, screen] of all.entries()) {
      const shows = index === all.length - 1
      for (const one of [screen.element, screen.bar?.element]) {
        if (!one) continue
        one.style.transform = one.style.opacity = one.style.boxShadow = ''
        one.style.visibility = shows ? '' : 'hidden'
        one.inert = !shows
        one.style.zIndex = index * 4 + (one === screen.element ? 0 : 1)
      }
      screen.bar?.rest()
    }
    for (const screen of this.leaving) for (const one of [screen.element, screen.bar?.element]) if (one && !isModal(screen.props)) one.style.visibility = 'hidden'
  }

  /** Everything of a way in, for the part of it that is done. Returns that. */
  between(top, below, way, sign) {
    const { offsetWidth: width, offsetHeight: height } = this.element, level = this.pushed.length * 4 + 4
    const both = top.hasBar && below.hasBar && (way === 'slide' || way === 'simple')
    const put = (one, style) => { if (one) Object.assign(one.style, { visibility: '', ...style }) }
    const draw = (part, isOwn) => {
      const { top: over = '', below: under = '', opacity = '', dim = 0, sideways } = ways[way](part, width, height, sign)
      const shadow = sideways && dim ? `0 0 24px rgba(0,0,0,${0.16 * (1 - part * 0.5)})` : ''
      put(below.element, { zIndex: level, transform: under })
      put(top.element, { zIndex: level + 3, transform: over, opacity, boxShadow: shadow })
      put(this.dim, { zIndex: level + 2, display: dim ? '' : 'none', opacity: dim })
      if (both) {
        // One bar for both, that stays where it is while what is in it changes.
        put(below.bar.element, { zIndex: level + 4, transform: '' })
        put(top.bar.element, { zIndex: level + 5, transform: '' })
        below.bar.leave(part, width, sign, top.bar)
        top.bar.enter(part, width, sign, below.bar, isOwn)
      } else {
        put(below.bar?.element, { zIndex: level + 1, transform: under })
        put(top.bar?.element, { zIndex: level + 4, transform: over, opacity })
      }
      for (const [one, goingForward] of [[top, 1], [below, 0]]) one.progress?.({ progress: isOwn === false ? 1 - part : part, closing: goingForward === (isOwn === false ? 0 : 1) ? 0 : 1, goingForward: isOwn === false ? 0 : 1 })
    }
    for (const one of [top, below]) for (const part of [one.element, one.bar?.element]) if (part) part.inert = true
    return draw
  }

  run(top, below, isIn, then) {
    const going = isIn ? below : top, coming = isIn ? top : below, way = wayOf(top.props)
    this.going = going
    going.say('onWillDisappear')
    coming.say('onWillAppear')
    const done = () => {
      this.transition = this.going = undefined
      this.place()
      this.left(going)
      this.arrived(coming)
      if (!isIn) for (const one of [top.element, top.bar?.element]) if (one) one.style.visibility = 'hidden'
      call(this.onFinish)
      then?.()
    }
    if (way === 'none') return done()
    const draw = this.between(top, below, way, signOf(top.props)), isSpring = way === 'slide' || way === 'simple'
    const duration = isSpring ? undefined : (top.props.transitionDuration ?? 350) / 1000
    this.transition = move({ from: isIn ? 0 : 1, to: isIn ? 1 : 0, duration, step: part => draw(part, isIn), done })
  }

  swipe() {
    let top, below, draw, isVertical, width, size
    return {
      start: ({ clientX }) => {
        top = this.top
        below = top && this.below(top)
        if (!below || this.transition || this.isHeld || top.props.gestureEnabled === false || !this.element.contains(top.element)) return false
        isVertical = top.props.swipeDirection === 'vertical'
        const edge = clientX - this.element.getBoundingClientRect().left
        this.isEdge = signOf(top.props) > 0 ? edge < 28 : edge > this.element.offsetWidth - 28
        const { start, end } = top.props.gestureResponseDistance ?? {}
        this.isInside = (!(start > 0) || edge >= start) && (!(end > 0) || edge <= end)
        return true
      },
      decide: ({ x, y }, target) => {
        const way = signOf(top.props)
        if (isVertical) return y > 0 && Math.abs(y) > Math.abs(x) && !isTaken(target, this.element, 'y', 1)
        if (x * way <= 0 || Math.abs(x) < Math.abs(y) * 1.2) return false
        if (this.isEdge) return true
        return (top.props.fullScreenSwipeEnabled ?? glass) && this.isInside && !isTaken(target, this.element, 'x', way)
      },
      begin: () => {
        this.isHeld = true
        const own = wayOf(top.props), isOwn = top.props.customAnimationOnSwipe || isVertical
        draw = this.between(top, below, isOwn && own !== 'none' ? own : own === 'simple' ? 'simple' : 'slide', signOf(top.props))
        width = this.element.offsetWidth
        size = isVertical ? this.element.offsetHeight : width
        if (top.props.hideKeyboardOnSwipe !== false) document.activeElement?.blur?.()
        below.say('onWillAppear')
        top.say('onWillDisappear')
      },
      move: ({ x, y }) => {
        if (!this.isHeld) return
        const way = Math.max(0, isVertical ? y : x * signOf(top.props)) / size
        // One that the app holds back only gives a little.
        draw(1 - (top.props.preventNativeDismiss ? way * 0.3 : Math.min(1, way)), false)
      },
      end: ({ x, y, speedX, speedY }) => {
        if (!this.isHeld) return
        this.isHeld = false
        const way = Math.max(0, isVertical ? y : x * signOf(top.props)) / size, speed = (isVertical ? speedY : speedX * signOf(top.props)) / size
        const leaves = way + project(speed, 0.99) > 0.5 && !top.props.preventNativeDismiss
        const gone = top, back = below, from = 1 - (top.props.preventNativeDismiss ? way * 0.3 : Math.min(1, way))
        this.transition = move({
          from, to: leaves ? 0 : 1, speed: -speed, step: part => draw(part, false),
          done: () => {
            this.transition = undefined
            if (leaves) {
              this.forget(gone)
              this.place()
              for (const one of [gone.element, gone.bar?.element]) if (one) one.style.visibility = 'hidden'
              this.left(gone)
              this.arrived(back)
              gone.say('onDismissed', { dismissCount: 1 })
            } else {
              this.place()
              back.say('onWillDisappear')
              back.say('onDisappear')
              gone.say('onWillAppear')
              gone.say('onAppear')
              gone.say('onGestureCancel', null)
              if (gone.props.preventNativeDismiss) gone.say('onNativeDismissCancelled', { dismissCount: 1 })
            }
            this.tell()
          },
        })
      },
    }
  }
}
