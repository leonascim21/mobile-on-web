// The native module of @expo/ui: values that views follow, and what runs when they change.
import { useEffect, useReducer } from 'react'

const all = new Map()
let count = 0
class Shared {
  constructor() {
    this.__expo_shared_object_id__ = ++count
    this.__expo_ui_shared_object__ = true
    all.set(count, this)
  }
  release() { all.delete(this.__expo_shared_object_id__) }
}
/** What an id in a view's props stands for. Older versions pass the object itself. */
export const shared = id => (typeof id === 'number' ? all.get(id) : id ?? undefined)

class ObservableState extends Shared {
  constructor({ value } = {}) { super(); this.now = value; this.views = new Set() }
  getValue() { return this.now }
  setValue({ value }) {
    if (Object.is(this.now, value)) return
    this.now = value
    this.callback?.run(value)
    for (const view of [...this.views]) view()
  }
  setOnChange(callback) { this.callback = callback }
}
class WorkletCallback extends Shared {
  constructor(run) { super(); this.setWorklet(run) }
  setWorklet(run) { this.run = run }
}

/** The value of a state by its id, and a view is drawn again when that changes. */
export function useShared(id) {
  const state = shared(id), [, again] = useReducer(one => one + 1, 0)
  useEffect(() => {
    if (!state?.views) return
    state.views.add(again)
    return () => state.views.delete(again)
  }, [state])
  return state?.now
}

const curves = { easeIn: 'cubic-bezier(.42,0,1,1)', easeOut: 'cubic-bezier(0,0,.58,1)', easeInOut: 'cubic-bezier(.42,0,.58,1)', linear: 'linear' }
/** An animation of SwiftUI as the time and curve of a CSS one. */
export function timing({ type, duration, response, bounce, extraBounce, dampingFraction, delay } = {}) {
  const loose = bounce ?? extraBounce ?? (dampingFraction === undefined ? { bouncy: 0.3, snappy: 0.15 }[type] : 1 - dampingFraction) ?? 0
  return { time: duration ?? response ?? (curves[type] ? 0.35 : 0.5), curve: curves[type] ?? `cubic-bezier(.3,${1 + Math.max(loose, 0) * 2},.5,1)`, delay: delay ?? 0 }
}

const waiting = new Map()
export default {
  ObservableState, WorkletCallback,
  withAnimation(animation, body, completion) {
    const page = document.documentElement, { time, curve, delay } = animation ? timing(animation) : { time: 0, delay: 0 }
    if (animation) { page.style.setProperty('--ui-time', `${time}s ${curve} ${delay}s`); page.classList.add('ui-moving') }
    body.run()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => page.classList.remove('ui-moving'), (time + delay) * 1000 + 80)
    if (completion) setTimeout(() => completion.run(), (time + delay) * 1000)
  },
  async completeRefresh(id) { waiting.get(id)?.(); waiting.delete(id) },
}
/** Asks for new content, and waits for it. */
export const refreshed = ask => new Promise(resolve => { const id = String(++count); waiting.set(id, resolve); ask({ id }) })
