/** Round numbers from below the lowest to above the highest of some, about five of them. */
export function ticks(low, high) {
  if (!Number.isFinite(low) || !Number.isFinite(high) || low === high) return low === high && Number.isFinite(low) ? [Math.min(low, 0), low === 0 ? 1 : Math.max(low, 0)] : [0, 1]
  const rough = (high - low) / 4, size = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].find(one => one * size >= rough * 0.999) * size, all = []
  for (let at = Math.floor(low / step + 1e-9); all.length < 12; at++) {
    all.push(Number((at * step).toPrecision(12)))
    if (at * step >= high - step * 1e-9) break
  }
  return all
}
