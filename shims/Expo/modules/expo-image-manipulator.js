import * as real from 'real:expo-image-manipulator'
import { addBlob, caches, endingOf, newName } from '../native/system/disk'

export * from 'real:expo-image-manipulator'

/** Puts a picture where a phone does: in a file, which is still there after a restart. */
async function inFile({ uri, ...rest }) {
  const blob = await (await window.fetch(uri)).blob()
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri)
  return { ...rest, uri: await addBlob(`${caches}ImageManipulator/`, blob, newName(endingOf(blob.type))) }
}
const Picture = real.ImageManipulator?.Image?.prototype
if (Picture) {
  const { saveAsync } = Picture
  Picture.saveAsync = async function (options) { return inFile(await saveAsync.call(this, options)) }
}
export const manipulateAsync = Picture ? real.manipulateAsync : async (uri, actions, options) => {
  const { base64, ...file } = await inFile(await real.manipulateAsync(uri, actions, options))
  return options?.base64 ? { ...file, base64 } : file
}
