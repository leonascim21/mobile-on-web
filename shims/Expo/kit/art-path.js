// What React Native's old drawing package says a shape is, as browsers want to hear it.
export const part = (value, many = 1000) => Math.round(value * many) / many
/** A path as the package hands it over: a number for what is drawn, and then where. */
export function pathOf(list = []) {
  let text = '', at = 0
  const take = count => { const all = list.slice(at, at + count); at += count; return all }
  while (at < list.length) {
    const [kind] = take(1)
    if (kind === 0) text += `M${take(2).join(' ')}`
    else if (kind === 1) text += 'Z'
    else if (kind === 2) text += `L${take(2).join(' ')}`
    else if (kind === 3) text += `C${take(6).join(' ')}`
    else if (kind === 4) {
      const [x, y, radius, start, end, turn] = take(6), isRight = turn === 1, spot = angle => `${part(x + radius * Math.cos(angle), 1e6)} ${part(y + radius * Math.sin(angle), 1e6)}`
      let far = isRight ? end - start : start - end
      if (far < 0 || Math.abs(far) > 2 * Math.PI) far = ((far % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      // All the way round is two halves, as one that ends where it starts is none.
      const ends = far > 2 * Math.PI - 1e-6 || far === 0 && start !== end ? [start + (isRight ? Math.PI : -Math.PI), end] : [end], isLong = ends.length === 1 && far > Math.PI
      text += `${text ? 'L' : 'M'}${spot(start)}${ends.map(one => `A${radius} ${radius} 0 ${isLong ? 1 : 0} ${isRight ? 1 : 0} ${spot(one)}`).join('')}`
    } else break
  }
  return text
}
