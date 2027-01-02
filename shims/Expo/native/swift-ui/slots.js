// Parts that a view gets by name, such as a label. They can come from anywhere in it, and it says where they go.
import { createContext, useContext, useLayoutEffect, useReducer, useState } from 'react'
import { Env, useEnv } from './modifiers'

const Slots = createContext()
class Store {
  parts = new Map()
  views = new Set()
  set(id, part) {
    const isNew = this.parts.get(id)?.name !== part.name
    this.parts.set(id, part)
    this.tell(isNew)
  }
  remove(id) { this.parts.delete(id); this.tell(true) }
  tell(isNew) {
    if (isNew) this.owner?.()
    for (const view of [...this.views]) view()
  }
  has(name) { return this.all(name).length > 0 }
  all(name) { return [...this.parts].filter(([, one]) => one.name === name && one.children != null && one.children !== false).map(([id, one]) => ({ ...one, id })) }
}

/** The parts of a view: `slots.has` is whether there is one, and everything in the view has to be in `SlotScope`. */
export function useSlots() {
  const [store] = useState(() => new Store()), [, again] = useReducer(one => one + 1, 0)
  // What is in it has come before this.
  useLayoutEffect(() => { store.owner = again; if (store.parts.size) again(); return () => { store.owner = undefined } }, [])
  return store
}
export const SlotScope = ({ slots, children }) => <Slots.Provider value={slots}>{children}</Slots.Provider>

export function SlotView({ name, extraProps, children }) {
  const store = useContext(Slots), [id] = useState(() => ({}))
  useLayoutEffect(() => { store?.set(id, { name, extraProps, children }) })
  useLayoutEffect(() => () => store?.remove(id), [store])
  return null
}

/** Only the named parts of something, and nothing of the rest. */
export const Parts = ({ children }) => <Env.Provider value={{ isOff: true }}>{children}</Env.Provider>

let keys = 0
const keyOf = new WeakMap()
/** What came for a name, in its place. `with` changes what it has from around it, and `each` draws one of several. */
export function Place({ slots, name, with: change, each }) {
  const [, again] = useReducer(one => one + 1, 0), env = useEnv()
  useLayoutEffect(() => { slots.views.add(again); again(); return () => slots.views.delete(again) }, [slots])
  const parts = slots.all(name)
  if (!parts.length) return null
  return (
    <Env.Provider value={change ? { ...env, ...change } : env}>
      {parts.map(part => {
        if (!keyOf.has(part.id)) keyOf.set(part.id, ++keys)
        return <Slots.Provider key={keyOf.get(part.id)} value={undefined}>{each ? each(part) : part.children}</Slots.Provider>
      })}
    </Env.Provider>
  )
}
