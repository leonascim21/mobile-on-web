// What changes its place or its size at the next render moves there, what is new fades in, and what is gone fades out.
import { springCurve } from './inside/spring'

const Types = Object.freeze({ spring: 'spring', linear: 'linear', easeInEaseOut: 'easeInEaseOut', easeIn: 'easeIn', easeOut: 'easeOut', keyboard: 'keyboard' })
const Properties = Object.freeze({ opacity: 'opacity', scaleX: 'scaleX', scaleY: 'scaleY', scaleXY: 'scaleXY' })
const curves = { linear: 'linear', easeInEaseOut: 'cubic-bezier(.42, 0, .58, 1)', easeIn: 'cubic-bezier(.42, 0, 1, 1)', easeOut: 'cubic-bezier(0, 0, .58, 1)', keyboard: 'cubic-bezier(.17, .59, .4, .77)' }
const small = { opacity: { opacity: 0 }, scaleX: { scale: '0.01 1' }, scaleY: { scale: '1 0.01' }, scaleXY: { scale: '0.01' } }

const create = (duration, type, property) => ({ duration, create: { type, property }, update: { type }, delete: { type, property } })
const Presets = {
  easeInEaseOut: create(300, 'easeInEaseOut', 'opacity'), linear: create(500, 'linear', 'opacity'),
  spring: { duration: 700, create: { type: 'linear', property: 'opacity' }, update: { type: 'spring', springDamping: 0.4 }, delete: { type: 'linear', property: 'opacity' } },
}

function timing(config, one) {
  const easing = one.type === 'spring' ? springCurve(one.springDamping ?? 0.5, one.initialVelocity) : curves[one.type] ?? curves.easeInEaseOut
  return { duration: one.duration ?? config.duration ?? 300, delay: one.delay ?? 0, fill: 'backwards', easing: CSS.supports('transition-timing-function', easing) ? easing : curves.easeOut }
}

const selector = '.rn-view, .rn-text', isNear = ({ top, bottom, left, right, width, height }) => (width || height) && bottom > -200 && right > -200 && top < innerHeight + 200 && left < innerWidth + 200
const look = root => new Map([...root.querySelectorAll(selector)].map(node => [node, { at: node.getBoundingClientRect(), parent: node.parentElement, left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight }]))
const number = text => parseFloat(text) || 0
const running = new WeakMap()
const animate = (node, frames, options) => {
  running.get(node)?.cancel()
  const animation = node.animate(frames, options)
  running.set(node, animation)
  return animation.finished.catch(() => {})
}

/** Moves everything from where it was to where it is now, and tells when all of it is there. */
function play(before, config) {
  const root = document.querySelector('#root'), after = look(root), all = []
  for (const [node, now] of after) {
    const was = before.get(node)
    if (!was) {
      // Only the outermost of what is new.
      if (config.create && (before.has(now.parent) || !after.has(now.parent)) && isNear(now.at)) all.push(animate(node, [small[config.create.property] ?? small.opacity, {}], timing(config, config.create)))
      continue
    }
    if (!config.update || was.parent !== now.parent || (!isNear(was.at) && !isNear(now.at))) continue
    // By what it moved in what it is in, because that moves by itself.
    const outerWas = before.get(now.parent)?.at ?? { left: 0, top: 0 }, outerNow = after.get(now.parent)?.at ?? { left: 0, top: 0 }
    const x = was.at.left - outerWas.left - now.at.left + outerNow.left, y = was.at.top - outerWas.top - now.at.top + outerNow.top, wider = now.width - was.width, higher = now.height - was.height
    const isMoved = Math.abs(x) > 0.5 || Math.abs(y) > 0.5, isResized = (Math.abs(wider) > 0.5 || Math.abs(higher) > 0.5) && node.classList.contains('rn-view')
    if (!isMoved && !isResized) continue
    const from = { translate: `${x}px ${y}px` }, to = { translate: '0px 0px' }
    if (isResized) {
      // Its margin makes up for its size, so that nothing around it notices.
      const { marginRight, marginBottom } = getComputedStyle(node), still = { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', maxWidth: 'none', maxHeight: 'none', minWidth: 0, minHeight: 0 }
      Object.assign(from, still, { width: `${was.width}px`, height: `${was.height}px`, marginRight: `${number(marginRight) + wider}px`, marginBottom: `${number(marginBottom) + higher}px` })
      Object.assign(to, still, { width: `${now.width}px`, height: `${now.height}px`, marginRight, marginBottom })
    }
    all.push(animate(node, [from, to], timing(config, config.update)))
  }
  if (config.delete) for (const [node, was] of before) {
    if (node.isConnected || !was.parent?.isConnected || !isNear(was.at)) continue
    const ghost = node.cloneNode(true)
    Object.assign(ghost.style, { position: 'absolute', left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px`, margin: 0, maxWidth: 'none', maxHeight: 'none', pointerEvents: 'none' })
    ghost.inert = true
    was.parent.append(ghost)
    all.push(ghost.animate([{}, small[config.delete.property] ?? small.opacity], { ...timing(config, config.delete), fill: 'both' }).finished.catch(() => {}).then(() => ghost.remove()))
  }
  return Promise.all(all)
}

let stop
function configureNext(config, onEnd) {
  const root = document.querySelector('#root')
  if (!root || !config) return
  stop?.()
  const before = look(root), observer = new MutationObserver(() => {
    stop()
    play(before, config).then(() => onEnd?.())
  })
  // If nothing changes, then it ends like this.
  const timer = setTimeout(() => { stop(); onEnd?.() }, 1000)
  stop = () => { stop = undefined; clearTimeout(timer); observer.disconnect() }
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'], characterData: true })
}

export default {
  configureNext, create, Types, Properties, Presets, checkConfig() {}, setEnabled() {},
  easeInEaseOut: onEnd => configureNext(Presets.easeInEaseOut, onEnd), linear: onEnd => configureNext(Presets.linear, onEnd), spring: onEnd => configureNext(Presets.spring, onEnd),
}
