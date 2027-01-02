// Animations of Rive, played by its own player for browsers.
import * as rive from '@rive-app/canvas'
import wasm from '@rive-app/canvas/rive.wasm'
import { resolve } from '../react-native/inside/pictures'
import { bundle, disk, pathOf } from '../native/system/disk'
import { bytesOf } from './canvas'

rive.RuntimeLoader.setWasmUrl(new URL(resolve(wasm).uri, document.baseURI).href)
// It warns of what the packages still do on the phone.
rive.Rive.suppressDeprecationWarnings = Object.values(rive.DeprecationKeys)
export { rive }

/** A file by the name that Xcode knows it by. */
const inApp = name => [name, `${name}.riv`].map(one => `${pathOf(bundle)}/${one}`).find(one => disk.isFile(one)) ?? name
/** What an app gives for a picture, font or sound of a file, as bytes. */
export const bytesOfAsset = ({ sourceAssetId, sourceUrl, sourceAsset, path, uri } = {}) => bytesOf(sourceAssetId ?? sourceUrl ?? uri ?? inApp([path, sourceAsset].filter(Boolean).join('/')))
export const bytesOfFile = (address, isResource) => bytesOf(isResource ? inApp(address) : address)

/** Opens a file. `assets` has what it needs from elsewhere, by name or by name and number. */
export async function openRive(bytes, { assets = {}, cdn = true, onMissing } = {}) {
  const held = new Map(), fill = async (asset, source) => { try { asset.decode(new Uint8Array(await bytesOfAsset(source))) } catch (error) { onMissing?.(error) } }
  const file = new rive.RiveFile({
    buffer: new Uint8Array(bytes).slice().buffer, enableRiveAssetCDN: cdn,
    assetLoader(asset) { const key = [asset.uniqueFilename?.replace(/\.\w+$/, ''), asset.uniqueFilename, asset.name].find(one => one in assets); if (!key) return false; held.set(key, asset); fill(asset, assets[key]); return true },
  })
  try { await file.init() } catch { throw Object.assign(new Error('The file is not a Rive file, or is broken.'), { code: 'MalformedFile' }) }
  // Whoever shows it gives it back, which would be the end of it after the first.
  const inner = file.getInstance()
  return { file, inner, used: [...held.keys()], setAssets(more) { for (const [key, source] of Object.entries(more)) if (held.has(key)) fill(held.get(key), source) }, close() { file.cleanup() } }
}
export const artboardsOf = ({ inner }) => Array.from({ length: inner.artboardCount() }, (_, index) => inner.artboardByIndex(index).name)

/** Plays a file in a box of the page, as large as the box. `fail` gets a code and a text. Gives back what ends it. */
export function play(box, opened, { artboard, stateMachine, animation, autoPlay = true, autoBind = false, layout, on = {}, ready, fail }) {
  const all = artboardsOf(opened), canvas = Object.assign(document.createElement('canvas'), { style: 'position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y' })
  if (artboard && !all.includes(artboard)) { fail('IncorrectArtboardName', `No artboard with the name ${artboard} found.`); return () => {} }
  // Without a name a phone plays the first state machine, and an animation only if there is none.
  const board = artboard ? opened.inner.artboardByName(artboard) : opened.inner.defaultArtboard(), isNamed = stateMachine || animation, first = !isNamed && board?.stateMachineCount() ? board.stateMachineByIndex(0).name : undefined
  box.replaceChildren(canvas)
  let isOver = false
  const player = new rive.Rive({
    canvas, riveFile: opened.file, artboard, ...stateMachine ?? first ? { stateMachine: stateMachine ?? first } : animation ? { animations: animation } : {}, autoplay: autoPlay, autoBind: autoBind && opened.inner.viewModelCount() > 0, layout: new rive.Layout(layout), shouldDisableGamepad: true, isTouchScrollEnabled: true,
    onLoad() {
      if (isOver) return
      if (stateMachine && !player.stateMachineNames.includes(stateMachine)) return fail('IncorrectStateMachineName', `No state machine with the name ${stateMachine} found.`)
      if (!stateMachine && animation && !player.animationNames.includes(animation)) return fail('IncorrectAnimationName', `No animation with the name ${animation} found.`)
      player.resizeDrawingSurfaceToCanvas()
      ready?.(player)
    },
    onLoadError: ({ data }) => { if (!isOver) fail('MalformedFile', String(data)) },
  })
  for (const [name, run] of Object.entries(on)) player.on(rive.EventType[name], ({ data }) => { if (!isOver) run(data, player) })
  const watcher = new ResizeObserver(() => { if (!isOver) player.resizeDrawingSurfaceToCanvas() })
  watcher.observe(box)
  return () => { isOver = true; watcher.disconnect(); player.cleanup(); canvas.remove() }
}
/** The input of a state machine, or of an artboard inside it. */
export const inputOf = (player, name, path) => {
  if (path) { const one = player.artboard?.inputByPath(name, path); return one && { get value() { return (one.type === rive.StateMachineInputType.Boolean ? one.asBool() : one.asNumber()).value } } }
  for (const machine of player.stateMachineNames) { const found = player.stateMachineInputs(machine)?.find(one => one.name === name); if (found) return found }
}
