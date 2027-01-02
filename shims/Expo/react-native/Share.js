import { showShareSheet } from './shareSheet'

const need = (condition, text) => { if (!condition) throw new Error(text) }
export default class Share {
  static sharedAction = 'sharedAction'
  static dismissedAction = 'dismissedAction'

  static async share(content, options = {}) {
    need(typeof content === 'object' && content !== null, 'Content to share must be a valid object')
    need(typeof content.url === 'string' || typeof content.message === 'string', 'At least one of URL or message is required')
    need(typeof options === 'object' && options !== null, 'Options must be a valid object')
    const text = value => typeof value === 'string' ? value : undefined
    const activityType = await showShareSheet({ message: text(content.message), url: text(content.url), subject: options.subject, excludedActivityTypes: options.excludedActivityTypes })
    return { action: activityType === null ? Share.dismissedAction : Share.sharedAction, activityType }
  }
}
