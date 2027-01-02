// Mails and messages that an app begins. They only look as if they were sent.
import { disk, isFile, pathOf } from '../native/system/disk'
import mails from '../native/ExpoMailComposer'
import { writeMessage } from '../native/system/write'
import { provide, silent } from '../react-native/NativeModules'

provide({
  RNMail: silent({
    async mail({ subject, body, isHTML, recipients, ccRecipients, bccRecipients, attachments = [] }, tell) {
      const missing = attachments.find(one => isFile(one.path ?? one.uri ?? '') && !disk.get(pathOf(one.path ?? one.uri)))
      if (missing) return tell(`attachment file with ${missing.path ? 'path' : 'uri'} '${missing.path ?? missing.uri}' does not exist`)
      const { status } = await mails.composeAsync({ recipients, ccRecipients, bccRecipients, subject, body, isHtml: isHTML, attachments: attachments.map(one => one.name ?? one.path ?? one.uri) })
      tell(null, status)
    },
  }),
  SendSMS: silent({
    async send({ body, recipients = [], attachment }, tell) {
      const files = attachment ? [attachment].flat().map(one => one.iosFilename ?? one.url?.uri ?? one.url).filter(one => typeof one === 'string') : []
      const isSent = await writeMessage({ to: recipients, body, files }) === 'sent'
      tell(isSent, !isSent, false)
    },
  }),
})
