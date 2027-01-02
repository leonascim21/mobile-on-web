// The native half of react-native-charts-wrapper: its charts, drawn as DGCharts draws them on an iPhone.
import { forwardRef, useEffect, useLayoutEffect, useRef } from 'react'
import { View } from 'react-native'
import { digitsOf, eased, stepsOf, writerOf } from '../kit/chart-maths'
import { cssColor, font as usualFont } from '../kit/style'
import { provideViews, useCommands } from '../react-native/NativeModules'

const color = (value, other) => (value === undefined || value === null ? other : cssColor(value))
const fontOf = ({ textSize, fontFamily, fontWeight, fontStyle } = {}, size = 10) => `${fontStyle === 'italic' ? 'italic ' : ''}${fontWeight ?? 400} ${textSize ?? size}px ${fontFamily ? `"${fontFamily}", ` : ''}${usualFont}`
const blue = 'rgb(140,234,255)', mark = 'rgb(255,187,115)', alphaOf = (value, other) => (value ?? other) / 255
const shadeAt = (colors, index) => colors[index % colors.length]
/** All sets of a chart in one list. What is missing in an app's list stays away. */
function setsOf(kind, data = {}) {
  const all = kind === 'combined' ? [['line', data.lineData], ['bar', data.barData], ['scatter', data.scatterData], ['candle', data.candleData], ['bubble', data.bubbleData]] : [[kind === 'horizontal' ? 'bar' : kind, data]]
  return all.flatMap(([type, { dataSets = [], config } = {}]) => dataSets.map(({ values = [], label = '', config: own = {} }, index) => ({
    type, index, count: dataSets.length, label, own, shared: config ?? {}, isShown: own.visible !== false,
    colors: (own.colors ?? (own.color === undefined || own.color === null ? [] : [own.color])).map(one => cssColor(one)),
    values: values.flatMap((one, at) => {
      if (one === null || one === undefined) return []
      const raw = typeof one === 'object' && !Array.isArray(one) ? one : undefined, y = raw ? raw.y ?? raw.value ?? raw.close : one
      return [{ x: raw?.x ?? at, y: Array.isArray(y) ? y.reduce((a, b) => a + b, 0) : y, parts: Array.isArray(y) ? y : undefined, at, raw }]
    }),
  }))).map(set => ({ ...set, colors: set.colors.length ? set.colors : [blue] }))
}
/** What the app is told about a value that somebody tapped. */
const told = (kind, { type }, { x, y, parts, raw }) => ({ ...raw && { data: raw }, ...type === 'pie' ? { value: y, ...raw?.label !== undefined && { label: raw.label } } : type === 'radar' ? { value: y } : type === 'candle' ? { x, open: raw.open, close: raw.close, low: raw.shadowL, high: raw.shadowH } : { x, ...parts ? { yValues: parts } : { y }, ...type === 'bubble' && { size: raw.size } } })

