import { native } from './base'
import { writeMail } from './system/write'

const list = one => (one === undefined || one === null ? [] : [one].flat())
const plain = html => new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/p>/gi, '\n'), 'text/html').body.textContent
export default native('ExpoMailComposer', {
  isAvailableAsync: async () => true, getClients: () => [{ label: 'Mail', url: 'message://' }],
  composeAsync: async ({ recipients, ccRecipients, bccRecipients, subject, body, isHtml, attachments }) => ({ status: await writeMail({ to: list(recipients), copies: list(ccRecipients), hidden: list(bccRecipients), subject, body: isHtml && body ? plain(body) : body, files: list(attachments) }) }),
})
