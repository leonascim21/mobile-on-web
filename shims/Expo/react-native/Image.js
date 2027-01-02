import { forwardRef, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import TextAncestorContext from 'real:react-native-web/dist/exports/Text/TextAncestorContext'
import useMergeRefs from 'real:react-native-web/dist/modules/useMergeRefs'
import { sizesOf } from './inside/layout'
import { best, canDarken, fromSet, resolve } from './inside/pictures'
import { addRules, classed } from './inside/sheet'
import { tint } from './inside/tint'
import StyleSheet from './StyleSheet'
import useColorScheme from './useColorScheme'
import View from './View'

addRules(`
.rn-image { overflow: hidden }
.rn-picture { position: absolute; inset: 0; display: block; width: 100%; height: 100%; pointer-events: none; object-fit: cover }
.rn-picture-contain { object-fit: contain }
.rn-picture-stretch { object-fit: fill }
.rn-picture-center { width: auto; height: auto; max-width: 100%; max-height: 100%; margin: auto; object-fit: contain }
.rn-picture-none { width: auto; height: auto; max-width: none }
.rn-picture-repeat { background-repeat: repeat }`)

const box = classed('rn-image'), loaded = new Set()

/** Waits for a picture, and says how large it is. */
const load = uri => new Promise((done, fail) => {
  const image = new window.Image()
  image.onload = () => { loaded.add(uri); done(image) }
  image.onerror = () => fail(new Error(`Failed to load ${uri}`))
  image.src = uri
})

/** Draws it again when the phone turns dark, for an app with pictures for that. */
const useLook = canDarken ? useColorScheme : () => {}

const Image = forwardRef((props, forwardedRef) => {
  const {
    source, src, srcSet, defaultSource, loadingIndicatorSource, style, width, height, alt, tintColor, blurRadius, resizeMode, onLoad, onLoadStart, onLoadEnd, onError, onProgress, onPartialLoad,
    capInsets, children, crossOrigin, draggable, fadeDuration, internal_analyticTag, progressiveRenderingEnabled, referrerPolicy, resizeMethod, resizeMultiplier, ...others
  } = props
  const host = useRef(null), isInText = useContext(TextAncestorContext), [size, setSize] = useState(), [shown, setShown] = useState(), [broken, setBroken] = useState()
  useLook()
  const flat = StyleSheet.flatten(style), { resizeMode: fit = resizeMode ?? 'cover', tintColor: color = tintColor, objectFit } = flat

  const given = srcSet ? fromSet(srcSet, { width, height }) : src ? { uri: src, width, height } : source
  const all = (Array.isArray(given) ? given : [given]).map(resolve).filter(Boolean), isChoice = all.length > 1
  const picture = isChoice ? size && best(all, size[0] * 3, size[1] * 3) : all[0], instead = resolve(defaultSource)
  const label = props['aria-label'] ?? props.accessibilityLabel ?? alt, uri = picture?.uri
  useLayoutEffect(() => { if (isChoice && !size) setSize([host.current.offsetWidth, host.current.offsetHeight]) })

  const calls = useRef()
  calls.current = { onLoadStart, onLoad, onLoadEnd, onError }
  useEffect(() => {
    if (!uri) return
    calls.current.onLoadStart?.({ nativeEvent: {} })
    // One that didn't load gets another try when it is asked for again. At the start would be too late: it can fail before this runs.
    return () => setBroken()
  }, [uri])
  const finish = (name, nativeEvent) => { calls.current[name]?.({ nativeEvent }); calls.current.onLoadEnd?.({ nativeEvent: {} }) }

  const mode = { cover: '', contain: 'rn-picture-contain', stretch: 'rn-picture-stretch', fill: 'rn-picture-stretch', center: 'rn-picture-center', 'scale-down': 'rn-picture-center', none: 'rn-picture-none', repeat: 'rn-picture-repeat' }[objectFit ?? fit] ?? ''
  const draw = (one, isMain) => {
    const filter = [color && tint(color), blurRadius > 0 && `blur(${blurRadius}px)`].filter(Boolean).join(' ') || undefined
    // Without more of it around, a blur would have soft edges.
    const wider = blurRadius > 0 && !/center|none|repeat|contain/.test(mode) && { inset: -2 * blurRadius, width: `calc(100% + ${4 * blurRadius}px)`, height: `calc(100% + ${4 * blurRadius}px)` }
    const own = /center|none/.test(mode) && one.width > 0 && { width: one.width, height: one.height }
    const look = { filter, ...wider, ...own }, isRepeated = mode === 'rn-picture-repeat'
    if (isRepeated) Object.assign(look, { backgroundImage: `url(${JSON.stringify(one.uri)})`, backgroundSize: one.width > 0 ? `${one.width}px ${one.height}px` : undefined, objectFit: 'none', objectPosition: '-99999px 0' })
    return (
      <img key={isMain ? 'main' : 'instead'} className={`rn-picture ${mode}`} src={one.uri} alt="" draggable={false} decoding={loaded.has(one.uri) ? 'sync' : undefined} crossOrigin={crossOrigin} referrerPolicy={referrerPolicy} style={look}
        onLoad={isMain ? ({ target }) => {
          loaded.add(uri)
          setShown(uri)
          finish('onLoad', { source: { uri, width: one.width ?? target.naturalWidth, height: one.height ?? target.naturalHeight } })
        } : undefined}
        onError={isMain ? () => { setBroken(uri); finish('onError', { error: `Failed to load ${uri}` }) } : undefined} />
    )
  }
  const sizes = sizesOf(flat, { width: width ?? all[0]?.width, height: height ?? all[0]?.height })
  return (
    <View {...others} {...label != null && { 'aria-label': label, role: props.role ?? props.accessibilityRole ?? 'img' }} collapsable={false} ref={useMergeRefs(host, forwardedRef)}
      onLayout={isChoice || props.onLayout ? event => {
        const { layout } = event.nativeEvent
        if (isChoice) setSize([layout.width, layout.height])
        props.onLayout?.(event)
      } : undefined}
      style={[box, isInText && { display: 'inline-flex' }, sizes, style]}>
      {instead && shown !== uri && draw(instead)}
      {picture && broken !== uri && draw(picture, true)}
    </View>
  )
})
Image.displayName = 'Image'

/** Both ways to ask: with functions to call, or with a promise. */
const getSize = (uri, done, fail) => {
  const size = load(uri).then(({ naturalWidth: width, naturalHeight: height }) => ({ width, height }))
  if (!done) return size
  size.then(({ width, height }) => done(width, height), fail ?? (() => console.warn(`Failed to get size for image: ${uri}`)))
}
export default Object.assign(Image, {
  // Older packages take these for their own.
  propTypes: Object.fromEntries(['source', 'defaultSource', 'style', 'resizeMode', 'onLoad', 'onError'].map(name => [name, () => null])),
  getSize,
  getSizeWithHeaders: (uri, headers, done, fail) => getSize(uri, done, fail),
  prefetch: uri => load(uri).then(() => true),
  prefetchWithMetadata: uri => load(uri).then(() => true),
  abortPrefetch() {},
  queryCache: async uris => Object.fromEntries(uris.filter(uri => loaded.has(uri)).map(uri => [uri, 'memory'])),
  resolveAssetSource: source => {
    const found = resolve(source)
    // What isn't a picture comes back as it is, such as what names a symbol.
    return found?.uri ? { ...typeof source === 'object' && source, ...found } : typeof source === 'object' ? source : found
  },
})
