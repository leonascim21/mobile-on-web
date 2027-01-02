import { CodedError, native } from './base'
import { disk, pathOf } from './system/disk'
import { shareFile } from './system/share'

export default native('ExpoSharing', {
  isAvailableAsync: async () => true,
  async shareAsync(uri) {
    if (/^file:/.test(uri) && !disk.isFile(pathOf(uri))) throw new CodedError('ERR_SHARING_FILE_PERMISSION', 'You don’t have access to the provided file.')
    await shareFile(uri)
  },
  // What other apps hand to this one: nothing ever does.
  getSharedPayloads: () => [], getResolvedSharedPayloadsAsync: async () => [], clearSharedPayloads() {},
})
