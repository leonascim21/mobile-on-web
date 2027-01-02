import { forwardRef, useContext, useEffect, useRef, useState } from 'react'
import { Spinner } from './ActivityIndicator'
import { Pull } from './inside/pull'
import { css, font } from './system'

css(`
.ios-refresh { position: absolute; top: 0; left: 0; right: 0; height: 60px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; pointer-events: none; color: #8e8e93; font: 12px/15px ${font} }
.ios-refresh i { width: 28px; height: 28px }
.ios-refresh.busy i { animation: ios-refresh .3s }
.ios-refresh.done { opacity: 0; transition: opacity .2s .1s }
.ios-refresh.done i { transform: scale(.01); transition: transform .3s }
@keyframes ios-refresh { 40% { transform: scale(1.25) } }
`)

const height = 60, far = 90
// An iPhone has no use for `enabled`, which is Android's.
const RefreshControl = forwardRef(({ refreshing = false, onRefresh, tintColor, title, titleColor, progressViewOffset = 0, children = null }, ref) => {
  const pull = useContext(Pull), host = useRef(null), { current: state } = useRef({}), [lit, setLit] = useState(0), [busy, setBusy] = useState(refreshing)
  Object.assign(state, { refreshing, onRefresh })

  // Not before the list is there: what is inside of something comes first.
  useEffect(() => {
    if (!pull) return
    const list = host.current.parentElement
    list.dataset.refreshes = 'true'
    const stop = pull.watch(({ pulled, isHeld }) => {
      if (!pulled) state.isOver = false
      if (state.busy) return
      // After it is done, it only starts again with the next pull.
      if (!state.isOver) setLit(Math.min(8, Math.max(0, Math.ceil((pulled - 18) / (far - 18) * 8))))
      if (!isHeld || pulled < far || state.isOver) return
      state.isOver = state.busy = true
      setBusy(true)
      pull.hold(height + progressViewOffset)
      state.onRefresh?.()
      // It stays only if the app says so.
      setTimeout(() => { if (!state.refreshing) end() }, 50)
    })
    return () => { stop(); pull.hold(0); delete list.dataset.refreshes }
  }, [pull, progressViewOffset])
  const end = () => {
    state.busy = false
    setBusy(false)
    setLit(0)
    pull.hold(0)
  }
  useEffect(() => {
    if (!pull) return
    if (!refreshing) { if (state.busy) end(); return }
    setBusy(true)
    if (state.busy) return
    state.busy = true
    pull.hold(height + progressViewOffset)
    const list = host.current.parentElement
    if (list.scrollTop <= 0) list.scrollTo({ y: -1000, animated: !!state.isSeen })
  }, [refreshing])
  useEffect(() => { state.isSeen = true }, [])

  // Around the list, where something else than our ScrollView draws it.
  if (!pull) return children
  return <div ref={node => { host.current = node; if (typeof ref === 'function') ref(node); else if (ref) ref.current = node }} className={`ios-refresh ${busy ? 'busy' : lit ? '' : 'done'}`} style={{ top: progressViewOffset, color: typeof tintColor === 'string' ? tintColor : undefined }} role={busy ? 'progressbar' : undefined}>
    <i><Spinner isSpinning={busy} lit={lit} /></i>
    {title ? <span style={{ color: typeof titleColor === 'string' ? titleColor : undefined, opacity: busy ? 1 : lit / 8 }}>{title}</span> : null}
  </div>
})
RefreshControl.displayName = 'RefreshControl'
RefreshControl.SIZE = { LARGE: 0, DEFAULT: 1 }
export default RefreshControl
