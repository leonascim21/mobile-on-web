// The native half of @rive-app/react-native: files, their data and the view, by Rive's own player for browsers.
import { forwardRef, useEffect, useLayoutEffect, useRef } from 'react'
import { View } from 'react-native'
import { artboardsOf, bytesOfAsset, bytesOfFile, inputOf, openRive, play, rive } from '../kit/rive'
import { bytesOf } from '../kit/canvas'
import { provideViews } from '../react-native/NativeModules'
import { provideHybrids } from './nitro'

const hybrid = (name, members) => Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(members), name: { value: name }, toString: { value: () => `[HybridObject ${name}]` }, equals: { value(other) { return this === other } }, dispose: { value: members.dispose ?? (() => {}) } })
const kinds = { enumType: 'enum', listIndex: 'symbolListIndex', image: 'assetImage' }
const describe = all => all.map(({ name, type }) => ({ name, type: kinds[type] ?? type })), some = one => one ?? undefined

/** A value that can be read, set and listened to. */
function property(name, one, more = {}) {
  if (!one) return
  const heard = new Set()
  return hybrid(name, {
    get value() { return one.value }, set value(value) { one.value = value }, set(value) { one.value = value }, getValueAsync: async () => one.value, async setValueAsync(value) { this.set(value) },
    addListener(run) { const hear = value => run(value); heard.add(hear); one.on(hear); return () => { heard.delete(hear); one.off(hear) } },
    removeListeners() { for (const hear of heard) one.off(hear); heard.clear() },
    ...more, dispose() { this.removeListeners() },
  })
}
const wrapped = new WeakMap()
function instance(one) {
  if (!one) return
  if (!wrapped.has(one)) wrapped.set(one, hybrid('ViewModelInstance', {
    inner: one, get instanceName() { return one.runtimeInstance?.name ?? '' }, getPropertiesAsync: async () => describe(one.properties),
    numberProperty: path => property('ViewModelNumberProperty', one.number(path)), stringProperty: path => property('ViewModelStringProperty', one.string(path)), booleanProperty: path => property('ViewModelBooleanProperty', one.boolean(path)),
    colorProperty: path => property('ViewModelColorProperty', one.color(path)), enumProperty: path => property('ViewModelEnumProperty', one.enum(path)),
    triggerProperty(path) { const inner = one.trigger(path); return property('ViewModelTriggerProperty', inner, { trigger: () => inner.trigger() }) },
    imageProperty(path) { const inner = one.image(path); return property('ViewModelImageProperty', inner, { set(image) { inner.value = image?.picture ?? null } }) },
    artboardProperty(path) { const inner = one.artboard(path); return property('ViewModelArtboardProperty', inner, { set(board) { if (board) inner.value = board.inner } }) },
    listProperty(path) {
      const inner = one.list(path), act = { addInstance: ({ inner: other }) => inner.addInstance(other), addInstanceAt: ({ inner: other }, index) => inner.addInstanceAt(other, index), removeInstance: ({ inner: other }) => inner.removeInstance(other), removeInstanceAt: index => inner.removeInstanceAt(index), swap(a, b) { inner.swap(a, b); return true } }
      return property('ViewModelListProperty', inner, { get length() { return inner.length }, getInstanceAt: index => instance(inner.instanceAt(index)), getLengthAsync: async () => inner.length, getInstanceAtAsync: async index => instance(inner.instanceAt(index)), ...act, ...Object.fromEntries(Object.entries(act).map(([name, run]) => [`${name}Async`, async (...told) => { run(...told) }])) })
    },
    viewModel: path => instance(one.viewModel(path)), viewModelAsync: async path => instance(one.viewModel(path)), replaceViewModel(path, other) { if (!one.replaceViewModel(path, other.inner)) throw new Error(`Could not replace the view model at ${path}`) },
  }))
  return wrapped.get(one)
}
function model(one) {
  if (!one) return
  const make = { createInstanceByName: name => instance(one.instanceByName(name)), createDefaultInstance: () => instance(one.defaultInstance()) }
  return hybrid('ViewModel', {
    get propertyCount() { return one.properties.length }, get instanceCount() { return one.instanceCount }, get modelName() { return one.name },
    getPropertiesAsync: async () => describe(one.properties), getPropertyCountAsync: async () => one.properties.length, getInstanceCountAsync: async () => one.instanceCount,
    createInstanceByIndex: index => instance(one.instanceByIndex(index)), ...make, createInstance: () => instance(one.instance()), createInstanceByNameAsync: async name => make.createInstanceByName(name), createDefaultInstanceAsync: async () => make.createDefaultInstance(), createBlankInstanceAsync: async () => instance(one.instance()),
  })
}
const sources = all => Object.fromEntries(Object.entries(all?.data ?? {}).filter(([, one]) => one).map(([key, one]) => [key, one.image ? { uri: one.image.address } : one]))
function file(opened) {
  const { inner, file: outer } = opened, models = Array.from({ length: inner.viewModelCount() }, (_, index) => inner.viewModelByIndex(index)), made = one => (one ? model(new rive.ViewModel(one)) : undefined), names = artboardsOf(opened)
  const modelOf = by => { const name = by?.type === 'index' ? names[by.index] : by?.name; const board = by ? name !== undefined && names.includes(name) && inner.artboardByName(name) : inner.defaultArtboard(); if (!board) throw new Error(`There is no artboard ${name ?? by?.index}`); return made(inner.defaultArtboardViewModel(board)) }
  const byName = name => some(model(outer.viewModelByName(name)))
  return hybrid('RiveFile', {
    opened, viewModelCount: models.length, viewModelByIndex: index => made(models[index]), viewModelByName: byName, defaultArtboardViewModel: modelOf, updateReferencedAssets: more => opened.setAssets(sources(more)),
    artboardCount: names.length, artboardNames: names, getViewModelNamesAsync: async () => models.map(one => one.name), viewModelByNameAsync: async name => byName(name), defaultArtboardViewModelAsync: async by => modelOf(by), getArtboardCountAsync: async () => names.length, getArtboardNamesAsync: async () => names,
    getBindableArtboard(name) { const board = outer.getBindableArtboard(name); if (!board) throw new Error(`There is no artboard ${name}`); return hybrid('BindableArtboard', { inner: board, artboardName: name }) },
    getEnums: async () => inner.enums().map(({ name, values }) => ({ name, values: [...values] })),
    // A view can still show it for a moment.
    dispose() { if (!this.isOver) { this.isOver = true; setTimeout(opened.close, 1000) } }, isOver: false,
  })
}
Object.assign(file, { from: async (bytes, cdn, assets) => file(await openRive(bytes, { cdn, assets: sources(assets) })) })

