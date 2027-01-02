// The mesh of a gradient: a smooth surface through its points, as triangles.

/** The value between the middle two of four, on a curve that goes through them. */
const curve = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
const mix = (a, b, t) => a + (b - a) * t
const smooth = t => t * t * (3 - 2 * t)

/** `points` and `colors` are rows from top to bottom. Gives x, y (0 to 1), red, green, blue and alpha (0 to 1) for each corner. */
export function meshOf({ columns, rows, points, colors, smoothsColors = true, steps = 12 }) {
  // Past an edge it goes on as it did before it.
  const at = (x, y, axis) => {
    const inX = Math.min(Math.max(x, 0), columns - 1), inY = Math.min(Math.max(y, 0), rows - 1), value = (x, y) => points[y * columns + x][axis], here = value(inX, inY)
    return here + (x === inX ? 0 : here - value(x < 0 ? 1 : columns - 2, inY)) + (y === inY ? 0 : here - value(inX, y < 0 ? 1 : rows - 2))
  }
  const surface = (x, y, tx, ty, axis) => { const [a, b, c, d] = [-1, 0, 1, 2].map(row => curve(at(x - 1, y + row, axis), at(x, y + row, axis), at(x + 1, y + row, axis), at(x + 2, y + row, axis), tx)); return curve(a, b, c, d, ty) }
  const all = []
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
    const corner = (column, row) => {
      const tx = column / steps, ty = row / steps, sx = smoothsColors ? smooth(tx) : tx, sy = smoothsColors ? smooth(ty) : ty, color = (x, y) => colors[y * columns + x] ?? [0, 0, 0, 0]
      const four = [color(x, y), color(x + 1, y), color(x, y + 1), color(x + 1, y + 1)]
      return [surface(x, y, tx, ty, 0), surface(x, y, tx, ty, 1), ...[0, 1, 2, 3].map(part => mix(mix(four[0][part], four[1][part], sx), mix(four[2][part], four[3][part], sx), sy))]
    }
    for (let row = 0; row < steps; row++) for (let column = 0; column < steps; column++) {
      const a = corner(column, row), b = corner(column + 1, row), c = corner(column, row + 1), d = corner(column + 1, row + 1)
      all.push(...a, ...b, ...c, ...b, ...d, ...c)
    }
  }
  return all
}
