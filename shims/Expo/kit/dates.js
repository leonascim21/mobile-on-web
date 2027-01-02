// The date pickers of iOS: small buttons with a date, a calendar, or wheels.
import { useRef, useState } from 'react'
import { glass } from '../made-for'
import { Icon } from '../symbols'
import { daysBetween, daysIn, firstDay, inZone, isHalfDay, isSameDay, moved, orderOf, startOf, weeksOf, within } from './days'
import { drag } from './drag'
import { placeOf, Popover } from './popup'
import { css } from './style'
import { Wheel, Wheels } from './wheel'

css(`
.mw-dates{display:inline-flex;gap:${glass ? 6 : 8}px;flex:none}
.mw .mw-date{height:34px;padding:0 ${glass ? 12 : 11}px;border-radius:${glass ? 17 : 6}px;background:var(--fill3);font-size:17px;white-space:nowrap}
.mw .mw-date.on{color:var(--tint)}
.mw-calendar{width:100%;min-width:280px;font-size:17px;line-height:22px;touch-action:pan-y}
.mw-calendar header{display:flex;align-items:center;height:44px;padding:0 8px;font-weight:600}
.mw-calendar header button{display:flex;align-items:center;gap:5px;height:44px}
.mw-calendar header span{flex:1}
.mw-calendar header span~button{width:44px;justify-content:center;color:var(--tint)}
.mw-calendar .mw-weeks{display:grid;grid-template-columns:repeat(7,1fr);justify-items:center;text-align:center}
.mw-calendar small{font-size:13px;line-height:20px;font-weight:600;color:var(--label3);text-transform:uppercase}
.mw .mw-calendar .mw-weeks button{width:44px;height:44px;max-width:100%;border-radius:50%;font-size:20px;text-align:center}
.mw .mw-weeks button.today{color:var(--tint)}
.mw .mw-weeks button.on{background:color-mix(in srgb,var(--tint) 14%,transparent);color:var(--tint);font-weight:600;font-size:22px}
.mw .mw-weeks button.on.today{background:var(--tint);color:#fff}
.mw-weeks button:disabled{color:var(--label3)}
.mw-weeks{animation:mw-month .25s ease-out}
@keyframes mw-month{from{transform:translateX(var(--from,0));opacity:0}}
.mw-time{display:flex;align-items:center;justify-content:space-between;padding:6px 8px 8px}
`)
const numbers = (count, from = 0, digits = 1) => Array.from({ length: count }, (_, index) => String(index + from).padStart(digits, '0'))

function TimeWheels({ date, onChange, locale, every = 1, half = isHalfDay(locale), ...look }) {
  const hour = date.getHours(), halves = half && new Intl.DateTimeFormat(locale, { hour: 'numeric' }), name = at => halves.formatToParts(new Date(2000, 0, 1, at)).find(one => one.type === 'dayPeriod')?.value ?? (at < 12 ? 'AM' : 'PM')
  return (
    <>
      <Wheel {...look} label="Hours" flex="0 1 60px" align="right" loops items={half ? ['12', ...numbers(11, 1)] : numbers(24, 0, 2)} index={half ? hour % 12 : hour} onChange={next => onChange(moved(date, { hour: half ? next + (hour >= 12 ? 12 : 0) : next }))} />
      <Wheel {...look} label="Minutes" flex="0 1 60px" align={half ? 'center' : 'left'} loops items={Array.from({ length: 60 / every }, (_, index) => String(index * every).padStart(2, '0'))} index={Math.floor(date.getMinutes() / every)} onChange={next => onChange(moved(date, { minute: next * every }))} />
      {half ? <Wheel {...look} label="AM/PM" flex="0 0 56px" align="left" items={[name(0), name(12)]} index={hour < 12 ? 0 : 1} onChange={next => onChange(moved(date, { hour: hour % 12 + next * 12 }))} /> : null}
    </>
  )
}