const image = async bytes => { const address = URL.createObjectURL(new Blob([bytes])), held = new Uint8Array(bytes).slice(); return hybrid('RiveImage', { picture: await rive.decodeImage(held), address, byteSize: held.length, dispose() { URL.revokeObjectURL(address) } }) }
const waiting = {}, font = bytes => { const one = { font: undefined }; one.ready = Promise.resolve(bytes).then(all => rive.decodeFont(new Uint8Array(all))).then(font => { one.font = font }); one.ready.catch(() => {}); return hybrid('FallbackFont', { held: one }) }
// The phone's own fonts aren't there as files, so text that needs one of them stays as Rive draws it.
const noFont = () => hybrid('FallbackFont', { held: { ready: Promise.resolve() } })
provideHybrids({
  RiveFileFactory: () => hybrid('RiveFileFactory', { backend: 'legacy', fromURL: async (url, ...told) => file.from(await bytesOf(url), ...told), fromFileURL: async (url, ...told) => file.from(await bytesOf(url), ...told), fromResource: async (name, ...told) => file.from(await bytesOfFile(name, !/^(?:data:|blob:|\/)/.test(name)), ...told), fromBytes: async (bytes, ...told) => file.from(bytes, ...told) }),
  RiveImageFactory: () => hybrid('RiveImageFactory', { loadFromURLAsync: async uri => image(await bytesOf(uri)), loadFromResourceAsync: async name => image(await bytesOfAsset({ sourceAsset: name })), loadFromBytesAsync: image }),
  RiveFontConfig: () => hybrid('RiveFontConfig', {
    async loadFontFromURL(url) { const one = font(await bytesOf(url)); await one.held.ready; return one }, loadFontFromResource: name => font(bytesOfAsset({ sourceAsset: name })), loadFontFromBytes: font, loadFontByName: noFont, getSystemDefaultFont: noFont,
    setFontsForWeight(weight, fonts) { waiting[weight] = fonts },
    async applyFallbackFonts() { const all = { ...waiting }; await Promise.allSettled(Object.values(all).flat().map(one => one.held.ready)); await rive.RuntimeLoader.awaitInstance(); rive.RiveFont.setFallbackFontCallback((_, weight) => (all[weight] ?? all[0] ?? []).map(one => one.held.font).filter(Boolean)) },
    async clearFallbackFonts() { for (const key of Object.keys(waiting)) delete waiting[key]; rive.RiveFont.setFallbackFontCallback(null) },
  }),
  RiveRuntime: () => hybrid('RiveRuntime', { async initialize() { await rive.RuntimeLoader.awaitInstance(); this.isInitialized = true }, isInitialized: false, initError: undefined, setAndroidRenderBackend() {}, setGPUCanvasEnabled() {}, isGPUCanvasEnabled: false }),
  RiveLogger: () => hybrid('RiveLogger', { setHandler() {}, resetHandler() {}, setLogLevel() {} }),
})

