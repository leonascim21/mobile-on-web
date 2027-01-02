import { expect, it } from 'vitest'
// @ts-expect-error It is plain JavaScript, for a demo.
import { bend, chance, district, isLand, pieces, project, seaNear, unproject } from '../shims/Expo/kit/map/world.js'

it('goes to the square of a web map and back', () => {
  expect(project({ latitude: 0, longitude: 0 })).toEqual([0.5, 0.5])
  const [x, y] = project({ latitude: 37.7858, longitude: -122.4064 })
  // The tile of San Francisco at zoom 10.
  expect([Math.floor(x! * 1024), Math.floor(y! * 1024)]).toEqual([163, 395])
  const back = unproject(x!, y!)
  expect(back.latitude).toBeCloseTo(37.7858, 9)
  expect(back.longitude).toBeCloseTo(-122.4064, 9)
})
it('makes the same of the same place, and its numbers are even', () => {
  expect(district(2620, 6332)).toEqual(district(2620, 6332))
  const all = Array.from({ length: 4000 }, (_, index) => chance(index % 63 - 31, Math.floor(index / 63) + 9000, 5))
  expect(all.reduce((sum, one) => sum + one, 0) / all.length).toBeCloseTo(0.5, 1)
  expect(new Set(all).size).toBeGreaterThan(3990)
})
it('never folds a road over the next one', () => {
  for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) {
    const [x, y] = bend(2600 + i / 4, 6300 + j / 4), [right] = bend(2600 + i / 4 + 0.05, 6300 + j / 4), [, down] = bend(2600 + i / 4, 6300 + j / 4 + 0.05)
    expect(right!).toBeGreaterThan(x!)
    expect(down!).toBeGreaterThan(y!)
  }
})
it('knows land and sea', () => {
  expect([isLand(2.35, 48.86), isLand(-100, 40), isLand(134, -24), isLand(-30, 30), isLand(-140, 0)]).toEqual([true, true, true, false, false])
  const box = { left: -123.2, right: -122, low: 37.4, high: 38.2 }, sea = seaNear(box)!
  expect(sea(-122.41, 37.77)).toBeLessThan(0)
  expect(sea(-123.1, 37.6)).toBeGreaterThan(0)
  expect(seaNear({ left: -100.1, right: -100, low: 40, high: 40.1 })).toBeUndefined()
  // Where an app opens its map, there is an island.
  expect(seaNear({ left: -30.1, right: -30, low: 30, high: 30.1 }, [{ latitude: 30, longitude: -30 }])!(-30, 30)).toBeLessThan(0)
})
it('cuts what is in a field out of it', () => {
  const all: number[][][] = []
  pieces([1, 1, 1, -1, -1, -1, -1, -1, -1], 2, (one: number[][]) => all.push(one))
  expect(all).toEqual([[[0, 0], [1, 0], [1, 0.5], [0, 0.5]], [[1, 0], [2, 0], [2, 0.5], [1, 0.5]]])
})
