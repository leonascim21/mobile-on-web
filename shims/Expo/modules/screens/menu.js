// Menus that open from a button, as UIMenu: for bars, and for links with a preview.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { css, layer, useLook } from '../../kit/style'
import { glass } from '../../made-for'
import { Icon } from './icon'
import { Icon as Symbol } from '../../symbols'
import { insetsOf } from './insets'

css(`
.rns-menus{position:fixed;inset:0;z-index:5000}
.rns-menu{position:absolute;width:250px;overflow:hidden auto;border-radius:${glass ? 30 : 13}px;font-size:17px;letter-spacing:-.43px;line-height:22px;transition:transform .32s cubic-bezier(.3,1.25,.4,1),opacity .18s;padding:${glass ? '10px 0' : 0}}
.rns-menu.closed{transform:scale(.4);opacity:0;transition-duration:.2s;transition-timing-function:ease-out}
.rns-menu:not(.mw-glass){box-shadow:0 10px 60px rgba(0,0,0,.2)}
.rns-choice{display:flex;align-items:center;min-height:44px;padding:${glass ? '8px 16px 8px 14px' : '10px 16px'};gap:${glass ? 10 : 8}px;box-sizing:border-box;position:relative}
.rns-choice:active{background:var(--fill3)}
.rns-choice.off{opacity:.35;pointer-events:none}
.rns-choice.bad{color:var(--red)}
.rns-choice small{display:block;font-size:13px;line-height:18px;color:var(--label2);letter-spacing:-.08px}
.rns-choice>span{flex:1;min-width:0}
.rns-choice>i{width:${glass ? 24 : 20}px;display:flex;justify-content:center;flex-shrink:0}
.rns-line{height:${glass ? '.5px' : '8px'};margin:${glass ? '8px 20px' : 0};background:${glass ? 'var(--separator)' : 'rgba(0,0,0,.08)'}}
.rns-menu:not(.mw-glass) .rns-choice+.rns-choice::before{content:"";position:absolute;left:0;right:0;top:0;height:.5px;background:var(--separator)}
.rns-head{padding:${glass ? '6px 20px' : '8px 16px'};font-size:13px;line-height:18px;color:var(--label2);letter-spacing:-.08px}
.rns-palette{display:flex;justify-content:space-around;padding:4px 10px}
.rns-palette .rns-choice{min-width:44px;justify-content:center;padding:0 8px;border-radius:12px}
.rns-palette .rns-choice::before{display:none}
`)

const groupsOf = items => {
  const groups = [[]]
  for (const item of items.filter(item => item && !item.hidden)) {
    if (item.type === 'submenu' && (item.displayInline ?? item.inline)) groups.push({ title: item.title, isRow: item.displayAsPalette, items: item.items }, [])
    else groups.at(-1).push(item)
  }
  return groups.map(one => (Array.isArray(one) ? { items: one } : one)).filter(one => one.items.length)
}

function Choices({ items, choose, open }) {
  const all = groupsOf(items), hasState = items.some(item => item.state === 'on' || item.state === 'mixed'), hasIcon = glass && items.some(item => item.icon)
  return all.map((group, index) => (
    <div key={index} className={group.isRow ? 'rns-palette' : undefined}>
      {index > 0 && !group.isRow ? <div className="rns-line" /> : null}
      {group.title ? <div className="rns-head">{group.title}</div> : null}
      {group.items.filter(item => !item.hidden).map((item, at) => (
        <div key={at} role="menuitem" className={`rns-choice${item.disabled ? ' off' : ''}${item.destructive ? ' bad' : ''}`} onClick={event => { event.stopPropagation(); item.type === 'submenu' ? open(item) : choose(item) }}>
          {group.isRow ? <Icon icon={item.icon} size={20} box={24} /> : <>
            {hasState ? <i>{item.state === 'on' ? <Symbol name="checkmark" size={14} weight="semibold" /> : item.state === 'mixed' ? <Symbol name="minus" size={14} weight="semibold" /> : null}</i> : null}
            {hasIcon ? <i><Icon icon={item.icon} size={17} box={22} /></i> : null}
            <span>{item.title}{item.subtitle ? <small>{item.subtitle}</small> : null}</span>
            {item.type === 'submenu' ? <Symbol name="chevron.right" size={13} weight="semibold" style={{ opacity: 0.5 }} /> : !glass && item.icon ? <Icon icon={item.icon} size={17} box={22} /> : null}
          </>}
        </div>
      ))}
    </div>
  ))
}

/** `from` is the rectangle it opens from, and `side` the one it opens to if there is room. */
export function Menu({ from, title, items, onClose, onWillClose, side = 'below', children, z }) {
  const [inside, setInside] = useState([]), [isOpen, setOpen] = useState(false), menu = useRef(null), look = useLook(), closing = useRef(false)
  const now = inside.at(-1) ?? { title, items }
  useLayoutEffect(() => {
    const { style, offsetWidth: width, scrollHeight: height } = menu.current, room = insetsOf(), middle = from.left + from.width / 2
    const left = Math.min(Math.max(middle < window.innerWidth / 3 ? from.left : middle > window.innerWidth * 2 / 3 ? from.right - width : middle - width / 2, 8), window.innerWidth - width - 8)
    const below = window.innerHeight - room.bottom - from.bottom - 16, above = from.top - room.top - 16, goesDown = side === 'below' ? below >= Math.min(height, 300) || below >= above : above < height && below > above
    const space = Math.max(120, goesDown ? below : above), tall = Math.min(height, space)
    Object.assign(style, { left: `${left}px`, top: `${goesDown ? from.bottom + 8 : from.top - 8 - tall}px`, maxHeight: `${space}px`, transformOrigin: `${middle - left}px ${goesDown ? 0 : '100%'}` })
  }, [from, side, now])
  useEffect(() => { const frame = requestAnimationFrame(() => setOpen(true)); return () => cancelAnimationFrame(frame) }, [])
  const close = then => {
    if (closing.current) return
    closing.current = true
    setOpen(false)
    onWillClose?.()
    then?.()
    setTimeout(onClose, 200)
  }
  const choose = item => (item.keepsMenuPresented ? item.onPress?.() : close(() => item.onPress?.()))
  return createPortal(
    <div className={`${look} rns-menus`} style={{ zIndex: z }} onClick={event => { event.stopPropagation(); close() }} onPointerDown={event => event.stopPropagation()}>
      {children?.(isOpen)}
      <div ref={menu} role="menu" hidden={!now.items?.length} className={`rns-menu ${glass ? 'mw-glass mw-thick' : 'mw-regular'}${isOpen ? '' : ' closed'}`}>
        {now.title ? <div className="rns-head">{now.title}</div> : null}
        <Choices items={now.items ?? []} choose={choose} open={item => setInside([...inside, item])} />
      </div>
    </div>, layer())
}

/** A button's own menu: what to render, and what opens it. */
export function useMenu(menu) {
  const [from, setFrom] = useState()
  return [from ? <Menu from={from} {...menu} onClose={() => setFrom(undefined)} /> : null, element => setFrom(element.getBoundingClientRect())]
}
