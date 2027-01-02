import { native, Shared } from './base'

class State extends Shared {
  get() { return this.value ?? null }
  set(value) { this.value = value; this.emit('change', { value }) }
}
const states = new Map()
export default native('ExpoBrownfieldStateModule', { getSharedState(key) { if (!states.has(key)) states.set(key, new State()); return states.get(key) }, deleteSharedState(key) { states.delete(key) } })
