// SwiftUI's layout in CSS. Stacks are as large as what is in them, unless something in them takes all the room there is, which
// CSS can't say about what is outside of it. So that is looked up from the inside out each time something changed.
//
// `data-u` is what an element is: v, h or z for a stack, c for one that only passes things on, s for a spacer, d for a divider
// and l for a view without others in it. What is `data-aside` is over or under the rest and doesn't make it larger. `data-g` has the axes in which it takes all room, `data-n` those in which it never does.
import { css, font } from '../../kit/style'

css(`
.ui{font-family:${font};font-size:17px;line-height:22px;color:var(--label);display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);flex:1 1 auto;min-height:0;position:relative;--ui-top:0px;--ui-bottom:0px;padding:var(--ui-top) 0 var(--ui-bottom)}
.ui [data-u]{position:relative}
[data-u=c]{display:contents}
[data-u=v]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
[data-u=h]{display:flex;align-items:center;justify-content:center;gap:8px}
[data-u=z]{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center}
[data-at=z]{grid-area:1/1}
[data-fx=main]{flex:1 1 0;min-width:0}
[data-fx=cross]{align-self:stretch!important}
[data-fx=z]{justify-self:stretch!important}
[data-fy=main]{flex:1 1 0;min-height:0}
[data-fy=cross],[data-fy=z]{align-self:stretch!important}
[data-u=s]{flex:1 1 0;min-width:8px;min-height:8px}
.ui-moving .ui *{transition:transform var(--ui-time),opacity var(--ui-time),background-color var(--ui-time),color var(--ui-time),width var(--ui-time),height var(--ui-time),padding var(--ui-time),border-radius var(--ui-time),filter var(--ui-time)!important}
`)

const put = (element, name, value) => { if (value ? element.getAttribute(name) !== value : element.hasAttribute(name)) value ? element.setAttribute(name, value) : element.removeAttribute(name) }

/** `edges` are those of the host that an element touches. */
function visit(element, axis, edges) {
  const { u: kind, g = '', n = '' } = element.dataset
  let x = false, y = false
  if (kind === 's') { x = axis !== 'v'; y = axis !== 'h' } else if (kind === 'd') { if (axis === 'h') y = true; else x = true } else if (kind !== 'l') {
    const inner = kind === 'c' ? axis : kind, parts = [...element.children].filter(one => one.dataset.u)
    // Room around it keeps what is in it away from the edges.
    const own = element.hasAttribute('data-pad') ? '' : edges
    parts.forEach((part, index) => {
      const [fillsX, fillsY] = visit(part, inner, inner === 'z' ? own : inner === 'v' ? (index ? '' : own.replace('b', '')) + (index < parts.length - 1 ? '' : own.replace('t', '')) : own)
      if (part.hasAttribute('data-aside')) return
      x ||= fillsX
      y ||= fillsY
    })
  }
  if (kind === 'c') return [x, y]
  x = (x || g.includes('x')) && !n.includes('x')
  y = (y || g.includes('y') || element.hasAttribute('data-tall')) && !n.includes('y')
  const way = axis === 'z' ? ['z', 'z'] : axis === 'v' ? ['cross', 'main'] : ['main', 'cross']
  put(element, 'data-fx', x && way[0])
  put(element, 'data-fy', y && way[1])
  put(element, 'data-at', axis === 'z' && 'z')
  put(element, 'data-edge', y && edges)
  return [x, y]
}

/** Lays out what is in a host, now and when that changes. */
export function arrange(host) {
  const all = () => {
    // What scrolls, and each row of a list, has a layout of its own. What only scrolls sideways is as tall as what is in it.
    for (const root of [...host.querySelectorAll('[data-root]')].reverse()) {
      const isTall = visit(root, 'z', '')[1]
      if (root.dataset.u === 'h' && root.parentElement.dataset.g === 'x') put(root.parentElement, 'data-tall', isTall && 'y')
    }
    for (const child of host.children) if (child.dataset.u) visit(child, 'z', 'tb')
  }
  all()
  const observer = new MutationObserver(all)
  observer.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-u', 'data-g', 'data-n', 'data-pad'] })
  return () => observer.disconnect()
}

const across = { leading: 'start', trailing: 'end', topLeading: 'start', bottomLeading: 'start', topTrailing: 'end', bottomTrailing: 'end' }, down = { top: 'start', topLeading: 'start', topTrailing: 'start', bottom: 'end', bottomLeading: 'end', bottomTrailing: 'end' }
/** Where an alignment of SwiftUI puts something, across and down. */
export const sides = (alignment = 'center') => [across[alignment.replace(/(?:First|Last)TextBaseline$/, '')] ?? 'center', down[alignment] ?? (/FirstText/.test(alignment) ? 'baseline' : /LastText/.test(alignment) ? 'last baseline' : 'center')]
export const placed = alignment => { const [x, y] = sides(alignment); return `${y} ${x}` }
