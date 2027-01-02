import { native } from './base'
import { writeMail } from './system/write'

const list = one => (one === undefined || one === null ? [] : [one].flat())
/** The text of a page, where paragraphs, titles and lists each have lines of their own. */
const plain = html => new DOMParser().parseFromString(html.replace(/\s+/g, ' ').replace(/<br\b[^>]*>/gi, '\n').replace(/<\/?(?:p|div|h[1-6]|[uo]l|li|table|tr|blockquote)\b/gi, '\v$&'), 'text/html').body.textContent.replace(/\s*\v\s*/g, '\n').trim()
export default native('ExpoMailComposer', {
  isAvailableAsync: async () => true, getClients: () => [{ label: 'Mail', url: 'message://' }],
  composeAsync: async ({ recipients, ccRecipients, bccRecipients, subject, body, isHtml, attachments }) => ({ status: await writeMail({ to: list(recipients), copies: list(ccRecipients), hidden: list(bccRecipients), subject, body: isHtml && body ? plain(body) : body, files: list(attachments) }) }),
})
