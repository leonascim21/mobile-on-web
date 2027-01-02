// The native half of rive-react-native: its view, played by Rive's own player for browsers.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, View } from 'react-native'
import { bytesOfFile, inputOf, openRive, play, rive } from '../kit/rive'
import { provide, provideViews, useCommands } from '../react-native/NativeModules'

let last = 0
const loops = { oneshot: 'oneShot', loop: 'loop', pingpong: 'pingPong' }
/** How the package names a view. It asks for the element, whose text is then the name of each event. */
const named = new WeakMap(), nameOf = box => { if (!named.has(box)) named.set(box, `rive-${++last}`); return named.get(box) }

const RiveReactNativeView = forwardRef(function RiveReactNativeView({
  url, resourceName, autoplay = true, fit, alignment, layoutScaleFactor, artboardName, animationName, stateMachineName, referencedAssets, dataBinding, isUserHandlingErrors,
  onPlay, onPause, onStop, onLoopEnd, onStateChanged, onRiveEventReceived, onError, style, testID,
}, ref) {
  const box = useRef(null), now = useRef({ heard: [] }), [round, setRound] = useState(0), layout = { fit, alignment, ...layoutScaleFactor > 0 && { layoutScaleFactor } }, address = url ?? resourceName
  Object.assign(now.current, { isUserHandlingErrors, onPlay, onPause, onStop, onLoopEnd, onStateChanged, onRiveEventReceived, onError })
  const tell = (name, event) => now.current[name]?.({ nativeEvent: event })
  const fail = (type, message) => { if (now.current.isUserHandlingErrors) tell('onError', { type, message }); else console.error(`[Rive] ${message}`) }
  const assets = JSON.stringify(Object.fromEntries(Object.entries(referencedAssets ?? {}).map(([key, { source }]) => [key, source])))

  useEffect(() => {
    let stop, opened, isOver = false
    const { current: state } = now
    ;(async () => {
      let bytes
      try { bytes = await bytesOfFile(address, !url) } catch { if (!isOver) fail(url ? 'IncorrectRiveFileUrl' : 'FileNotFound', url ? `Unable to download Rive file from: ${url}` : `Could not find Rive file ${resourceName}`); return }
      try { opened = await openRive(bytes, { assets: JSON.parse(assets), onMissing: error => fail('IncorrectRiveFileUrl', error.message) }) } catch (error) { if (!isOver) fail(error.code, error.message); return }
      if (isOver) return opened.close()
      const unused = Object.keys(JSON.parse(assets)).filter(key => !opened.used.includes(key))
      if (unused.length) { const text = `referencesAsset provided keys: ${unused.join(',')} but it was not referenced in the rive file`; if (state.isUserHandlingErrors) fail('UnusedReferencedAssetError', text); else console.warn(text) }
      const which = player => { const isStateMachine = !animationName || !!stateMachineName; return { animationName: isStateMachine ? stateMachineName ?? player.playingStateMachineNames[0] ?? player.stateMachineNames[0] ?? player.animationNames[0] ?? '' : animationName, isStateMachine: isStateMachine && player.stateMachineNames.length > 0 } }
      stop = play(box.current, opened, {
        artboard: artboardName, stateMachine: stateMachineName, animation: animationName, autoPlay: autoplay, autoBind: dataBinding?.type === 'autobind' && dataBinding.value, layout, fail,
        ready(player) {
          state.player = player
          if (dataBinding && dataBinding.type !== 'autobind') {
            const model = player.defaultViewModel(), { type, value } = dataBinding, made = model && (type === 'index' ? model.instanceByIndex(value) : type === 'name' ? model.instanceByName(value) : model.instance())
            if (made) player.bindViewModelInstance(made)
            else if (model) fail('DataBindingError', `Failed to create data binding instance with config: ${type}(${value ?? ''})`)
          }
          DeviceEventEmitter.emit(`RiveReactNativeLoaded:${nameOf(box.current)}`)
          for (const [path, type] of state.heard) hear(path, type)
        },
        on: {
          Play: (_, player) => tell('onPlay', which(player)), Pause: (_, player) => tell('onPause', which(player)), Stop: (_, player) => tell('onStop', which(player)),
          Loop: ({ animation, type }) => tell('onLoopEnd', { animationName: animation, loopMode: loops[type] }),
          StateChange: (names, player) => { for (const stateName of names) tell('onStateChanged', { stateMachineName: which(player).animationName, stateName }) },
          RiveEvent: event => tell('onRiveEventReceived', { riveEvent: { delay: 0, properties: {}, ...event } }),
        },
      })
    })()
    return () => { isOver = true; state.player = undefined; stop?.(); opened?.close() }
  }, [address, artboardName, animationName, stateMachineName, autoplay, assets, JSON.stringify(dataBinding), round])
  useEffect(() => { const { player } = now.current; if (player) { player.layout = new rive.Layout(layout); player.resizeDrawingSurfaceToCanvas() } }, [fit, alignment, layoutScaleFactor])

  const bound = (kind, path) => now.current.player?.viewModelInstance?.[kind](path)
  const change = (kind, path, act) => { const one = bound(kind, path); if (one) act(one); else fail('DataBindingError', `${kind} property not found at path: ${path}`) }
  const hear = (path, kind) => {
    const one = bound(kind, path), key = `${kind}:${path}:${nameOf(box.current)}`, say = value => DeviceEventEmitter.emit(key, kind === 'color' && value != null ? value | 0 : value)
    if (!one) return fail('DataBindingError', `${kind} property not found at path: ${path}`)
    if (kind !== 'trigger') say(one.value)
    one.on(say)
  }
  const input = (name, path, act) => { const one = now.current.player && inputOf(now.current.player, name, path); if (one) act(one); else if (now.current.player) fail('IncorrectStateMachineInput', `No input with the name ${name} found.`) }
  const text = (name, value, path) => { const { player } = now.current; if (player && (path ? player.getTextRunValueAtPath(name, path) : player.getTextRunValue(name)) === undefined) return fail('TextRunNotFoundError', `Could not find text run with the name ${name}.`); if (path) player?.setTextRunValueAtPath(name, value, path); else player?.setTextRunValue(name, value) }
  const touch = (types, x, y) => { const canvas = box.current.querySelector('canvas'), { left, top, width } = canvas.getBoundingClientRect(), by = width / canvas.offsetWidth; for (const type of types) canvas.dispatchEvent(new MouseEvent(type, { clientX: left + x * by, clientY: top + y * by, bubbles: true })) }
  useCommands(ref, box, {
    toString: () => nameOf(box.current), riveState: now.current,
    play(name, _loop, _direction, isStateMachine) { now.current.player?.play(name && !isStateMachine ? name : undefined) }, pause() { now.current.player?.pause() }, stop() { now.current.player?.stop() }, reset: () => setRound(old => old + 1),
    fireState: (_, name) => input(name, '', one => one.fire()), setBooleanState: (_, name, value) => input(name, '', one => { one.value = value }), setNumberState: (_, name, value) => input(name, '', one => { one.value = value }),
    fireStateAtPath: (name, path) => now.current.player?.fireStateAtPath(name, path), setBooleanStateAtPath: (name, value, path) => now.current.player?.setBooleanStateAtPath(name, value, path), setNumberStateAtPath: (name, value, path) => now.current.player?.setNumberStateAtPath(name, value, path),
    touchBegan: (x, y) => touch(['mousedown'], x, y), touchEnded: (x, y) => touch(['mouseup'], x, y),
    setTextRunValue: (name, value) => text(name, value), setTextRunValueAtPath: text,
    setBooleanPropertyValue: (path, value) => change('boolean', path, one => { one.value = value }), setStringPropertyValue: (path, value) => change('string', path, one => { one.value = value }), setNumberPropertyValue: (path, value) => change('number', path, one => { one.value = value }),
    setEnumPropertyValue: (path, value) => change('enum', path, one => { one.value = value }), setColorPropertyValue: (path, r, g, b, a) => change('color', path, one => one.rgba(r, g, b, a)), fireTriggerProperty: path => change('trigger', path, one => one.trigger()),
    registerPropertyListener(path, type) { const kind = type.toLowerCase(), { heard, player } = now.current; if (!heard.some(one => one[0] === path && one[1] === kind)) heard.push([path, kind]); if (player) hear(path, kind) },
  })
  return <View ref={box} testID={testID} style={style} />
})

const read = async (view, name, path) => { const player = view?.riveState?.player, one = player && inputOf(player, name, path); return one ? one.value : null }
provideViews({ RiveReactNativeView })
provide({
  RiveReactNativeEventModule: { addListener() {}, removeListeners() {} }, RiveReactNativeRendererModule: { defaultRenderer() {} },
  RiveReactNativeModule: { getBooleanState: read, getNumberState: read, getBooleanStateAtPath: read, getNumberStateAtPath: read },
})
