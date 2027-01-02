/** Where a gradient at an angle starts from the middle of the box: as far as the corner that it comes from. 0 degrees go up, 90 go right. */
function reach(angle, width, height) {
  const turn = (angle * Math.PI) / 180, x = Math.sin(turn), y = -Math.cos(turn), half = (Math.abs(x) * width + Math.abs(y) * height) / 2
  return [x * half, y * half]
}

/** The CSS of what Core Graphics draws from one point of a box to another. Points are parts of its size. */
export function gradient({ colors, locations, start = { x: 0.5, y: 0 }, end = { x: 0.5, y: 1 }, useAngle, angle = 45, angleCenter = { x: 0.5, y: 0.5 } }, width, height) {
  let from = { x: start.x * width, y: start.y * height }, to = { x: end.x * width, y: end.y * height }
  if (useAngle) {
    const [x, y] = reach(angle, width, height), middle = { x: angleCenter.x * width, y: angleCenter.y * height }
    from = { x: middle.x - x, y: middle.y - y }
    to = { x: middle.x + x, y: middle.y + y }
  }
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy)
  const last = colors[colors.length - 1]
  if (!length || colors.length < 2) return `linear-gradient(${last}, ${last})`
  const x = dx / length, y = dy / length, full = Math.abs(x) * width + Math.abs(y) * height
  // A browser's gradient goes through the middle of the box, from corner to corner.
  const first = (from.x - width / 2) * x + (from.y - height / 2) * y + full / 2, round = number => +number.toFixed(2)
  const stops = colors.map((color, index) => `${color} ${round(first + length * (locations?.[index] ?? index / (colors.length - 1)))}px`)
  return `linear-gradient(${round((Math.atan2(dx, -dy) * 180) / Math.PI)}deg, ${stops.join(', ')})`
}
