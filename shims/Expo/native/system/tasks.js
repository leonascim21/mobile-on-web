// Work that an app lets iOS call later. It only runs while the demo is open.
import { native } from '../base'

const tasks = new Map()
let last = 0
const describe = (taskName, { type, options }) => ({ taskName, taskType: type, options })
/** `end` stops what has iOS call it. */
export const register = (name, type, options = {}, end) => { tasks.set(name, { type, options, end }) }
export const unregister = name => { tasks.get(name)?.end?.(); tasks.delete(name) }
export const isRegistered = name => tasks.has(name)
/** Has the app do one of them. */
export const run = (taskName, data) => manager.emit('TaskManager.executeTask', { data, error: null, executionInfo: { eventId: `${++last}`, taskName, appState: 'active' } })
export const runAll = type => { for (const [name, task] of tasks) if (task.type === type) run(name, {}) }

const manager = native('ExpoTaskManager', {
  EVENT_NAME: 'TaskManager.executeTask',
  isAvailableAsync: async () => true,
  isTaskRegisteredAsync: async name => tasks.has(name),
  getTaskOptionsAsync: async name => tasks.get(name)?.options ?? null,
  getRegisteredTasksAsync: async () => [...tasks].map(([name, task]) => describe(name, task)),
  unregisterTaskAsync: async name => { unregister(name) },
  unregisterAllTasksAsync: async () => [...tasks.keys()].forEach(unregister),
  notifyTaskFinishedAsync: async () => {},
})
export default manager