function makeChart(kind) {
  const chart = { view: { x: 1, y: 1, left: 0, bottom: 0 }, picked: undefined, size: [0, 0] }, isLying = kind === 'horizontal', isRound = kind === 'pie' || kind === 'radar'
  let props = {}, sets = [], done = [1, 1], frame, plot, spots = []
  const write = (c, text, x, y, { font, fill = '#000', align = 'center', base = 'middle', turn } = {}) => { Object.assign(c, { font, fillStyle: fill, textAlign: align, textBaseline: base }); if (!turn) { c.fillText(text, x, y); return } c.save(); c.translate(x, y); c.rotate(turn); c.fillText(text, 0, 0); c.restore() }
  const wide = (c, text, font) => { c.font = font; return c.measureText(text).width }
  const line = (c, points, { width = 0.5, fill = 'gray', dash } = {}) => { c.save(); Object.assign(c, { lineWidth: width, strokeStyle: fill }); if (dash) { c.setLineDash([dash.lineLength, dash.spaceLength]); c.lineDashOffset = dash.phase ?? 0 } c.beginPath(); points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.restore() }

  /** The names of the sets, or of the pieces of a cake. Gives the room that it takes. */
  function legend(c, [width, height], isMeasured) {
    const own = props.legend ?? {}
    if (own.enabled === false) return {}
    const size = own.formSize ?? 8, font = fontOf(own), gap = own.formToTextSpace ?? 5, between = own.xEntrySpace ?? 6, tall = (own.textSize ?? 10) * 1.2, rows = own.yEntrySpace ?? 0
    const all = own.custom ? own.custom.labels.map((text, index) => ({ text, fill: cssColor(own.custom.colors[index]) })) : kind === 'pie' ? sets.flatMap(set => set.values.map(one => ({ text: one.raw?.label ?? '', fill: shadeAt(set.colors, one.at) }))) : sets.filter(one => one.isShown).flatMap(set => (set.own.stackLabels?.length ? set.own.stackLabels.map((text, index) => ({ text, fill: shadeAt(set.colors, index) })) : set.colors.map((fill, index, colors) => ({ text: index === colors.length - 1 ? set.label : '', fill }))))
    const isTall = own.orientation === 'VERTICAL', across = own.horizontalAlignment ?? 'LEFT', down = own.verticalAlignment ?? 'BOTTOM', widths = all.map(({ text }) => size + (text ? gap + wide(c, text, font) : 0)), most = isTall ? Infinity : width * (own.wordWrapEnabled ? own.maxSizePercent ?? 0.95 : 10)
    const lines = [[]]
    let long = 0
    all.forEach((one, index) => { if (isTall ? index : lines.at(-1).length && long + widths[index] > most) { lines.push([]); long = 0 } lines.at(-1).push({ ...one, wide: widths[index] }); long += widths[index] + (one.text ? between : 3) })
    const longs = lines.map(one => one.reduce((sum, { wide: part, text }, index) => sum + part + (index < one.length - 1 ? (text ? between : 3) : 0), 0)), high = lines.length * (tall + rows), widest = Math.max(...longs, 0)
    const room = own.drawInside || !all.length ? {} : isTall && across !== 'CENTER' ? { [across.toLowerCase()]: widest + 10 } : { [down === 'TOP' ? 'top' : 'bottom']: high + 6 }
    if (isMeasured) return room
    const box = isRound || own.drawInside || isTall ? [5, 3, width - 10, height - 6] : [plot.left, 3, plot.right - plot.left, height - 6], top = down === 'TOP' ? box[1] : down === 'CENTER' ? (height - high) / 2 : box[1] + box[3] - high
    lines.forEach((one, row) => {
      let x = across === 'LEFT' ? box[0] : across === 'RIGHT' ? box[0] + box[2] - (isTall ? widest : longs[row]) : box[0] + (box[2] - (isTall ? widest : longs[row])) / 2
      const y = top + row * (tall + rows) + tall / 2
      for (const { text, fill, wide: part } of one) {
        c.fillStyle = fill
        if (own.form === 'CIRCLE') { c.beginPath(); c.arc(x + size / 2, y, size / 2, 0, 7); c.fill() } else if (own.form === 'LINE') c.fillRect(x, y - 1.5, size, 3); else if (!/^(?:NONE|EMPTY)$/.test(own.form)) c.fillRect(x, y - size / 2, size, size)
        if (text) write(c, text, x + size + gap, y, { font, fill: color(own.textColor, '#000'), align: 'left' })
        x += part + (text ? between : 3)
      }
    })
    return room
  }
  /** The bubble over a value. */
  function bubble(c, x, y, { raw, y: value, parts }, stack) {
    const own = props.marker
    if (!own?.enabled) return
    const marks = raw?.marker, text = String((Array.isArray(marks) ? marks[stack ?? 0] : marks) ?? (own.digits === undefined ? Number.isInteger(value) ? `${value}.0` : value : (parts && stack !== undefined ? parts[stack] : value).toFixed(own.digits)))
    if (!text) return
    const size = own.textSize ?? 12, font = fontOf({ ...own, textSize: size }), lines = text.split('\n'), width = Math.max(...lines.map(one => wide(c, one, font))) + 16, tall = size * 1.2, height = tall * lines.length + 28, isUnder = y - height < 0, left = x - width / 2 < 0 ? x : x + width / 2 > chart.size[0] ? x - width : x - width / 2, top = isUnder ? y : y - height
    c.fillStyle = color(own.markerColor, '#fff')
    c.beginPath()
    if (isUnder) { c.rect(left, top + 11, width, height - 11); c.moveTo(x, y); c.lineTo(Math.min(x + 7.5, left + width), y + 11); c.lineTo(Math.max(x - 7.5, left), y + 11) } else { c.rect(left, top, width, height - 11); c.moveTo(x, y); c.lineTo(Math.max(x - 7.5, left), y - 11); c.lineTo(Math.min(x + 7.5, left + width), y - 11) }
    c.fill()
    lines.forEach((one, index) => write(c, one, left + width / 2, top + (isUnder ? 20 : 8) + tall * (index + 0.5), { font, fill: color(own.textColor, '#000') }))
  }

  /** The bars next to each other that an app asks for, else each at its own place. */
  const placeOf = (set, one) => {
    const { barWidth = 0.85, group } = set.shared
    if (set.type !== 'bar' || !group) return one.x
    const whole = set.count * (barWidth + group.barSpace) + group.groupSpace
    return group.fromX + one.at * whole + group.groupSpace / 2 + set.index * (barWidth + group.barSpace) + group.barSpace / 2 + barWidth / 2
  }
  function measure(c) {
    const [width, height] = chart.size, shown = sets.filter(one => one.isShown), sides = props.yAxis ?? {}, xAxis = props.xAxis ?? {}, places = shown.flatMap(set => set.values.map(one => placeOf(set, one))), half = shown.some(one => one.type === 'bar') ? (shown.find(one => one.type === 'bar').shared.barWidth ?? 0.85) / 2 : shown.some(one => one.type === 'candle' || one.type === 'bubble') ? 0.5 : 0
    const edge = (given, other) => given ?? other, low = edge(xAxis.axisMinimum, Math.min(...places) - half), high = edge(xAxis.axisMaximum, Math.max(...places) + half), x = high > low ? [low, high] : [low - 1, low + 1]
    const rangeOf = name => {
      const own = sides[name] ?? {}, mine = shown.filter(one => (one.own.axisDependency ?? 'LEFT').toLowerCase() === name), all = (mine.length ? mine : shown).flatMap(set => set.values.flatMap(one => (set.type === 'candle' ? [one.raw.shadowL, one.raw.shadowH] : one.parts ? [one.parts.filter(part => part < 0).reduce((a, b) => a + b, 0), one.parts.filter(part => part > 0).reduce((a, b) => a + b, 0)] : [one.y])))
      let [from, to] = all.length ? [own.axisMinimum ?? Math.min(...all), own.axisMaximum ?? Math.max(...all)] : [0, 1]
      const far = to - from
      if (!far) { from -= 1; to += 1 }
      return [own.axisMinimum ?? from - far * (own.spaceBottom ?? 10) / 100, own.axisMaximum ?? to + far * (own.spaceTop ?? 10) / 100]
    }
    const y = { left: rangeOf('left'), right: rangeOf('right') }, { view } = chart
    const window = ([from, to], scale, start) => { const far = (to - from) / scale, begin = from + Math.min(Math.max(start, 0), to - from - far); return [begin, begin + far] }
    const seenX = window(x, view.x, view.left), seen = { left: window(y.left, view.y, view.bottom * (y.left[1] - y.left[0])), right: window(y.right, view.y, view.bottom * (y.right[1] - y.right[0])) }
    const stepsX = stepsOf(...seenX, xAxis), stepsY = Object.fromEntries(['left', 'right'].map(name => [name, stepsOf(...seen[name], sides[name])])), room = legend(c, chart.size, true), most = props.minOffset ?? 10
    const writes = { x: writerOf(xAxis, stepsX.decimals), left: writerOf(sides.left, stepsY.left.decimals), right: writerOf(sides.right, stepsY.right.decimals) }, labels = name => stepsY[name].values.map(value => writes[name](value))
    const isOut = name => sides[name]?.enabled !== false && sides[name]?.drawLabels !== false && sides[name]?.position !== 'INSIDE_CHART', sizeOf = name => (isOut(name) ? isLying ? (sides[name]?.textSize ?? 10) * 1.2 + 8 : Math.max(...labels(name).map(one => wide(c, one, fontOf(sides[name]))), 0) + 10 : 0)
    const turn = xAxis.labelRotationAngle ?? 0, hasX = xAxis.enabled !== false && xAxis.drawLabels !== false, angle = Math.abs(turn) * Math.PI / 180, long = Math.max(...stepsX.values.map(one => wide(c, writes.x(one), fontOf(xAxis))), 0), size = (xAxis.textSize ?? 10) * 1.2, tallX = !hasX ? 0 : isLying ? long + 10 : long * Math.sin(angle) + size * Math.cos(angle) + 8, where = xAxis.position ?? 'TOP'
    const first = /^(?:TOP|BOTH_SIDED)$/.test(where) ? tallX : 0, last = /^(?:BOTTOM|BOTH_SIDED)$/.test(where) ? tallX : 0, extra = props.extraOffsets ?? {}, more = name => (room[name] ?? 0) + (extra[name] ?? 0)
    const offsets = isLying ? { left: last, right: first, top: sizeOf('left'), bottom: sizeOf('right') } : { left: sizeOf('left'), right: sizeOf('right'), top: first, bottom: last }, given = props.viewPortOffsets
    plot = { x: seenX, all: x, y: seen, whole: y, stepsX, stepsY, writes, turn, hasX, where, left: given?.left ?? Math.max(offsets.left + more('left'), most), right: width - (given?.right ?? Math.max(offsets.right + more('right'), most)), top: given?.top ?? Math.max(offsets.top + more('top'), most), bottom: height - (given?.bottom ?? Math.max(offsets.bottom + more('bottom'), most)) }
    const across = (value, [from, to], start, end) => start + (value - from) / (to - from) * (end - start)
    plot.at = (x, y, name = 'left') => { const isTurned = sides[name]?.inverted; return isLying ? [across(y, seen[name], isTurned ? plot.right : plot.left, isTurned ? plot.left : plot.right), across(x, seenX, plot.bottom, plot.top)] : [across(x, seenX, plot.left, plot.right), across(y, seen[name], isTurned ? plot.top : plot.bottom, isTurned ? plot.bottom : plot.top)] }
    plot.value = (x, y) => (isLying ? [across(y, [plot.bottom, plot.top], ...seenX), across(x, [plot.left, plot.right], ...seen.left)] : [across(x, [plot.left, plot.right], ...seenX), across(y, [plot.bottom, plot.top], ...seen.left)])
  }
  const limits = (c, own, name) => { for (const one of own?.limitLines ?? []) {
    const ends = name === 'x' ? [plot.at(one.limit, plot.y.left[0]), plot.at(one.limit, plot.y.left[1])] : [plot.at(plot.x[0], one.limit, name), plot.at(plot.x[1], one.limit, name)], isRight = !/^LEFT/.test(one.labelPosition ?? 'RIGHT_TOP'), isUnder = /BOTTOM$/.test(one.labelPosition ?? ''), [[x, y], [toX]] = ends
    line(c, ends, { width: one.lineWidth ?? 2, fill: color(one.lineColor, 'rgb(237,91,91)'), dash: one.lineDashLengths && { lineLength: one.lineDashLengths[0], spaceLength: one.lineDashLengths[1] ?? one.lineDashLengths[0], phase: one.lineDashPhase } })
    if (one.label) write(c, one.label, name === 'x' ? x + (isRight ? 5 : -5) : isRight ? Math.max(x, toX) - 5 : Math.min(x, toX) + 5, name === 'x' ? isUnder ? plot.bottom - 8 : plot.top + 8 : y + (isUnder ? 9 : -9), { font: fontOf({ ...one, textSize: one.valueFont }, 13), fill: color(one.valueTextColor, '#000'), align: isRight !== (name === 'x') ? 'right' : 'left' })
  } }
  /** A curve through points, as DGCharts bends it. */
  function curve(points, mode, much = 0.2) {
    const path = new Path2D()
    points.forEach(([x, y], index) => {
      const [fromX, fromY] = points[index - 1] ?? []
      if (!index) path.moveTo(x, y)
      else if (mode === 'STEPPED') { path.lineTo(x, fromY); path.lineTo(x, y) }
      else if (mode === 'HORIZONTAL_BEZIER') path.bezierCurveTo(fromX + (x - fromX) / 2, fromY, fromX + (x - fromX) / 2, y, x, y)
      else if (mode === 'CUBIC_BEZIER') { const before = points[index - 2] ?? points[index - 1], after = points[index + 1] ?? points[index]; path.bezierCurveTo(fromX + (x - before[0]) * much, fromY + (y - before[1]) * much, x - (after[0] - fromX) * much, y - (after[1] - fromY) * much, x, y) }
      else path.lineTo(x, y)
    })
    return path
  }
  const gradientOf = (c, { colors, positions, angle = 90 }, { left, top, right, bottom }) => { const turn = -angle * Math.PI / 180, [x, y] = [(left + right) / 2, (top + bottom) / 2], [a, b] = [Math.cos(turn) * (right - left) / 2, Math.sin(turn) * (bottom - top) / 2], shade = c.createLinearGradient(x - a, y - b, x + a, y + b); colors.forEach((one, index) => shade.addColorStop(Math.min(Math.max(positions?.[index] ?? index / Math.max(colors.length - 1, 1), 0), 1), cssColor(one))); return shade }
  const values = (c, set, range) => { const { own } = set; return own.drawValues === false ? () => {} : ((write_, font) => (one, x, y, value = one.y, more = {}) => write(c, write_(value, one.x), x, y, { font, fill: color(own.valueTextColor, '#000'), ...more }))(writerOf(own, digitsOf(range)), fontOf({ ...own, textSize: own.valueTextSize }, 7)) }

  const painters = {
    line(c, set, range) {
      const { own, values: all, colors } = set, name = (own.axisDependency ?? 'LEFT').toLowerCase(), base = plot.y[name][0], points = all.slice(0, Math.max(Math.ceil(all.length * done[0]), 1)).map(one => plot.at(one.x, base < 0 ? one.y * done[1] : base + (one.y - base) * done[1], name)), path = curve(points, own.mode, own.drawCubicIntensity), put = values(c, set, range)
      if (!points.length) return
      if (own.drawFilled) {
        const floor = plot.at(0, own.fillFormatter?.min ?? (plot.whole[name][0] > 0 ? plot.whole[name][0] : plot.whole[name][1] < 0 ? plot.whole[name][1] : 0), name)[1], area = new Path2D(path)
        area.lineTo(points.at(-1)[0], floor)
        area.lineTo(points[0][0], floor)
        area.closePath()
        c.save()
        c.globalAlpha = alphaOf(own.fillAlpha, 85)
        c.fillStyle = own.fillGradient ? gradientOf(c, own.fillGradient, plot) : color(own.fillColor, blue)
        c.fill(area)
        c.restore()
      }
      Object.assign(c, { lineWidth: own.lineWidth ?? 1, lineJoin: 'miter' })
      if (own.dashedLine) c.setLineDash([own.dashedLine.lineLength, own.dashedLine.spaceLength])
      if (colors.length > 1 && own.mode !== 'CUBIC_BEZIER') points.slice(1).forEach((to, index) => { c.strokeStyle = shadeAt(colors, index); c.stroke(curve([points[index], to], own.mode)) })
      else { c.strokeStyle = colors[0]; c.stroke(path) }
      c.setLineDash([])
      const radius = own.circleRadius ?? 8, circles = (own.circleColors ?? (own.circleColor === undefined ? [] : [own.circleColor])).map(one => cssColor(one))
      points.forEach(([x, y], index) => {
        if (own.drawCircles !== false) { c.fillStyle = shadeAt(circles.length ? circles : [blue], index); c.beginPath(); c.arc(x, y, radius, 0, 7); c.fill(); if (own.drawCircleHole !== false && radius > 4) { c.fillStyle = color(own.circleHoleColor, '#fff'); c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill() } }
        put(all[index], x, y - (own.drawCircles === false ? radius : radius * 1.75) - 2)
        spots.push({ set, one: all[index], x, y })
      })
    },
    bar(c, set, range) {
      const { own, shared, colors } = set, name = (own.axisDependency ?? 'LEFT').toLowerCase(), half = (shared.barWidth ?? 0.85) / 2, put = values(c, set, range)
      for (const one of set.values) {
        const place = placeOf(set, one)
        let [up, down] = [0, 0]
        ;(one.parts ?? [one.y]).forEach((part, index, parts) => {
          const from = part >= 0 ? up : down, to = from + part
          if (part >= 0) up = to; else down = to
          const a = plot.at(place - half, from * done[1], name), b = plot.at(place + half, to * done[1], name), box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
          c.fillStyle = shadeAt(colors, one.parts ? index : one.at)
          c.fillRect(...box)
          spots.push({ set, one, stack: one.parts ? index : undefined, box, x: isLying ? b[0] : box[0] + box[2] / 2, y: isLying ? box[1] + box[3] / 2 : b[1], fill: color(own.highlightColor, '#000'), alpha: alphaOf(own.highlightAlpha, 120) })
          if (parts.length > 1 ? part : true) put(one, isLying ? b[0] + (part >= 0 ? 4.5 : -4.5) : box[0] + box[2] / 2, isLying ? box[1] + box[3] / 2 : b[1] + (part >= 0 ? -7 : 9), part, { align: isLying ? part >= 0 ? 'left' : 'right' : 'center' })
        })
      }
    },
    scatter(c, set, range) {
      const { own } = set, size = own.scatterShapeSize ?? 10, half = size / 2, put = values(c, set, range)
      for (const one of set.values) {
        const [x, y] = plot.at(one.x, one.y * done[1], (own.axisDependency ?? 'LEFT').toLowerCase()), shape = own.scatterShape ?? 'SQUARE'
        Object.assign(c, { fillStyle: shadeAt(set.colors, one.at), strokeStyle: shadeAt(set.colors, one.at), lineWidth: 1 })
        c.beginPath()
        if (shape === 'CIRCLE') c.arc(x, y, half, 0, 7); else if (shape === 'TRIANGLE') { c.moveTo(x, y - half); c.lineTo(x + half, y + half); c.lineTo(x - half, y + half) } else if (shape === 'CROSS') { c.moveTo(x - half, y); c.lineTo(x + half, y); c.moveTo(x, y - half); c.lineTo(x, y + half) } else if (shape === 'X') { c.moveTo(x - half, y - half); c.lineTo(x + half, y + half); c.moveTo(x + half, y - half); c.lineTo(x - half, y + half) } else c.rect(x - half, y - half, size, size)
        if (/^(?:CROSS|X)$/.test(shape)) c.stroke(); else c.fill()
        if (own.scatterShapeHoleRadius) { c.fillStyle = color(own.scatterShapeHoleColor, '#fff'); c.beginPath(); c.arc(x, y, own.scatterShapeHoleRadius, 0, 7); c.fill() }
        put(one, x, y - half - 6)
        spots.push({ set, one, x, y })
      }
    },
    bubble(c, set, range) {
      const most = Math.max(...sets.filter(one => one.type === 'bubble').flatMap(one => one.values.map(({ raw }) => raw.size)), 1), whole = Math.min(Math.abs(plot.at(1, 0)[0] - plot.at(0, 0)[0]), plot.bottom - plot.top), put = values(c, set, range)
      for (const one of set.values) { const [x, y] = plot.at(one.x, one.y * done[1], (set.own.axisDependency ?? 'LEFT').toLowerCase()), radius = whole * Math.sqrt(one.raw.size / most) / 2; c.fillStyle = shadeAt(set.colors, one.at); c.beginPath(); c.arc(x, y, radius, 0, 7); c.fill(); put(one, x, y, one.raw.size); spots.push({ set, one, x, y, radius }) }
    },
    candle(c, set, range) {
      const { own } = set, space = own.barSpace ?? 0.1, name = (own.axisDependency ?? 'LEFT').toLowerCase(), put = values(c, set, range)
      for (const one of set.values) {
        const { open, close, shadowH: high, shadowL: low } = one.raw, [x] = plot.at(one.x, 0, name), y = value => plot.at(0, value * done[1], name)[1], [left] = plot.at(one.x - 0.5 + space, 0, name), width = (x - left) * 2, side = open > close ? 'decreasing' : open < close ? 'increasing' : 'neutral', fill = color(own[`${side}Color`], shadeAt(set.colors, one.at)), isLine = (own[`${side}PaintStyle`] ?? (side === 'increasing' ? 'STROKE' : 'FILL')) === 'STROKE', top = Math.min(y(open), y(close)), tall = Math.max(Math.abs(y(open) - y(close)), side === 'neutral' ? 1 : 0)
        line(c, [[x, y(high)], [x, top]], { width: own.shadowWidth ?? 1.5, fill: own.shadowColorSameAsCandle ? fill : color(own.shadowColor, fill) })
        line(c, [[x, top + tall], [x, y(low)]], { width: own.shadowWidth ?? 1.5, fill: own.shadowColorSameAsCandle ? fill : color(own.shadowColor, fill) })
        Object.assign(c, { fillStyle: fill, strokeStyle: fill, lineWidth: own.shadowWidth ?? 1.5 })
        c[isLine ? 'strokeRect' : 'fillRect'](left, top, width, tall)
        put(one, x, y(high) - 7, high)
        spots.push({ set, one, x, y: (y(low) + y(high)) / 2 })
      }
    },
  }
  function drawSides(c) {
    const xAxis = props.xAxis ?? {}, sides = props.yAxis ?? {}, { left, right, top, bottom } = plot
    if (props.drawGridBackground) { c.fillStyle = color(props.gridBackgroundColor, 'rgb(240,240,240)'); c.fillRect(left, top, right - left, bottom - top) }
    const behind = own => own?.drawLimitLinesBehindData
    if (xAxis.enabled !== false && xAxis.drawGridLines !== false) for (const value of plot.stepsX.values) line(c, [plot.at(value, plot.y.left[0]), plot.at(value, plot.y.left[1])], { width: xAxis.gridLineWidth ?? 0.5, fill: color(xAxis.gridColor, 'rgba(127,127,127,.9)'), dash: xAxis.gridDashedLine })
    for (const name of ['left', 'right']) {
      const own = sides[name] ?? {}
      if (own.enabled === false) continue
      if (own.drawGridLines !== false) for (const value of plot.stepsY[name].values) line(c, [plot.at(plot.x[0], value, name), plot.at(plot.x[1], value, name)], { width: own.gridLineWidth ?? 0.5, fill: color(own.gridColor, 'rgba(127,127,127,.9)'), dash: own.gridDashedLine })
      if (own.zeroLine?.enabled) line(c, [plot.at(plot.x[0], 0, name), plot.at(plot.x[1], 0, name)], { width: own.zeroLine.lineWidth ?? 1, fill: color(own.zeroLine.lineColor, 'gray') })
      if (behind(own)) limits(c, own, name)
    }
    if (behind(xAxis)) limits(c, xAxis, 'x')
    return () => {
      for (const name of ['left', 'right']) {
        const own = sides[name] ?? {}, isLeft = name === 'left', isIn = own.position === 'INSIDE_CHART', at = isLying ? isLeft ? top : bottom : isLeft ? left : right
        if (own.enabled === false) continue
        if (own.drawAxisLine !== false) line(c, isLying ? [[left, at], [right, at]] : [[at, top], [at, bottom]], { width: own.axisLineWidth ?? 0.5, fill: color(own.axisLineColor, 'gray') })
        if (own.drawLabels !== false) for (const value of plot.stepsY[name].values) { const [x, y] = plot.at(plot.x[0], value, name), look = { font: fontOf(own), fill: color(own.textColor, '#000') }, text = plot.writes[name](value); if (isLying) write(c, text, x, at + (isLeft ? -9 : 9), look); else write(c, text, at + (isLeft !== isIn ? -5 : 5), y, { ...look, align: isLeft !== isIn ? 'right' : 'left' }) }
        if (!behind(own)) limits(c, own, name)
      }
      if (xAxis.enabled === false) return
      const places = /^BOTH/.test(plot.where) ? [true, false] : [/^TOP/.test(plot.where)], isIn = /INSIDE$/.test(plot.where)
      for (const isTop of places) {
        const at = isLying ? isTop ? right : left : isTop ? top : bottom, turn = plot.turn * Math.PI / 180, way = (isTop ? -1 : 1) * (isIn ? -1 : 1)
        if (xAxis.drawAxisLine !== false) line(c, isLying ? [[at, top], [at, bottom]] : [[left, at], [right, at]], { width: xAxis.axisLineWidth ?? 0.5, fill: color(xAxis.axisLineColor, 'gray') })
        if (!plot.hasX) continue
        const { values: all } = plot.stepsX, shift = xAxis.centerAxisLabels && all.length > 1 ? (all[1] - all[0]) / 2 : 0, look = { font: fontOf(xAxis), fill: color(xAxis.textColor, '#000') }, size = xAxis.textSize ?? 10
        for (const value of all) {
          const text = plot.writes.x(value), [x, y] = plot.at(value + shift, plot.y.left[0])
          if (!text || (isLying ? y < top - 1 || y > bottom + 1 : x < left - 1 || x > right + 1)) continue
          if (isLying) { write(c, text, at - way * 5, y, { ...look, align: way > 0 ? 'right' : 'left' }); continue }
          const long = wide(c, text, look.font), held = xAxis.avoidFirstLastClipping ? Math.min(Math.max(x, left + long / 2), right - long / 2) : x
          write(c, text, turn ? x : held, at + way * (turn ? 5 : 4 + size * 0.6), { ...look, turn, align: turn ? (turn > 0) === (way > 0) ? 'left' : 'right' : 'center' })
        }
      }
      if (!behind(xAxis)) limits(c, xAxis, 'x')
      if (props.drawBorders) { c.strokeStyle = color(props.borderColor, '#000'); c.lineWidth = props.borderWidth ?? 1; c.strokeRect(left, top, right - left, bottom - top) }
    }
  }
  function drawCross(c) {
    measure(c)
    const finish = drawSides(c), shown = sets.filter(one => one.isShown), rangeOf = type => { const all = shown.filter(one => one.type === type).flatMap(one => one.values.map(({ y }) => y)); return Math.max(...all) - Math.min(...all) || Math.abs(all[0]) || 1 }
    c.save()
    c.beginPath()
    c.rect(plot.left - 0.5, 0, plot.right - plot.left + 1, chart.size[1])
    c.clip()
    for (const type of ['bar', 'bubble', 'line', 'candle', 'scatter']) for (const set of shown) if (set.type === type) painters[type](c, set, rangeOf(type))
    const on = spotOf(chart.picked)
    if (on) {
      const { set: { own, type }, x, y, box } = on
      if (box) { c.globalAlpha = on.alpha; c.fillStyle = on.fill; c.fillRect(...box); c.globalAlpha = 1 }
      else if (type === 'bubble') { c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, on.radius, 0, 7); c.stroke() }
      else { const look = { width: own.highlightLineWidth ?? 0.5, fill: color(own.highlightColor, mark) }; if (own.drawVerticalHighlightIndicator !== false) line(c, [[x, plot.top], [x, plot.bottom]], look); if (own.drawHorizontalHighlightIndicator !== false) line(c, [[plot.left, y], [plot.right, y]], look) }
    }
    c.restore()
    finish()
    if (on && on.x >= plot.left - 1 && on.x <= plot.right + 1) bubble(c, on.x, on.y, on.one, on.stack)
  }
  function drawPie(c) {
    const [width, height] = chart.size, room = legend(c, chart.size, true), extra = props.extraOffsets ?? {}, side = name => Math.max((room[name] ?? 0) + (extra[name] ?? 0), props.minOffset ?? 0), box = [side('left'), side('top'), width - side('right'), height - side('bottom')], [set] = sets
    if (!set) return
    const { own, colors } = set, all = set.values, sum = all.reduce((total, { y }) => total + Math.abs(y), 0) || 1, shift = own.selectionShift ?? 18, radius = Math.max(Math.min(box[2] - box[0], box[3] - box[1]) / 2 - shift, 1), [x, y] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], hole = radius * (props.holeRadius ?? 50) / 100, most = (props.maxAngle ?? 360) * Math.PI / 180
    const isShare = props.usePercentValues, put = values(c, set, isShare ? 100 : Math.max(...all.map(one => one.y)) - Math.min(...all.map(one => one.y))), gap = (own.sliceSpace ?? 0) / radius
    let angle = -Math.PI / 2
    for (const one of all) {
      const far = Math.abs(one.y) / sum * most * done[1], start = angle * 1, middle = angle + far / 2, isOn = chart.picked?.[1] === one.at, outer = radius + (isOn ? shift : 0), space = all.length > 1 ? Math.min(gap, far) : 0
      c.fillStyle = shadeAt(colors, one.at)
      c.beginPath()
      c.arc(x, y, outer, start + space / 2, start + far - space / 2)
      c.arc(x, y, hole, start + far - space / 2, start + space / 2, true)
      c.fill()
      angle += far
      const at = part => [x + Math.cos(middle) * part, y + Math.sin(middle) * part], hasName = props.drawEntryLabels !== false && one.raw?.label, isOutX = own.xValuePosition === 'OUTSIDE_SLICE', isOutY = own.yValuePosition === 'OUTSIDE_SLICE', value = isShare ? one.y / sum * 100 : one.y, size = own.valueTextSize ?? 7, names = { font: fontOf({ fontFamily: props.entryLabelFontFamily, textSize: props.entryLabelTextSize }, 13), fill: color(props.entryLabelColor, '#fff') }
      spots.push({ set, one, x: at((hole + radius) / 2)[0], y: at((hole + radius) / 2)[1], angle: [start, start + far], rings: [hole, radius], centre: [x, y] })
      const inner = at(hole + (radius - hole) / 2), isRight = Math.cos(middle) >= 0
      if (isOutX || isOutY) {
        const from = at(radius * (own.valueLinePart1OffsetPercentage ?? 75) / 100), bend = at(radius * (1 + (own.valueLinePart1Length ?? 0.3))), end = [bend[0] + (isRight ? 1 : -1) * radius * (own.valueLinePart2Length ?? 0.4), bend[1]], look = { align: isRight ? 'left' : 'right' }
        line(c, [from, bend, end], { width: own.valueLineWidth ?? 1, fill: color(own.valueLineColor, '#000') })
        if (isOutY) put(one, end[0] + (isRight ? 4 : -4), end[1] - (isOutX && hasName ? size * 0.6 : 0), value, look)
        if (isOutX && hasName) write(c, one.raw.label, end[0] + (isRight ? 4 : -4), end[1] + (isOutY ? (props.entryLabelTextSize ?? 13) * 0.6 : 0), { ...names, ...look })
      }
      const both = hasName && !isOutX && !isOutY && own.drawValues !== false
      if (!isOutY) put(one, inner[0], inner[1] - (both ? size * 0.6 : 0), value)
      if (hasName && !isOutX) write(c, one.raw.label, inner[0], inner[1] + (both ? (props.entryLabelTextSize ?? 13) * 0.6 : 0), names)
    }
    if (hole) {
      c.fillStyle = color(props.holeColor, '#fff')
      c.beginPath(); c.arc(x, y, hole, 0, 7); c.fill()
      const ring = radius * (props.transparentCircleRadius ?? 55) / 100
      if (ring > hole) { c.save(); c.globalAlpha = 105 / 255; c.fillStyle = color(props.transparentCircleColor, '#fff'); c.beginPath(); c.arc(x, y, ring, 0, 7); c.arc(x, y, hole, 7, 0, true); c.fill(); c.restore() }
    }
    const middle = props.styledCenterText ?? (props.centerText ? { text: props.centerText } : undefined)
    if (middle?.text) { const size = middle.size ?? 12; middle.text.split('\n').forEach((text, index, lines) => write(c, text, x, y + (index - (lines.length - 1) / 2) * size * 1.2, { font: fontOf({ fontFamily: middle.fontFamily, textSize: size }), fill: color(middle.color, '#000') })) }
    const on = spotOf(chart.picked)
    if (on) bubble(c, on.x, on.y, on.one)
  }
  function drawRadar(c) {
    const [width, height] = chart.size, room = legend(c, chart.size, true), xAxis = props.xAxis ?? {}, own = Array.isArray(props.yAxis) ? {} : props.yAxis ?? {}, shown = sets.filter(one => one.isShown), count = Math.max(...shown.map(one => one.values.length), 1), names = writerOf({ ...xAxis, valueFormatter: xAxis.valueFormatter ?? props.data?.labels }), labels = Array.from({ length: count }, (_, index) => names(index)), font = fontOf(xAxis)
    const around = Math.max(...labels.map(one => wide(c, one, font)), 0) + 6, extra = props.extraOffsets ?? {}, left = Math.max(room.left ?? 0, around) + (extra.left ?? 0), right = width - Math.max(room.right ?? 0, around) - (extra.right ?? 0), top = (room.top ?? 0) + 18 + (extra.top ?? 0), bottom = height - (room.bottom ?? 0) - 18 - (extra.bottom ?? 0), [x, y] = [(left + right) / 2, (top + bottom) / 2], radius = Math.max(Math.min(right - left, bottom - top) / 2, 1)
    const all = shown.flatMap(one => one.values.map(({ y: value }) => value)), far = Math.max(...all) - Math.min(...all) || 1, steps = stepsOf(own.axisMinimum ?? Math.min(...all) - far * (own.spaceBottom ?? 10) / 100, own.axisMaximum ?? Math.max(...all) + far * (own.spaceTop ?? 10) / 100, own), low = own.axisMinimum ?? steps.values[0], high = own.axisMaximum ?? steps.values.at(-1) + (steps.values[1] - steps.values[0] || 0)
    const spot = (index, value) => { const angle = -Math.PI / 2 + index / count * 2 * Math.PI, part = radius * (value - low) / (high - low || 1); return [x + Math.cos(angle) * part, y + Math.sin(angle) * part] }, ring = values_ => [...values_, values_[0]]
    if (props.drawWeb !== false) {
      c.save()
      c.globalAlpha = alphaOf(props.webAlpha, 150)
      for (let index = 0; index < count; index += 1 + (props.skipWebLineCount ?? 0)) line(c, [[x, y], spot(index, high)], { width: props.webLineWidth ?? 1.5, fill: color(props.webColor, 'rgb(122,122,122)') })
      for (const value of [...steps.values.filter(one => one < high), high]) line(c, ring(labels.map((_, index) => spot(index, value))), { width: props.webLineWidthInner ?? 0.75, fill: color(props.webColorInner, 'rgb(122,122,122)') })
      c.restore()
    }
    for (const set of shown) {
      const points = set.values.map(one => spot(one.at, low + (one.y - low) * done[1])), path = new Path2D()
      points.forEach((point, index) => (index ? path.lineTo(...point) : path.moveTo(...point)))
      path.closePath()
      if (set.own.drawFilled) { c.save(); c.globalAlpha = alphaOf(set.own.fillAlpha, 85); c.fillStyle = set.own.fillGradient ? gradientOf(c, set.own.fillGradient, { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius }) : color(set.own.fillColor, blue); c.fill(path); c.restore() }
      Object.assign(c, { strokeStyle: set.colors[0], lineWidth: set.own.lineWidth ?? 1 })
      c.stroke(path)
      const put = values(c, set, far)
      points.forEach(([a, b], index) => { put(set.values[index], a, b - 8); spots.push({ set, one: set.values[index], x: a, y: b }) })
    }
    if (xAxis.enabled !== false && xAxis.drawLabels !== false) labels.forEach((text, index) => { const angle = -Math.PI / 2 + index / count * 2 * Math.PI; write(c, text, x + Math.cos(angle) * (radius + around / 2), y + Math.sin(angle) * (radius + 10), { font, fill: color(xAxis.textColor, '#000') }) })
    if (own.enabled !== false && own.drawLabels !== false) { const text = writerOf(own, steps.decimals); for (const value of steps.values) write(c, text(value), x + 10, spot(0, value)[1], { font: fontOf(own), fill: color(own.textColor, '#000'), align: 'left' }) }
    const on = spotOf(chart.picked)
    if (on) { const look = { width: on.set.own.highlightLineWidth ?? 0.5, fill: color(on.set.own.highlightColor, mark) }; line(c, [[on.x, y - radius], [on.x, y + radius]], look); line(c, [[x - radius, on.y], [x + radius, on.y]], look); bubble(c, on.x, on.y, on.one) }
  }
  const spotOf = picked => picked && spots.find(one => sets.indexOf(one.set) === picked[0] && one.one.at === picked[1] && (picked[2] === undefined || one.stack === undefined || one.stack === picked[2]))

  chart.draw = () => {
    frame = undefined
    const { canvas, size: [width, height] } = chart
    if (!canvas || !width || !height) return
    const scale = window.devicePixelRatio || 1, c = canvas.getContext('2d')
    Object.assign(canvas, { width: Math.round(width * scale), height: Math.round(height * scale) })
    c.scale(scale, scale)
    spots = []
    if (!sets.some(one => one.values.length)) { write(c, props.noDataText ?? 'No chart data available.', width / 2, height / 2, { font: fontOf({}, 12), fill: color(props.noDataTextColor, '#000') }); return }
    if (kind === 'pie') drawPie(c); else if (kind === 'radar') drawRadar(c); else drawCross(c)
    legend(c, chart.size)
    const { text, textColor, textSize, positionX, positionY } = props.chartDescription ?? {}
    if (text) write(c, text, positionX ?? width - 10, positionY ?? height - 10 - (textSize ?? 10) / 2, { font: fontOf({ textSize }), fill: color(textColor, '#000'), align: 'right' })
  }
  chart.changed = () => { frame ??= requestAnimationFrame(chart.draw) }
  chart.take = next => {
    const isNew = next.data !== props.data
    props = next
    if (isNew) { sets = setsOf(kind, next.data ?? undefined); if (next.data) chart.begin() }
    chart.changed()
  }
  /** What the app asks to have marked, in numbers of ours. */
  chart.mark = list => { const [one] = list ?? []; chart.picked = undefined; if (one) { const order = one.dataIndex === undefined ? undefined : ['line', 'bar', 'scatter', 'candle', 'bubble'][one.dataIndex], all = sets.filter(set => !order || set.type === order), set = all[one.dataSetIndex ?? 0], found = set?.values.find(({ x, at }) => (isRound ? at === one.x : x === one.x)); if (found) chart.picked = [sets.indexOf(set), found.at, one.stackIndex] } chart.changed() }
  let moving
  /** The chart grows when it is first seen, if the app asks for it. */
  chart.begin = () => {
    const { durationX = 0, durationY = 0, easingX, easingY } = props.animation ?? {}, start = performance.now(), part = (now, time, how) => (time ? eased(how, Math.min((now - start) / time, 1)) : 1)
    cancelAnimationFrame(moving)
    if (!durationX && !durationY) { done = [1, 1]; return }
    done = [part(start, durationX, easingX), part(start, durationY, easingY)]
    moving = requestAnimationFrame(function step(now) { done = [part(now, durationX, easingX), part(now, durationY, easingY)]; chart.draw(); if (now - start < Math.max(durationX, durationY)) moving = requestAnimationFrame(step) })
  }
  const limit = () => { const { view } = chart; view.x = Math.min(Math.max(view.x, 1), props.maxScale?.x ?? 100); view.y = Math.min(Math.max(view.y, 1), props.maxScale?.y ?? 100); if (!plot) return; const far = plot.all[1] - plot.all[0]; view.left = Math.min(Math.max(view.left, 0), far - far / view.x); view.bottom = Math.min(Math.max(view.bottom, 0), 1 - 1 / view.y) }
  const tell = action => { if (!plot) return; const { view } = chart, middle = plot.value((plot.left + plot.right) / 2, (plot.top + plot.bottom) / 2); props.onChange?.({ nativeEvent: { action, scaleX: view.x, scaleY: view.y, centerX: middle[0], centerY: middle[1], left: plot.x[0], right: plot.x[1], bottom: plot.y.left[0], top: plot.y.left[1] } }) }
  chart.zoom = ({ scaleX = 1, scaleY = 1, xValue, yValue }, isTold) => {
    if (!plot) return
    const { view } = chart, far = plot.all[1] - plot.all[0], tall = plot.whole.left[1] - plot.whole.left[0]
    Object.assign(view, { x: scaleX, y: scaleY })
    limit()
    if (xValue !== undefined) view.left = xValue - plot.all[0] - far / view.x / 2
    if (yValue !== undefined) view.bottom = (yValue - plot.whole.left[0]) / tall - 1 / view.y / 2
    limit()
    chart.draw()
    if (isTold) tell('chartScaled')
  }
  chart.show = ({ x }) => { if (!plot || !x) return; const far = plot.all[1] - plot.all[0]; if (x.max) chart.view.x = Math.max(far / x.max, 1); if (x.min) props = { ...props, maxScale: { ...props.maxScale, x: far / x.min } }; limit(); chart.changed() }
  chart.move = (x, y, time = 0, isMiddle) => {
    if (!plot) return
    const { view } = chart, from = { ...view }, far = (plot.all[1] - plot.all[0]) / view.x, tall = plot.whole.left[1] - plot.whole.left[0], to = { left: x - plot.all[0] - (isMiddle ? far / 2 : 0), bottom: y === undefined ? view.bottom : (y - plot.whole.left[0]) / tall - 1 / view.y / 2 }, start = performance.now()
    const step = now => { const part = time ? Math.min((now - start) / time, 1) : 1; view.left = from.left + (to.left - from.left) * part; view.bottom = from.bottom + (to.bottom - from.bottom) * part; limit(); chart.draw(); if (part < 1) requestAnimationFrame(step); else tell('chartTranslated') }
    step(start)
  }
  const near = (x, y) => {
    if (kind === 'pie') return spots.find(({ angle: [from, to], rings, centre }) => { const far = Math.hypot(x - centre[0], y - centre[1]), angle = Math.atan2(y - centre[1], x - centre[0]), turned = angle < -Math.PI / 2 ? angle + 2 * Math.PI : angle; return far >= rings[0] && far <= rings[1] && turned >= from && turned < to })
    const all = spots.filter(({ set }) => set.own.highlightEnabled !== false), inside = all.find(({ box }) => box && (isLying ? y >= box[1] && y <= box[1] + box[3] : x >= box[0] && x <= box[0] + box[2]) && (isLying ? x >= box[0] && x <= box[0] + box[2] : y >= box[1] && y <= box[1] + box[3]))
    if (inside) return inside
    const far = one => (isLying ? Math.abs(one.y - y) : Math.abs(one.x - x)), least = Math.min(...all.map(far))
    return kind === 'radar' ? all.toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] : all.filter(one => far(one) < least + 0.5).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).find(one => far(one) < (props.maxHighlightDistance ?? 500))
  }
  chart.tap = (x, y) => {
    if (props.touchEnabled === false || props.highlightPerTapEnabled === false) return
    const one = near(x, y), next = one && [sets.indexOf(one.set), one.one.at, one.stack]
    // The same one again is none.
    chart.picked = next && String(next) !== String(chart.picked) ? next : undefined
    props.onSelect?.({ nativeEvent: chart.picked ? told(kind, one.set, one.one) : null })
    chart.changed()
  }
  /** Lets fingers and the mouse move a chart that is larger than its view, and make it larger. */
  chart.listen = element => {
    const fingers = new Map(), at = event => { const box = element.getBoundingClientRect(), scale = box.width / element.offsetWidth || 1; return [(event.clientX - box.left) / scale, (event.clientY - box.top) / scale] }
    let start, isFar, tapped = 0
    const grip = () => { const all = [...fingers.values()]; return { x: all.reduce((sum, one) => sum + one[0], 0) / all.length, y: all.reduce((sum, one) => sum + one[1], 0) / all.length, far: all[1] ? Math.hypot(all[1][0] - all[0][0], all[1][1] - all[0][1]) : 0 } }
    const again = () => { start = { ...grip(), view: { ...chart.view }, value: plot?.value(...Object.values(grip())) } }
    const can = name => props.touchEnabled !== false && props[name] !== false, isZoomed = () => chart.view.x > 1.001 || chart.view.y > 1.001
    const grow = (x, y, by) => { const { view } = chart, value = plot.value(x, y), isX = can('scaleXEnabled') && can('scaleEnabled'), isY = can('scaleYEnabled') && can('scaleEnabled'); if (isX) view.x *= by; if (isY) view.y *= by; limit(); chart.draw(); hold(value, x, y); tell('chartScaled') }
    const hold = (value, x, y) => { const now = plot.value(x, y), tall = plot.whole.left[1] - plot.whole.left[0]; chart.view.left += value[0] - now[0]; chart.view.bottom += (value[1] - now[1]) / tall; limit(); chart.changed() }
    const down = event => { if (event.button) return; if (!fingers.size) isFar = false; fingers.set(event.pointerId, at(event)); again() }
    const move = event => {
      if (!fingers.has(event.pointerId)) return
      fingers.set(event.pointerId, at(event))
      const now = grip()
      if (!isFar && Math.hypot(now.x - start.x, now.y - start.y) < 6 && Math.abs(now.far - start.far) < 6) return
      isFar = true
      if (isRound || !plot) return
      if (fingers.size > 1 && start.far) { const by = now.far / start.far; Object.assign(chart.view, { x: can('scaleXEnabled') && can('scaleEnabled') ? start.view.x * by : start.view.x, y: can('scaleYEnabled') && can('scaleEnabled') ? start.view.y * by : start.view.y }); limit(); chart.draw(); hold(start.value, now.x, now.y); tell('chartScaled') }
      else if (isZoomed() && can('dragEnabled')) { hold(start.value, now.x, now.y); tell('chartTranslated') }
      else if (can('highlightPerDragEnabled')) { const one = near(now.x, now.y), next = one && [sets.indexOf(one.set), one.one.at, one.stack]; if (next && String(next) !== String(chart.picked)) { chart.picked = next; props.onSelect?.({ nativeEvent: told(kind, one.set, one.one) }); chart.changed() } }
    }
    const up = event => { if (!fingers.delete(event.pointerId)) return; if (fingers.size) again(); else if (isFar && !isRound) tell('chartPanEnd') }
    const click = event => { if (isFar) return; const [x, y] = at(event), now = performance.now(); if (now - tapped < 300 && !isRound && can('doubleTapToZoomEnabled') && plot) { tapped = 0; grow(x, y, 1.4); return } tapped = now; chart.tap(x, y) }
    const wheel = event => { if (isRound || !plot || !event.ctrlKey && !isZoomed()) return; event.preventDefault(); if (event.ctrlKey) grow(...at(event), Math.exp(-event.deltaY * 0.01)); else if (can('dragEnabled')) { const [x, y] = at(event), value = plot.value(x, y); hold(value, x - event.deltaX, y - event.deltaY) } }
    const all = [[element, 'pointerdown', down], [window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', up], [element, 'click', click], [element, 'wheel', wheel]]
    for (const [target, name, run] of all) target.addEventListener(name, run, { passive: false })
    return () => { for (const [target, name, run] of all) target.removeEventListener(name, run); cancelAnimationFrame(frame); cancelAnimationFrame(moving); frame = undefined }
  }
  return chart
}

/** Charts of a group move together. */
const groups = new Map()
const view = kind => forwardRef(function Chart({ style, testID, ...props }, ref) {
  const box = useRef(), canvas = useRef(), kept = useRef(), chart = kept.current ??= makeChart(kind), { group, identifier, syncX = true, syncY = true } = props, latest = useRef(props)
  latest.current = props
  useCommands(ref, box, {
    setNativeProps(next) { chart.take({ ...latest.current, ...next }) },
    moveViewTo: (x, y) => chart.move(x, y), moveViewToX: x => chart.move(x), moveViewToAnimated: (x, y, _, time) => chart.move(x, y, time), centerViewTo: (x, y) => chart.move(x, y, 0, true), centerViewToAnimated: (x, y, _, time) => chart.move(x, y, time, true),
    fitScreen: () => chart.zoom({ scaleX: 1, scaleY: 1 }), highlights: list => chart.mark(list), setDataAndLockIndex: data => chart.take({ ...latest.current, data }),
  })
  const change = event => { props.onChange?.(event); const { scaleX, scaleY, centerX, centerY } = event.nativeEvent; if (group) for (const other of groups.get(group) ?? []) if (other.chart !== chart) other.chart.zoom({ scaleX: other.syncX ? scaleX : other.chart.view.x, scaleY: other.syncY ? scaleY : other.chart.view.y, xValue: other.syncX ? centerX : undefined, yValue: other.syncY ? centerY : undefined }) }
  useLayoutEffect(() => { chart.take({ ...props, onChange: change }) })
  useLayoutEffect(() => {
    chart.canvas = canvas.current
    const fit = () => { const { offsetWidth, offsetHeight } = canvas.current; if (chart.size[0] === offsetWidth && chart.size[1] === offsetHeight) return; chart.size = [offsetWidth, offsetHeight]; chart.draw() }
    fit()
    const observer = new ResizeObserver(fit), stop = chart.listen(canvas.current)
    observer.observe(canvas.current)
    return () => { observer.disconnect(); stop() }
  }, [])
  const { zoom, visibleRange, highlights } = props
  useEffect(() => { if (visibleRange) chart.show(visibleRange) }, [JSON.stringify(visibleRange ?? null)])
  useEffect(() => { if (zoom) chart.zoom(zoom) }, [JSON.stringify(zoom ?? null)])
  useEffect(() => { if (highlights) chart.mark(highlights) }, [JSON.stringify(highlights ?? null)])
  useEffect(() => { if (!group) return undefined; const one = { chart, identifier, syncX, syncY }, all = groups.get(group) ?? new Set(); groups.set(group, all); all.add(one); return () => all.delete(one) }, [group, identifier, syncX, syncY])
  return <View ref={box} testID={testID} style={[{ overflow: 'hidden' }, style, props.chartBackgroundColor !== undefined && { backgroundColor: cssColor(props.chartBackgroundColor) }]}><canvas ref={canvas} role="img" aria-label="Chart" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'pan-y' }} /></View>
})
provideViews({ RNLineChart: view('line'), RNBarChart: view('bar'), RNHorizontalBarChart: view('horizontal'), RNScatterChart: view('scatter'), RNBubbleChart: view('bubble'), RNCandleStickChart: view('candle'), RNCombinedChart: view('combined'), RNPieChart: view('pie'), RNRadarChart: view('radar') })