function DateWheels({ date, onChange, locale, min, max, onlyMonth, ...look }) {
  const year = date.getFullYear(), month = date.getMonth(), first = min?.getFullYear() ?? 1, years = (max?.getFullYear() ?? 9999) - first + 1
  const wheels = {
    day: <Wheel {...look} key="day" label="Day" flex="0 0 54px" align="right" loops items={numbers(daysIn(year, month), 1)} index={date.getDate() - 1} onChange={next => onChange(moved(date, { day: next + 1 }))} />,
    month: <Wheel {...look} key="month" label="Month" flex="1 1 120px" align="left" loops items={Array.from({ length: 12 }, (_, at) => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2000, at, 1)))} index={month} onChange={next => onChange(moved(date, { month: next }))} />,
    year: <Wheel {...look} key="year" label="Year" flex="0 0 84px" align="right" items={{ length: years, at: index => String(first + index) }} index={year - first} onChange={next => onChange(moved(date, { year: first + next }))} />,
  }
  return orderOf(locale).filter(one => !onlyMonth || one !== 'day').map(one => wheels[one])
}

function DayWheel({ date, onChange, locale, min, max, ...look }) {
  const first = startOf(min ?? new Date(1970, 0, 1)), count = max ? daysBetween(first, max) + 1 : 60000, format = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' }), now = new Date()
  const dayAt = index => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index)
  return <Wheel {...look} label="Day" flex="1 0 146px" align="right" items={{ length: count, at: index => (isSameDay(dayAt(index), now) ? new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day').replace(/^./, one => one.toUpperCase()) : format.format(dayAt(index)).replace(/,/, '')) }} index={daysBetween(first, date)}
    onChange={next => { const day = dayAt(next); onChange(moved(moved(date, { day: 1, year: day.getFullYear(), month: day.getMonth() }), { day: day.getDate() })) }} />
}

/** Wheels for hours and minutes that count down, in seconds. */
function CountWheels({ seconds, onChange, every = 1, ...look }) {
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), set = (hour, minute) => onChange(Math.max((hour * 60 + minute) * 60, every * 60))
  const word = { alignSelf: 'center', fontWeight: 600, fontSize: 17, padding: '0 10px 0 2px' }
  return (
    <>
      <Wheel {...look} label="Hours" flex="0 0 56px" align="right" items={numbers(24)} index={hours} onChange={next => set(next, minutes)} /><span style={word}>{hours === 1 ? 'hour' : 'hours'}</span>
      <Wheel {...look} label="Minutes" flex="0 0 56px" align="right" items={Array.from({ length: 60 / every }, (_, index) => String(index * every))} index={Math.floor(minutes / every)} onChange={next => set(hours, next * every)} /><span style={word}>min</span>
    </>
  )
}

function Calendar({ date, onChange, locale, min, max, disabled }) {
  const [shown, setShown] = useState(() => new Date(date.getFullYear(), date.getMonth(), 1)), [isChoosing, setChoosing] = useState(false), [way, setWay] = useState(0), chosen = useRef(+date)
  if (chosen.current !== +date) { chosen.current = +date; if (shown.getMonth() !== date.getMonth() || shown.getFullYear() !== date.getFullYear()) setShown(new Date(date.getFullYear(), date.getMonth(), 1)) }
  const year = shown.getFullYear(), month = shown.getMonth(), first = firstDay(locale), today = new Date()
  const isOut = (from, to) => (min && to < startOf(min)) || (max && from > max)
  const go = by => { const next = new Date(year, month + by, 1); if (!isOut(next, new Date(year, month + by + 1, 0))) { setWay(by); setShown(next) } }
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }), name = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(shown), full = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const arrow = (by, symbol, label) => <button type="button" aria-label={label} onClick={() => go(by)}><Icon name={symbol} size={20} weight="medium" /></button>
  const down = event => drag(event, { end: (x, y) => { if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) go(x < 0 ? 1 : -1) } })
  return (
    <div className="mw-calendar" style={{ opacity: disabled ? 0.5 : undefined, pointerEvents: disabled ? 'none' : undefined }}>
      <header>
        <button type="button" aria-expanded={isChoosing} onClick={() => setChoosing(!isChoosing)} style={{ color: isChoosing ? 'var(--tint)' : undefined }}>{name}<Icon name="chevron.right" size={13} weight="bold" color="var(--tint)" style={{ rotate: isChoosing ? '90deg' : '0deg', transition: 'rotate .2s' }} /></button>
        <span />
        {isChoosing ? null : <>{arrow(-1, 'chevron.left', 'Previous Month')}{arrow(1, 'chevron.right', 'Next Month')}</>}
      </header>
      {isChoosing ? <Wheels height={284}><DateWheels onlyMonth date={shown} locale={locale} min={min} max={max} onChange={next => setShown(new Date(next.getFullYear(), next.getMonth(), 1))} /></Wheels> : (
        <div style={{ height: 284, overflow: 'hidden' }} onPointerDown={event => { if (!event.target.closest('button') || event.pointerType !== 'mouse') down(event) }}>
          <div className="mw-weeks" style={{ animation: 'none' }}>{[0, 1, 2, 3, 4, 5, 6].map(day => <small key={day}>{weekday.format(new Date(2023, 0, 1 + first + day))}</small>)}</div>
          <div className="mw-weeks" key={+shown} style={{ '--from': `${way * 30}%` }}>
            {weeksOf(year, month, first).flat().map((day, index) => {
              if (!day) return <span key={index} />
              const own = new Date(year, month, day), isOn = isSameDay(own, date)
              return <button type="button" key={index} aria-label={full.format(own)} aria-pressed={isOn} disabled={isOut(own, new Date(year, month, day, 23, 59, 59))} className={`${isOn ? 'on' : ''}${isSameDay(own, today) ? ' today' : ''}`} onClick={() => onChange(moved(moved(date, { day: 1, year, month }), { day }))}>{day}</button>
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/** `mode` is date, time, datetime or countdown, and `kind` is compact, inline or wheels. `value` counts seconds for a countdown. `onClose` hears that what a button opened is gone. */
export function DatePicker({ value, onChange, mode = 'date', kind = 'compact', min, max, every, locale, zone, disabled, color, style, half, format, scheme, accent, onClose }) {
  const [open, setOpen] = useState(), place = useRef()
  if (mode === 'countdown') return <Wheels style={style}><CountWheels seconds={value} onChange={onChange} every={every} disabled={disabled} color={color} /></Wheels>
  const own = one => one && inZone(one, zone), low = own(min), high = own(max), date = within(own(value), low, high)
  const set = next => { const real = inZone(within(next, low, high), zone, true); if (+real !== +value) onChange?.(real) }
  const all = { date, onChange: set, locale, min: low, max: high, every, disabled, color, half }
  const hasDate = mode !== 'time', hasTime = mode !== 'date'
  if (kind === 'wheels') return <Wheels style={style}>{!hasDate ? <TimeWheels {...all} /> : !hasTime ? <DateWheels {...all} /> : <><DayWheel {...all} /><TimeWheels {...all} /></>}</Wheels>
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', ...(half !== undefined && { hour12: half }) }).format(date)
  const button = (part, text) => <button type="button" disabled={disabled} className={`mw-date${open === part ? ' on' : ''}`} style={{ color: open === part ? undefined : color, opacity: disabled ? 0.5 : undefined }} onClick={event => { event.stopPropagation(); place.current = placeOf(event.currentTarget); setOpen(part) }}>{text}</button>
  const panel = (part, child, width) => <Popover scheme={scheme} open={open === part} onClose={() => { setOpen(); onClose?.() }} anchor={place.current} align="center" width={width} style={{ padding: part === 'time' ? 0 : '4px 10px', background: 'color-mix(in srgb,var(--raised) 80%,transparent)', ...(accent && { '--tint': accent }) }}>{child}</Popover>
  const timePanel = panel('time', <Wheels height={200} style={{ padding: '0 12px' }}><TimeWheels {...all} /></Wheels>, 220)
  if (kind === 'inline' && hasDate) return <div style={style}><Calendar {...all} />{hasTime ? <div className="mw-time"><span>Time</span>{button('time', time)}{timePanel}</div> : null}</div>
  return (
    <div className="mw-dates" style={style}>
      {hasDate ? button('date', format ? format(date) : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)) : null}
      {hasTime ? button('time', time) : null}
      {hasDate ? panel('date', <Calendar {...all} />, 340) : null}{hasTime ? timePanel : null}
    </div>
  )
}