const fits = ['fill', 'contain', 'cover', 'fitWidth', 'fitHeight', 'none', 'scaleDown', 'layout'], errors = { IncorrectArtboardName: 3, IncorrectStateMachineName: 4, MalformedFile: 2, ViewModelInstanceNotFound: 6 }
const RiveView = forwardRef(function RiveView({ file, artboardName, stateMachineName, autoPlay = true, paused, alignment, fit = 1, layoutScaleFactor, dataBind = 0, onError, hybridRef, style, testID }, ref) {
  const box = useRef(null), now = useRef({ heard: new Set() }), layout = { fit: fits[fit], alignment, ...layoutScaleFactor > 0 && { layoutScaleFactor } }
  now.current.onError = onError
  const fail = (code, message) => now.current.onError?.({ type: errors[code] ?? 0, message })
  const start = () => {
    const { current: state } = now
    state.stop?.()
    let done
    state.ready = new Promise(end => { done = end })
    state.player = undefined
    state.stop = play(box.current, file.opened, {
      artboard: artboardName, stateMachine: stateMachineName, autoPlay: autoPlay && !paused, autoBind: dataBind === 0, layout, fail(code, message) { done(false); fail(code, message) },
      ready(player) {
        state.player = player
        const { byName } = dataBind, made = byName === undefined ? dataBind.inner : player.defaultViewModel()?.instanceByName(byName)
        if (made) player.bindViewModelInstance(made)
        else if (byName !== undefined) fail('ViewModelInstanceNotFound', `There is no instance ${byName}`)
        done(true)
      },
      on: { RiveEvent: event => { for (const run of state.heard) run({ ...event, type: event.type === rive.RiveEventType.OpenUrl ? 1 : 0 }) } },
    })
  }
  useEffect(() => { if (!file?.opened) return; start(); return () => { now.current.stop?.(); now.current.stop = now.current.player = undefined } }, [file, artboardName, stateMachineName, dataBind?.inner ?? dataBind?.byName ?? dataBind])
  useEffect(() => { const { player } = now.current; if (player) { player.layout = new rive.Layout(layout); player.resizeDrawingSurfaceToCanvas() } }, [fit, alignment, layoutScaleFactor])
  useEffect(() => { const { player } = now.current; if (player && paused !== undefined) { if (paused) player.pause(); else player.play() } }, [paused])
  const input = (name, path) => { const one = now.current.player && inputOf(now.current.player, name, path); if (!one) throw new Error(`There is no input ${name}`); return one }, later = run => async () => { await now.current.ready; run(now.current.player) }
  const set = (kind, name, value, path) => { if (path) now.current.player?.[`set${kind}StateAtPath`](name, value, path); else input(name).value = value }
  useLayoutEffect(() => {
    hybridRef?.(hybrid('RiveView', {
      awaitViewReady: async () => now.current.ready ?? new Promise(done => setTimeout(() => done(now.current.ready ?? false))), bindViewModelInstance: one => now.current.player?.bindViewModelInstance(one.inner), getViewModelInstance: () => instance(now.current.player?.viewModelInstance),
      play: later(player => player?.play()), pause: later(player => player?.pause()), reset: async () => start(), playIfNeeded() { const { player } = now.current; if (player && !player.isPlaying) player.play() },
      onEventListener(run) { now.current.heard.add(run) }, removeEventListeners: () => now.current.heard.clear(),
      setNumberInputValue: (name, value, path) => set('Number', name, value, path), setBooleanInputValue: (name, value, path) => set('Boolean', name, value, path), getNumberInputValue: (name, path) => input(name, path).value, getBooleanInputValue: (name, path) => input(name, path).value,
      triggerInput(name, path) { if (path) now.current.player?.fireStateAtPath(name, path); else input(name).fire() },
      setTextRunValue(name, value, path) { if (path) now.current.player?.setTextRunValueAtPath(name, value, path); else now.current.player?.setTextRunValue(name, value) },
      getTextRunValue(name, path) { const text = path ? now.current.player?.getTextRunValueAtPath(name, path) : now.current.player?.getTextRunValue(name); if (text === undefined) throw new Error(`There is no text run ${name}`); return text },
    }))
  }, [])
  return <View ref={node => { box.current = node; if (typeof ref === 'function') ref(node); else if (ref) ref.current = node }} testID={testID} style={style} />
})
provideViews({ RiveView })
