import { Children, forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { Keyboard, unstable_createElement as element } from 'react-native'
import { giveWay, pageAfter, settle } from './paging'
import { provideViews } from '../react-native/NativeModules'

const fill = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }

const Pager = forwardRef(function Pager({ children, style, testID, initialPage = 0, scrollEnabled = true, orientation = 'horizontal', layoutDirection = 'ltr', overdrag = false, keyboardDismissMode, onPageScroll, onPageScrollStateChanged, onPageSelected }, ref) {
  const box = useRef(null), track = useRef(null), count = Children.count(children), isVertical = orientation === 'vertical', isBackwards = !isVertical && layoutDirection === 'rtl'
  const now = useRef(null)
  now.current ??= { at: initialPage, page: initialPage, state: 'idle', enabled: true }
  const latest = useRef({})
  Object.assign(latest.current, { count, isVertical, isBackwards, overdrag, keyboardDismissMode, scrollEnabled, onPageScroll, onPageScrollStateChanged, onPageSelected })

  const moves = useRef(null)
  moves.current ??= (() => {
    const tell = (name, nativeEvent) => latest.current[name]?.({ nativeEvent, persist() {} })
    const draw = at => {
      const { isVertical, isBackwards, count } = latest.current, before = now.current.at
      now.current.at = at
      if (track.current) track.current.style.transform = `translate${isVertical ? 'Y' : 'X'}(${(isBackwards ? 100 : -100) * at}%)`
      if (at === before) return
      const position = Math.max(0, Math.min(count - 1, Math.floor(at)))
      tell('onPageScroll', { position, offset: Math.max(0, Math.min(1, at - position)) })
    }
    const state = next => { if (now.current.state !== next) { now.current.state = next; tell('onPageScrollStateChanged', { pageScrollState: next }) } }
    const select = page => { if (now.current.page !== page) { now.current.page = page; tell('onPageSelected', { position: page }) } }
    const stop = () => cancelAnimationFrame(now.current.frame)
    const go = (to, velocity = 0) => {
      stop()
      const { at: from } = now.current, started = performance.now()
      if (from === to) { state('idle'); return select(to) }
      state('settling')
      const step = time => {
        const at = settle(from, to, velocity, Math.max(0, time - started)), isThere = Math.abs(at - to) < 0.002 && time - started > 120
        draw(isThere ? to : at)
        if (isThere) { select(to); state('idle') } else now.current.frame = requestAnimationFrame(step)
      }
      now.current.frame = requestAnimationFrame(step)
    }
    return { draw, state, select, stop, go }
  })()

  const told = {
    setPage: page => moves.current.go(Math.max(0, Math.min(latest.current.count - 1, page))),
    setPageWithoutAnimation: page => { moves.current.stop(); moves.current.draw(page); moves.current.select(page); moves.current.state('idle') },
    setScrollEnabledImperatively: enabled => { now.current.enabled = enabled },
    measure: done => { const { x, y, width, height } = box.current.getBoundingClientRect(); done(0, 0, width, height, x, y) },
  }
  useImperativeHandle(ref, () => ({ ...told, told }), [])
  // Before it had this name, the package told its element where to go.
  useLayoutEffect(() => { Object.assign(box.current, told) }, [])

  useLayoutEffect(() => {
    const { draw, go, state, stop } = moves.current, node = box.current
    draw(Math.min(now.current.at, Math.max(0, latest.current.count - 1)))
    // The first page is selected as well, once it is there.
    latest.current.onPageSelected?.({ nativeEvent: { position: now.current.page }, persist() {} })
    let drag
    const along = event => (latest.current.isVertical ? event.clientY : event.clientX) * (latest.current.isBackwards ? -1 : 1), across = event => (latest.current.isVertical ? event.clientX : event.clientY)
    const size = () => (latest.current.isVertical ? node.offsetHeight : node.offsetWidth) || 1
    const move = event => {
      if (event.pointerId !== drag?.id) return
      const moved = along(event) - drag.along
      if (!drag.isOn) {
        if (Math.abs(across(event) - drag.across) > 10 && Math.abs(across(event) - drag.across) > Math.abs(moved)) return end(event)
        if (Math.abs(moved) < 8) return
        // What was held so far isn't pressed any more.
        Object.assign(drag, { isOn: true, along: along(event), from: now.current.at, page: Math.round(now.current.at) })
        node.setPointerCapture(event.pointerId)
        node.dispatchEvent(new Event('scroll'))
        if (latest.current.keyboardDismissMode === 'on-drag') Keyboard.dismiss()
        return state('dragging')
      }
      const last = latest.current.count - 1, free = drag.from - moved / size(), limited = Math.max(0, Math.min(last, free))
      drag.trail = [...drag.trail.filter(([time]) => event.timeStamp - time < 80), [event.timeStamp, free]]
      draw(latest.current.overdrag ? limited + giveWay(free - limited) : limited)
    }
    const end = event => {
      if (event.pointerId !== drag?.id) return
      const { isOn, page, trail } = drag
      for (const name of ['pointermove', 'pointerup', 'pointercancel']) window.removeEventListener(name, name === 'pointermove' ? move : end, true)
      drag = undefined
      if (!isOn) { if (now.current.at !== Math.round(now.current.at)) go(Math.round(now.current.at)); return }
      const [[time0, at0] = [], [time1, at1] = []] = [trail[0], trail.at(-1)], velocity = time1 > time0 && event.timeStamp - time1 < 60 ? (at1 - at0) / (time1 - time0) : 0
      // Letting go isn't a tap on what is below.
      const swallow = click => { click.stopPropagation(); click.preventDefault() }
      node.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => node.removeEventListener('click', swallow, true))
      go(pageAfter(now.current.at, velocity, page, latest.current.count), velocity)
    }
    const start = event => {
      if (drag || event.button || !event.isPrimary || !latest.current.scrollEnabled || !now.current.enabled) return
      // What is in a pager and moves the same way goes first.
      if (event.target.closest('[data-pager]') !== node || event.target.closest('input[type=range]')) return
      const [size, room, flow] = latest.current.isVertical ? ['scrollHeight', 'clientHeight', 'overflowY'] : ['scrollWidth', 'clientWidth', 'overflowX']
      for (let one = event.target; one !== node; one = one.parentElement) if (one[size] > one[room] + 1 && /auto|scroll/.test(getComputedStyle(one)[flow])) return
      stop()
      drag = { id: event.pointerId, along: along(event), across: across(event), trail: [] }
      for (const name of ['pointermove', 'pointerup', 'pointercancel']) window.addEventListener(name, name === 'pointermove' ? move : end, true)
    }
    const unselected = event => { if (drag) event.preventDefault() }
    node.addEventListener('pointerdown', start)
    node.addEventListener('selectstart', unselected)
    return () => { stop(); node.removeEventListener('pointerdown', start); node.removeEventListener('selectstart', unselected); for (const name of ['pointermove', 'pointerup', 'pointercancel']) window.removeEventListener(name, name === 'pointermove' ? move : end, true) }
  }, [])
  // Fewer pages than before.
  useLayoutEffect(() => { if (count && now.current.at > count - 1) { moves.current.draw(count - 1); moves.current.select(count - 1) } }, [count])

  return element('div', {
    ref: box, testID, 'data-pager': '', style: [{ overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column', touchAction: isVertical ? 'pan-x' : 'pan-y' }, style],
    children: element('div', {
      ref: track, style: [fill, { willChange: 'transform' }],
      children: Children.map(children, (child, index) => element('div', { style: [fill, { display: 'flex', flexDirection: 'column', overflow: 'hidden' }, isVertical ? { top: `${index * 100}%` } : { left: `${(isBackwards ? -index : index) * 100}%` }], children: child })),
    }),
  })
})
provideViews({ RNCViewPager: Pager, LEGACY_RNCViewPager: Pager })
