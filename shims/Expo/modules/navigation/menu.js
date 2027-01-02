// Menus at the sides of a screen, as the MMDrawerController in react-native-navigation: over the screen or pushing it away, opened
// and closed by the app or with a swipe.
import { useLayoutEffect, useRef } from 'react'
import { cssColor, useLook } from '../../kit/style'
import { onDrag } from '../screens/drag'
import { move } from '../screens/motion'
import { paint } from './surface'

const signs = { left: 1, right: -1 }
/** How a menu is that is `part` open, for `animationType`. */
const looks = {
  slide: part => ({ x: part - 1 }),
  parallax: part => ({ x: (part - 1) / 2 }),
  'slide-and-scale': part => ({ x: (part - 1) * 0.5, scale: 0.9 + part * 0.1, opacity: part }),
  door: part => ({ x: (part - 1) * 0.5, turn: (1 - part) * 90 }),
}

export function SideMenu({ native, node, draw }) {
  const around = useRef(null), parts = useRef({}).current, state = useRef({ part: 0, side: undefined }).current, look = useLook()
  const menu = native.resolved(node.side('center')).sideMenu ?? {}, { layout = {} } = native.resolved(node), latest = useRef(); latest.current = menu
  const widthOf = side => Math.min(latest.current[side]?.width ?? 280, around.current.offsetWidth)

  const show = (side, part) => {
    Object.assign(state, { side, part })
    for (const name of ['left', 'right']) if (parts[name]) parts[name].style.visibility = name === side && part > 0 ? '' : 'hidden'
    const sign = signs[side], width = widthOf(side), { openMode = 'aboveContent' } = latest.current[side] ?? {}, pushes = openMode === 'pushContent', node = parts[side]
    parts.dim.style.display = part > 0 ? '' : 'none'
    parts.dim.style.opacity = pushes ? 0 : part * 0.5
    parts.center.style.transform = pushes && part ? `translateX(${sign * part * width}px)` : ''
    parts.center.style.boxShadow = pushes && part ? '0 0 10px rgba(0,0,0,.8)' : ''
    if (!node) return
    // One below the screen stays where it is, unless it has an animation of its own.
    const { x = pushes ? 0 : Math.min(part, 1) - 1, scale = 1, opacity = 1, turn = 0 } = looks[latest.current.animationType]?.(Math.min(part, 1)) ?? {}
    Object.assign(node.style, { zIndex: pushes ? 0 : 3, opacity, transform: `translateX(${sign * x * width}px)${turn ? ` perspective(1000px) rotateY(${-sign * turn}deg)` : ''}${scale === 1 ? '' : ` scale(${scale})`}`, transformOrigin: side === 'left' ? 'left center' : 'right center' })
  }
  const go = (side, to) => {
    state.running?.(false)
    const width = widthOf(side), speed = latest.current[side]?.animationVelocity ?? 840
    state.running = move({
      from: state.side === side ? state.part : 0, to, duration: Math.min(0.5, Math.max(0.15, width * Math.abs(to - (state.side === side ? state.part : 0)) / speed)), step: part => show(side, part),
      done: () => { state.running = undefined; native.slid(node) },
    })
  }

  const isFirst = useRef(true)
  useLayoutEffect(() => {
    const { open } = node
    if (isFirst.current) {
      isFirst.current = false
      show(open ?? (parts.left ? 'left' : 'right'), open ? 1 : 0)
      native.slid(node)
    } else if (open) go(open, 1)
    else if (state.part > 0) go(state.side, 0)
    else native.slid(node)
  }, [node.open])

  // Its options can change while it is open.
  useLayoutEffect(() => { if (node.open && state.part === 1 && !state.running) show(node.open, 1) })

  useLayoutEffect(() => {
    let side, first
    return onDrag(around.current, {
      start: ({ clientX }) => {
        if (state.running) return false
        const { left, width } = around.current.getBoundingClientRect(), at = clientX - left
        side = state.part > 0 ? state.side : undefined
        state.atEdge = at < 20 ? 'left' : at > width - 20 ? 'right' : undefined
        return true
      },
      decide: ({ x, y }) => {
        if (Math.abs(x) < Math.abs(y) * 1.2) return false
        if (side) return x * signs[side] < 0
        const way = x > 0 ? 'left' : 'right'
        if (!parts[way] || latest.current[way]?.enabled === false || (native.resolved(node).sideMenu?.openGestureMode === 'bezel' && state.atEdge !== way)) return false
        side = way
        return true
      },
      begin: () => { first = state.part; native.coming(node.side(side), true) },
      move: ({ x }) => show(side, Math.min(1, Math.max(0, first + x * signs[side] / widthOf(side)))),
      end: ({ speedX }) => {
        const speed = speedX * signs[side], opens = Math.abs(speed) > 200 ? speed > 0 : state.part > 0.5
        if (!opens && !first) native.cameBack(node.side(side))
        // The app's own wish may be the same as before, and then nothing else moves it.
        if ((node.open === side) === opens) go(side, opens ? 1 : 0)
        else native.opened(node, opens ? side : undefined)
      },
    })
  }, [])

  const sideOf = name => (node.side(name) ? (
    <div key={name} ref={one => { parts[name] = one }} style={{ position: 'absolute', top: 0, bottom: 0, [name]: 0, width: menu[name]?.width ?? 280, maxWidth: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', visibility: 'hidden' }}>{draw(node.side(name).front)}</div>
  ) : null)
  return (
    <div ref={around} className={look} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: cssColor(paint(layout.backgroundColor)) }}>
      {sideOf('left')}{sideOf('right')}
      <div ref={one => { parts.center = one }} style={{ position: 'absolute', inset: 0, zIndex: 1, display: 'flex', flexDirection: 'column' }}>{draw(node.side('center').front)}</div>
      <div ref={one => { parts.dim = one }} role="button" aria-label="Close menu" style={{ position: 'absolute', inset: 0, zIndex: 2, display: 'none', background: '#000' }} onClick={() => { if (!state.running) native.opened(node, undefined) }} />
    </div>
  )
}
