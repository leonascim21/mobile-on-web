/** UIKit's spring with a damping and a duration, as CSS takes a curve. It settles to a thousandth at its end. */
export function springCurve(damping, velocity = 0, steps = 40) {
  const fade = Math.log(1000), ratio = Math.min(0.999, Math.max(0.05, damping)), speed = fade / ratio, swing = speed * Math.sqrt(1 - ratio * ratio)
  const at = time => 1 - Math.exp(-fade * time) * (Math.cos(swing * time) + (fade - velocity) / swing * Math.sin(swing * time))
  return `linear(${Array.from({ length: steps + 1 }, (_, index) => (index === steps ? 1 : Math.round(at(index / steps) * 1e4) / 1e4)).join(', ')})`
}
