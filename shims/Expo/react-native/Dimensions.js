// The sizes of an iPhone's screen, which has three pixels for each point whatever the demo is shown on.
const listeners = new Set()
const measure = () => ({ width: document.documentElement.clientWidth, height: document.documentElement.clientHeight, scale: 3, fontScale: 1 })
let size = measure()
const look = () => {
  const now = measure()
  if (now.width === size.width && now.height === size.height) return
  size = now
  for (const listener of [...listeners]) listener({ window: size, screen: size })
}
window.addEventListener('resize', look)

export default {
  get(name) {
    if (name !== 'window' && name !== 'screen') throw new Error(`No dimension set for key ${name}`)
    look()
    return size
  },
  set() {},
  addEventListener(type, listener) {
    const call = sizes => listener(sizes)
    listeners.add(call)
    return { remove: () => { listeners.delete(call) } }
  },
  removeEventListener() {},
}
