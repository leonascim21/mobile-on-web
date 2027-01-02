import { native } from './base'
import { writeMessage } from './system/write'

export default native('ExpoSMS', { isAvailableAsync: async () => true, sendSMSAsync: async (to, body, { attachments = [] } = {}) => ({ result: await writeMessage({ to, body, files: attachments.map(one => one.filename ?? one.uri) }) }) })
