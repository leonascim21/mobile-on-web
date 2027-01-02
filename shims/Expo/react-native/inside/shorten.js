/** The longest text that `fits` with its start or its middle left out. */
export function shorten(text, mode, fits) {
  if (fits(text)) return text
  const letters = [...text]
  const without = count => (mode === 'head' ? `…${letters.slice(count).join('').trimStart()}`
    : `${letters.slice(0, Math.ceil((letters.length - count) / 2)).join('').trimEnd()}…${letters.slice(letters.length - Math.floor((letters.length - count) / 2)).join('').trimStart()}`)
  let low = 1, high = letters.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (fits(without(middle))) high = middle
    else low = middle + 1
  }
  return without(low)
}
