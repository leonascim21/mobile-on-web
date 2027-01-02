// The marks of Apple's maps, and the bubble that says what one is.
import { useLayoutEffect, useRef } from 'react'
import { css, spring } from '../style'
import { Icon } from '../../symbols'

css(`
.mw-map-place>.mw-pin{left:-14px}.mw-pin{position:absolute;bottom:0;width:28px;height:33px;transform-origin:50% 100%;transition:transform .42s ${spring};filter:drop-shadow(0 1px 2px rgba(0,0,0,.28));display:flex;justify-content:center;color:#fff}
.mw-pin.on{transform:scale(1.9)}.mw-pin>svg:first-child{position:absolute;inset:0}.mw-pin>:last-child{position:relative;height:28px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600}
.mw-pin-title{position:absolute;top:2px;left:0;transform:translateX(-50%);white-space:nowrap;font-size:11px;font-weight:600;text-align:center;color:var(--label);text-shadow:0 0 2px var(--background),0 0 2px var(--background),0 0 3px var(--background),0 0 3px var(--background);pointer-events:none}
.mw-callout{position:absolute;left:0;bottom:0;transform:translateX(-50%);filter:drop-shadow(0 1px 6px rgba(0,0,0,.28));animation:mw-callout .3s ${spring};transform-origin:0 100%;padding-bottom:12px;z-index:1}
.mw-callout>div{background:#fff;border-radius:10px;overflow:hidden;color:#000}.dark .mw-callout>div{background:#2c2c2e;color:#fff}
.mw-callout::after{content:"";position:absolute;left:50%;bottom:2px;margin-left:calc(-11px - var(--off,0px));border:11px solid transparent;border-top-color:#fff;border-bottom:0}.dark .mw-callout::after{border-top-color:#2c2c2e}
.mw-callout.bare{filter:none;padding-bottom:0}.mw-callout.bare>div{background:none;border-radius:0;overflow:visible}.mw-callout.bare::after{display:none}
@keyframes mw-callout{from{opacity:0;scale:.6}}
`)

/** A balloon with its tip at the place. */
export function Pin({ color = '#ff3b30', symbol, text, isOn }) {
  return (
    <div className={`mw-pin ${isOn ? 'on' : ''}`}>
      <svg viewBox="0 0 28 33" width="28" height="33"><path d="M14 0a14 14 0 0 1 3.6 27.5c-1.4.4-2.1 1.2-2.6 2.5l-.5 1.5q-.5 1.2-1 0L13 30c-.5-1.3-1.2-2.1-2.6-2.500A14 14 0 0 1 14 0Z" fill={color} />{symbol || text ? null : <path d="M14 6a4.5 4.5 0 0 1 .9 8.900V20q-.9 1.6-1.8 0v-5.100A4.5 4.5 0 0 1 14 6Z" fill="#fff" />}</svg>
      <span>{text ? text.slice(0, 2) : symbol ? <Icon name={symbol} size={14} weight="semibold" /> : null}</span>
    </div>
  )
}

/** The bubble over a mark. It moves the map if there is no room for it. */
export function Bubble({ board, title, subtitle, isBare, offset, onClick, children }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const element = ref.current, box = element.getBoundingClientRect(), edge = element.closest('.mw-map').getBoundingClientRect(), scale = edge.width / board.size.width || 1
    // Its size while it grows is not the one that it will have.
    const wide = element.offsetWidth, tall = element.offsetHeight, x = ((box.left + box.right) / 2 - edge.left) / scale, bottom = (box.bottom - edge.top) / scale
    const right = Math.max(10 - (x - wide / 2), 0) || Math.min(board.size.width - 10 - (x + wide / 2), 0), down = Math.max(10 - (bottom - tall), 0)
    if (wide > board.size.width || (!right && !down)) return
    const [worldX, worldY] = board.world(board.size.width / 2 - right, board.size.height / 2 - down)
    board.go({ x: worldX, y: worldY }, 300)
  }, [])
  return (
    <div style={{ position: 'absolute', left: `calc(50% + ${offset?.x ?? 0}px)`, top: offset?.y ?? 0, height: 0 }}>
      <div ref={ref} className={`mw-callout ${isBare ? 'bare' : ''}`} onClick={onClick}>
        <div>{children ?? <div style={{ padding: subtitle && title ? '7px 15px' : '12px 15px', whiteSpace: 'nowrap', maxWidth: 300 }}>{title && <div style={{ fontSize: 17, fontWeight: 500, lineHeight: '21px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>}{subtitle && <div style={{ fontSize: 12, lineHeight: '16px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{subtitle}</div>}</div>}</div>
      </div>
    </div>
  )
}
