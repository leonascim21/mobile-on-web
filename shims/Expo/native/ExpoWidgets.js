// Widgets and Live Activities are outside of the app, so a demo never shows them. They only remember what they were given.
import { kept, native, Shared } from './base'

class Widget extends Shared {
  constructor(name, layout, props) { super(); this.name = `widget ${name}`; if (props && !kept.get(this.name)) this.updateTimeline([{ timestamp: Date.now(), props }]) }
  reload() {}
  updateSnapshot(props) { this.updateTimeline([{ timestamp: Date.now(), props }]) }
  updateTimeline(entries) { kept.set(this.name, entries) }
  async getTimeline() { return kept.get(this.name, []) }
  setConfigurationParameterEnum() {}
}
class LiveActivity extends Shared {
  id = crypto.randomUUID?.().toUpperCase() ?? String(Math.random())
  constructor(all) { super(); this.all = all }
  getId() { return this.id }
  async update() {}
  async end() { this.all.delete(this) }
  async getPushToken() { return null }
}
class LiveActivityFactory extends Shared {
  all = new Set()
  start() { const one = new LiveActivity(this.all); this.all.add(one); return one }
  getInstances() { return [...this.all] }
}
export default native('ExpoWidgets', { widgetsDirectory: '', reloadAllWidgets() {}, Widget, LiveActivity, LiveActivityFactory })
