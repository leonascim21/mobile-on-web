import { expect, it } from 'vitest'
// @ts-expect-error It is plain JavaScript, for a demo.
import { meshOf } from '../shims/Expo/native/mesh.js'

const corners = (mesh: number[]) => Array.from({ length: mesh.length / 6 }, (_, index) => mesh.slice(index * 6, index * 6 + 6))
const points = [0, 1, 2].flatMap(y => [0, 1, 2].map(x => [x / 2, y / 2]))
const colors = points.map(([x, y]) => [x!, y!, 0, 1])

it('covers the whole box of an even mesh', () => {
  const all = corners(meshOf({ columns: 3, rows: 3, points, colors, steps: 4 }))
  expect(all).toHaveLength(4 * 4 * 4 * 6)
  for (const axis of [0, 1]) expect([Math.min(...all.map(one => one[axis]!)), Math.max(...all.map(one => one[axis]!))]).toEqual([0, 1])
})
it('goes through its points with their colours', () => {
  const moved = points.map((one, index) => (index === 4 ? [0.7, 0.3] : one)), all = corners(meshOf({ columns: 3, rows: 3, points: moved, colors, steps: 4 }))
  const middle = all.filter(([x, y]) => Math.abs(x! - 0.7) < 1e-9 && Math.abs(y! - 0.3) < 1e-9)
  expect(middle.length).toBeGreaterThan(0)
  for (const one of middle) expect(one.slice(2)).toEqual([0.5, 0.5, 0, 1])
})
