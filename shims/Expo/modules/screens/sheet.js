// Screens that are presented over the app: sheets, and those that cover everything.
import StatusBar from '../../react-native/StatusBar'
import { glass } from '../../made-for'
import { onDrag, scrollerOf } from './drag'
import { insetsOf, setSafe, unsetSafe } from './insets'
import { move, rubber } from './motion'
import { inFront } from './screen'
import { detentsOf, settle } from './sizes'

/** Those over the whole app, the last one on top. */
const windows = []
const largest = { none: -1, all: -1, medium: 0, large: 99, last: 99 }

export function present(screen, stack, isAnimated) {
  const { window: around, element: card, dim } = screen, { stackPresentation: kind, stackAnimation: animation = 'default' } = screen.props, isStill = () => screen.props.stackAnimation === 'none'
  const isContained = /^contained/.test(kind), isCard = /^(?:modal|pageSheet|formSheet)$/.test(kind), isForm = kind === 'formSheet'
  const root = document.querySelector('#root'), under = isContained ? undefined : windows.findLast(one => one.isSolid) ?? { card: root, isRoot: true }
  const isClear = /transparent/i.test(kind), fades = animation === 'fade' || animation === 'fade_from_bottom'
  let height = 0, isOver = false, isHeld = false, isSheet, running, bar, index

  // On its side a phone shows those over all of it.
  const shape = () => {
    const now = isCard && around.offsetWidth < around.offsetHeight
    if (now === isSheet) return
    if (isSheet) {
      if (under && !glass) pushBack(0, 0)
      dim.style.display = 'none'
      for (const name of ['height', 'bottom', 'left', 'right', 'borderRadius', 'transform']) card.style[name] = ''
      unsetSafe(card)
    }
    isSheet = now
    card.classList.toggle('rns-sheet', isSheet)
    card.classList.toggle('glassy', isSheet && glass && isForm)
  }

  // What is as tall as its content, in the stack it has for a bar of its own.
  const inner = screen.content.querySelector(':scope > [data-stack] > .rns-screen > .rns-content')
  const tall = () => (inner ? inner.offsetTop + Math.max(0, ...[...inner.children].map(one => one.offsetTop + one.offsetHeight)) : screen.content.scrollHeight)
  const sizes = () => {
    const room = insetsOf(around), all = around.offsetHeight, whole = isSheet ? all - room.top - (glass ? 1 : 10) : all
    // A package of its own can say itself where its sheet stops.
    const detents = isForm && isSheet ? screen.stops?.(whole, room.bottom) ?? detentsOf(screen.props.sheetAllowedDetents, whole, room.bottom, tall() + (glass ? 0 : room.bottom)) : [whole]
    return { all, whole, room, detents }
  }
  const undimmed = () => {
    const { sheetLargestUndimmedDetentIndex: at, sheetLargestUndimmedDetent: old } = screen.props, wanted = at ?? old ?? -1
    return typeof wanted === 'number' ? wanted : largest[wanted] ?? -1
  }

  const draw = now => {
    height = now
    const { all, whole, room, detents } = sizes(), least = detents[0], part = least && Math.min(1, now / least)
    screen.moved?.(now, all, detents)
    if (!isSheet) {
      card.style.transform = fades ? '' : `translateY(${(1 - part) * all}px)`
      card.style.opacity = fades ? part : ''
      return
    }
    const top = detents.at(-1), next = detents.at(-2) ?? 0, isWhole = top >= whole - 1
    // A sheet that isn't at its largest floats over the app since iOS 26.
    const float = glass && isForm ? Math.min(8, Math.max(0, (whole - now) / 4)) : 0
    const radius = screen.props.sheetCornerRadius >= 0 ? screen.props.sheetCornerRadius : glass ? 38 : 10
    Object.assign(card.style, {
      height: `${Math.max(least, now) - float}px`, bottom: `${float}px`, left: `${float}px`, right: `${float}px`, opacity: fades ? part : '',
      transform: now < least && !fades ? `translateY(${least - now + float}px)` : '', borderRadius: float > 0 ? `${radius}px ${radius}px 54px 54px` : `${radius}px ${radius}px 0 0`,
    })
    card.classList.toggle('whole', float === 0)
    setSafe(card, { top: 0, left: 0, right: 0, bottom: Math.max(0, room.bottom - float) })
    const clear = undimmed(), bright = clear >= 0 ? detents[Math.min(clear, detents.length - 1)] : 0
    const dimmed = clear >= 0 ? Math.min(1, Math.max(0, (now - bright) / Math.max(1, (detents[clear + 1] ?? bright + 1) - bright))) : part
    dim.style.display = 'block'
    dim.style.opacity = dimmed
    dim.style.pointerEvents = dimmed > 0 ? 'auto' : 'none'
    around.style.pointerEvents = dimmed > 0 ? '' : 'none'
    // Until iOS 18 what is below makes room for a sheet that covers it.
    if (under && isWhole && !glass) pushBack(Math.min(1, Math.max(0, (now - next) / (top - next))), room.top)
  }
  const pushBack = (part, top) => {
    const { style, offsetWidth: width } = under.card, { isRoot } = under
    if (isRoot) document.body.style.background = part ? '#000' : ''
    Object.assign(style, {
      transformOrigin: 'top center', transform: part ? `translateY(${part * (isRoot ? top : -10)}px) scale(${1 - part * 32 / width})` : '',
      ...isRoot && { borderRadius: part ? `${part * 10}px` : '', overflow: part ? 'hidden' : '' },
    })
    if (!isRoot) return
    // The clock is over black then.
    const isBack = part > 0.5
    if (isBack && !bar) bar = StatusBar.pushStackEntry({ barStyle: 'light-content' })
    else if (!isBack && bar) { StatusBar.popStackEntry(bar); bar = undefined }
  }

  const go = (to, speed, done) => {
    running?.(false)
    const from = height
    if (animation === 'none' && !isSheet) { draw(to); done?.(); return }
    const duration = fades ? (screen.props.transitionDuration ?? 350) / 1000 : undefined
    running = move({ from, to, speed, duration, step: draw, done: () => { running = undefined; done?.(); fit() } })
  }
  const rest = at => {
    index = at
    screen.say('onSheetDetentChanged', { index: at, isStable: true })
  }

  const leave = (done, speed = 0) => {
    if (isOver) return
    isOver = true
    around.inert = true
    screen.say('onWillDisappear')
    go(0, speed, () => {
      windows.splice(windows.indexOf(self), 1)
      if (under && isSheet && !glass) pushBack(0, 0)
      around.style.display = 'none'
      inFront(screen, false)
      screen.say('onDisappear')
      done()
    })
  }
  const swipedAway = speed => leave(() => { stack.forget(screen); screen.say('onDismissed', { dismissCount: 1 }) }, speed)
  const isFree = () => screen.props.gestureEnabled !== false && !screen.props.preventNativeDismiss

  let first, grown
  const stops = isCard ? [onDrag(around, {
    start: (_, target) => { first = height; return isSheet && card.contains(target) && !isOver && !screen.isFixed },
    decide: ({ x, y }, target) => {
      if (Math.abs(x) > Math.abs(y)) return false
      const scroller = scrollerOf(target, card), { detents } = sizes()
      if (target.closest('input[type=range],[role=slider]')) return false
      if (!scroller) return y > 0 || detents.length > 1
      if (scroller.scrollTop > 0) return false
      return y > 0 || (height < detents.at(-1) - 1 && screen.props.sheetExpandsWhenScrolledToEdge !== false)
    },
    begin: () => { isHeld = true; running?.(false); grown = height; first = height; screen.held?.('Begin') },
    move: ({ y }) => {
      const { detents } = sizes(), to = first - y, most = detents.at(-1)
      draw(to > most ? most + rubber(to - most, 400, 0.15) : to < detents[0] && !isFree() ? detents[0] + rubber(to - detents[0], 400, 0.3) : Math.max(0, to))
      screen.held?.('Change')
    },
    end: ({ speedY }) => {
      isHeld = false
      screen.held?.('End')
      const { detents } = sizes(), to = settle(height, speedY, detents, isFree())
      if (to === 0) return swipedAway(-speedY)
      if (height < detents[0] && !isFree() && grown - height > 30) {
        screen.say('onGestureCancel', null)
        if (screen.props.preventNativeDismiss) screen.say('onNativeDismissCancelled', { dismissCount: 1 })
      }
      go(to, 0, () => { if (detents.indexOf(to) !== index) rest(detents.indexOf(to)) })
    },
  })] : []
  let at
  dim.addEventListener('pointerdown', ({ clientX, clientY }) => { at = [clientX, clientY] })
  dim.addEventListener('click', ({ clientX, clientY }) => { if (isSheet && isFree() && !isOver && (!at || Math.hypot(clientX - at[0], clientY - at[1]) < 10)) swipedAway() })
  // A sheet is as tall as what is in it, or follows a phone that is turned.
  const fit = () => {
    if (running || isHeld || isOver) return
    const was = isSheet
    shape()
    const { detents } = sizes(), to = detents[Math.min(index, detents.length - 1)]
    if (was !== isSheet) draw(to)
    else if (Math.abs(to - height) > 1) go(to, 0)
  }
  const watch = new ResizeObserver(fit)
  watch.observe(around)
  if (isForm && screen.props.sheetAllowedDetents === 'fitToContents') for (const one of (inner ?? screen.content).children) watch.observe(one)
  for (const one of screen.parts ?? []) watch.observe(one)

  shape()
  const self = { card, isSolid: !isClear && !(isForm && isSheet) }
  if (!isContained) windows.push(self)
  around.style.zIndex = isContained ? 1000 : 1000 + windows.length
  const { detents } = sizes(), isMoving = isAnimated && animation !== 'none'
  index = isSheet && isForm ? Math.min(detents.length - 1, screen.props.sheetInitialDetentIndex === 'last' ? 99 : screen.props.sheetInitialDetentIndex ?? 0) : 0
  screen.say('onWillAppear')
  const there = () => { inFront(screen, true); screen.say('onAppear'); if (isForm) rest(index) }
  draw(isMoving ? 0 : detents[index])
  // Measured again, as a bar in a sheet has another height.
  if (isMoving) go(sizes().detents[index], 0, there)
  else there()

  return {
    fit,
    select: to => { const { detents } = sizes(), at = to === 'last' ? detents.length - 1 : to; if (!isOver && at in detents) go(detents[at], 0, () => rest(at)) },
    dismiss: (isAnimated, done) => {
      if (isOver) return done()
      if (!isAnimated || isStill()) { running?.(false); height = 0 }
      leave(done)
    },
    clean: () => {
      isOver = true
      running?.(false)
      for (const stop of stops) stop()
      watch.disconnect()
      if (windows.includes(self)) { windows.splice(windows.indexOf(self), 1); if (under && isSheet && !glass) pushBack(0, 0) }
      if (bar) StatusBar.popStackEntry(bar)
      inFront(screen, false)
    },
  }
}
