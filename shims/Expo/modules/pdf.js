// The native halves of react-native-pdf and react-native-pdf-light: real pages, drawn by PDF.js, that scroll and zoom as in PDFKit.
import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { bytesOf } from '../kit/canvas'
import { linksOn, openPDF, outlineOf, paint } from '../kit/pdf'
import { cssColor, range } from '../kit/style'
import { provide, provideViews, useCommands } from '../react-native/NativeModules'

const fill = { position: 'absolute', inset: 0 }

/** One page. It is drawn when it comes near, and again where it grew. */
function Page({ file, index, width, height, withNotes, onLink, style }) {
  const box = useRef(null), [isNear, setNear] = useState(false), [links, setLinks] = useState([])
  useEffect(() => {
    const watcher = new IntersectionObserver(([{ isIntersecting }]) => setNear(isIntersecting), { rootMargin: '60%' })
    watcher.observe(box.current)
    return () => watcher.disconnect()
  }, [])
  useEffect(() => {
    if (!isNear) return
    let work
    const timer = setTimeout(() => { work = paint(file, index, width, { withNotes }); work.done.then(canvas => { if (canvas) { Object.assign(canvas.style, { ...fill, width: '100%', height: '100%' }); box.current?.replaceChildren(canvas) } }, () => {}) }, box.current.firstChild ? 200 : 0)
    return () => { clearTimeout(timer); work?.stop() }
  }, [file, index, Math.round(width), isNear, withNotes])
  useEffect(() => { let isOver = false; if (isNear && onLink) linksOn(file, index).then(all => { if (!isOver) setLinks(all) }, () => {}); return () => { isOver = true } }, [file, index, isNear])
  const part = value => `${value * 100}%`
  return (
    <div data-page={index + 1} style={{ position: 'relative', flex: 'none', width, height, background: '#fff', ...style }}>
      <div ref={box} style={fill} />
      {links.map((one, at) => <a key={at} role="link" aria-label={one.url ?? `Page ${one.page + 1}`} onClick={event => { event.stopPropagation(); onLink(one) }} style={{ position: 'absolute', left: part(one.left), top: part(one.top), width: part(one.width), height: part(one.height), cursor: 'pointer' }} />)}
    </div>
  )
}

const RNPDFPdfView = forwardRef(function RNPDFPdfView({
  path, password, page = 1, scale = 1, minScale = 1, maxScale = 3, horizontal, spacing = 10, fitPolicy = 2, enablePaging, enableRTL, singlePage, scrollEnabled = true, enableDoubleTapZoom = true,
  enableAnnotationRendering = true, showsHorizontalScrollIndicator = true, showsVerticalScrollIndicator = true, onChange, style, testID, accessibilityLabel,
}, ref) {
  const box = useRef(null), list = useRef(null), now = useRef({}), [file, setFile] = useState(), [size, setSize] = useState(), [zoom, setZoom] = useState(scale)
  const tell = (...message) => now.current.onChange?.({ nativeEvent: { message: message.join('|') } })
  Object.assign(now.current, { onChange, zoom, size, file })
  useEffect(() => {
    let isOver = false
    setFile(undefined)
    if (!path) return
    openPDF(path, password || undefined).then(found => { if (!isOver) { now.current.page = undefined; setFile(found) } },
      error => { if (!isOver) tell('error', error?.name === 'PasswordException' ? 'Password required or incorrect password.' : `Load pdf failed. path=${path}`) })
    return () => { isOver = true }
  }, [path, password])
  useLayoutEffect(() => {
    const look = () => { const { offsetWidth: width, offsetHeight: height } = box.current; setSize(old => (old?.width === width && old.height === height ? old : { width, height })) }, watcher = new ResizeObserver(look)
    look()
    watcher.observe(box.current)
    return () => watcher.disconnect()
  }, [])

  const first = file?.sizes[0], fits = first && size ? [size.width / first.width, size.height / first.height] : [1, 1], fit = fitPolicy === 0 ? fits[0] : fitPolicy === 1 ? fits[1] : Math.min(...fits), by = fit * zoom
  const pageAt = () => { const { left, top, width, height } = list.current.getBoundingClientRect(); let found = 1, near = Infinity; for (const one of list.current.querySelectorAll('[data-page]')) { const at = one.getBoundingClientRect(), far = horizontal ? Math.abs(at.left + at.width / 2 - left - width / 2) : Math.max(at.top - top - height / 2, top + height / 2 - at.bottom, 0); if (far < near) { near = far; found = Number(one.dataset.page) } } return found }
  const look = () => { if (!now.current.file || !list.current) return; const at = singlePage ? now.current.single : pageAt(); if (at !== now.current.page) { now.current.page = at; tell('pageChanged', at, now.current.file.sizes.length) } }
  const go = (to, isSmooth) => {
    const one = list.current?.querySelector(`[data-page="${to}"]`)
    if (!one) return
    const at = one.getBoundingClientRect(), from = list.current.getBoundingClientRect()
    list.current.scrollBy({ left: horizontal ? at.left - from.left : 0, top: horizontal ? 0 : at.top - from.top, behavior: isSmooth ? 'smooth' : 'instant' })
  }
  /** Another size, with the same point of the page under the finger. */
  const grow = (next, x = size.width / 2, y = size.height / 2) => {
    const to = range(next, minScale, maxScale), { zoom: from } = now.current, { scrollLeft: left, scrollTop: top } = list.current
    if (Math.abs(to - from) < 0.001) return
    now.current.zoom = to
    setZoom(to)
    now.current.place = { left: (left + x) * to / from - x, top: (top + y) * to / from - y }
    tell('scaleChanged', to)
  }
  useLayoutEffect(() => { const { place } = now.current; if (place && list.current) { now.current.place = undefined; list.current.scrollTo({ ...place, behavior: 'instant' }) } }, [zoom])
  useEffect(() => { setZoom(range(scale, minScale, maxScale)) }, [scale, minScale, maxScale])
  useCommands(ref, box, { setNativePage: to => go(to), setNativeProps: next => { if (next.page) go(next.page) } })
  useLayoutEffect(() => { now.current.single = page; if (file && size?.width) { go(page); look() } }, [file, page, !!size?.width, horizontal])
  useEffect(() => {
    if (!file || !size?.width) return
    const last = file.sizes.at(-1)
    outlineOf(file).catch(() => []).then(all => {
      const contents = all => all.map(({ title, page, items }) => ({ title, pageIdx: String(page), mNativePtr: '', children: contents(items) }))
      tell('loadComplete', file.sizes.length, last.width * by, last.height * by, JSON.stringify(contents(all)))
    })
  }, [file, !!size?.width])

  useEffect(() => {
    const node = list.current
    if (!node || singlePage) return
    let from
    const apart = ({ touches: [a, b] }) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), middle = ({ touches: [a, b] }) => { const { left, top } = node.getBoundingClientRect(); return [(a.clientX + b.clientX) / 2 - left, (a.clientY + b.clientY) / 2 - top] }
    const start = event => { if (event.touches.length === 2) from = { far: apart(event), zoom: now.current.zoom } }
    const move = event => { if (from && event.touches.length === 2) { event.preventDefault(); grow(from.zoom * apart(event) / from.far, ...middle(event)) } }
    const end = event => { if (event.touches.length < 2) from = undefined }
    // A trackpad says it with this.
    const wheel = event => { if (event.ctrlKey) { event.preventDefault(); grow(now.current.zoom * Math.exp(-event.deltaY / 100), event.offsetX, event.offsetY) } }
    const all = { touchstart: start, touchmove: move, touchend: end, touchcancel: end, wheel }
    for (const [name, run] of Object.entries(all)) node.addEventListener(name, run, { passive: false })
    return () => { for (const [name, run] of Object.entries(all)) node.removeEventListener(name, run) }
  }, [!!file, size, minScale, maxScale, singlePage])
  const tap = useRef(undefined)
  const press = event => {
    const { left, top } = box.current.getBoundingClientRect(), x = event.clientX - left, y = event.clientY - top, at = event.target.closest('[data-page]')?.dataset.page
    if (tap.current) {
      clearTimeout(tap.current)
      tap.current = undefined
      const middle = (maxScale - minScale) / 2 + minScale
      if (enableDoubleTapZoom) grow(zoom < middle - 0.01 ? middle : zoom < maxScale - 0.01 ? maxScale : minScale, x, y)
    } else tap.current = setTimeout(() => { tap.current = undefined; if (at) tell('pageSingleTap', at, x, y) }, 300)
  }

  const shown = file && (singlePage ? [Math.min(page, file.sizes.length) - 1] : file.sizes.map((_, index) => index)), gap = enablePaging ? 0 : spacing * by, shadow = spacing ? '0 1px 5px rgba(0,0,0,.25)' : undefined
  const hides = { scrollbarWidth: (horizontal ? showsHorizontalScrollIndicator : showsVerticalScrollIndicator) ? 'thin' : 'none' }
  return (
    <View ref={box} testID={testID} accessibilityLabel={accessibilityLabel} style={[{ overflow: 'hidden', flexGrow: 1 }, style]}>
      {shown && size?.width > 0 && (
        <div ref={list} onScroll={look} onClick={singlePage ? undefined : press} style={{ ...fill, ...hides, display: 'flex', flexDirection: horizontal ? enableRTL ? 'row-reverse' : 'row' : 'column', alignItems: 'safe center', justifyContent: 'safe center', gap, overflow: scrollEnabled && !singlePage ? 'auto' : 'hidden', scrollSnapType: enablePaging ? `${horizontal ? 'x' : 'y'} mandatory` : undefined, touchAction: 'pan-x pan-y' }}>
          {shown.map(index => {
            const { width, height } = file.sizes[index], page = <Page key={index} file={file} index={index} width={width * by} height={height * by} withNotes={enableAnnotationRendering} style={{ boxShadow: shadow }} onLink={one => { if (one.url) tell('linkPressed', one.url); else go(one.page + 1, true) }} />
            return enablePaging ? <div key={index} style={{ flex: 'none', display: 'grid', placeItems: 'center', minWidth: horizontal ? '100%' : undefined, minHeight: '100%', scrollSnapAlign: 'start' }}>{page}</div> : page
          })}
        </div>
      )}
    </View>
  )
})

/** One page for a list, with what was written on it. */
const PdfView = forwardRef(function PdfView({ source, page = 0, resizeMode = 'contain', annotation, annotationStr, onPdfError, onPdfLoadComplete, style, ...props }, ref) {
  const box = useRef(null), paper = useRef(null), ink = useRef(null), notes = useRef([]), [size, setSize] = useState(), [shape, setShape] = useState()
  const fail = message => onPdfError?.({ nativeEvent: { message } })
  useLayoutEffect(() => { const look = () => setSize({ width: box.current.offsetWidth, height: box.current.offsetHeight }), watcher = new ResizeObserver(look); look(); watcher.observe(box.current); return () => watcher.disconnect() }, [])
  const write = () => {
    const canvas = ink.current, { strokes = [], text = [] } = notes.current[page] ?? {}
    if (!canvas || !shape) return
    const scale = Math.min(window.devicePixelRatio || 1, 3), { width, height } = shape, c = canvas.getContext('2d')
    Object.assign(canvas, { width: width * scale, height: height * scale })
    c.scale(scale, scale)
    Object.assign(c, { lineCap: 'round', lineJoin: 'round', textBaseline: 'top' })
    for (const { color, width: thick, path } of strokes) {
      if (path.length < 2) continue
      let last = path[0]
      Object.assign(c, { strokeStyle: cssColor(color) ?? color, lineWidth: thick })
      c.beginPath()
      c.moveTo(last[0] * width, last[1] * height)
      // Bends around each point, and leaves out what is hardly a step.
      for (const next of path.slice(1)) { if (Math.hypot((next[0] - last[0]) * width, (next[1] - last[1]) * height) <= 3) continue; c.quadraticCurveTo(last[0] * width, last[1] * height, (last[0] + next[0]) / 2 * width, (last[1] + next[1]) / 2 * height); last = next }
      c.lineTo(path.at(-1)[0] * width, path.at(-1)[1] * height)
      c.stroke()
    }
    for (const { color, fontSize, point, str } of text) { Object.assign(c, { fillStyle: cssColor(color) ?? color, font: `${9 + fontSize * width / 1000}px -apple-system, "Demo Sans", system-ui` }); c.fillText(str, point[0] * width, point[1] * height) }
  }
  useEffect(() => {
    if (!size?.width || !size.height) return
    let work, isOver = false
    openPDF(source).then(async file => {
      if (isOver) return
      const one = file.sizes[page]
      if (!one) return fail(`Failed to open page '${page}' of '${source}' for reading.`)
      const width = resizeMode === 'contain' ? Math.min(size.width, size.height * one.width / one.height) : size.width, height = width * one.height / one.width
      setShape({ width, height })
      work = paint(file, page, width)
      const canvas = await work.done
      if (!canvas || isOver) return
      Object.assign(canvas.style, { ...fill, width: '100%', height: '100%' })
      paper.current?.replaceChildren(canvas)
      onPdfLoadComplete?.({ nativeEvent: { width: Math.round(one.width), height: Math.round(one.height) } })
    }, () => { if (!isOver) fail(`Failed to open '${source}' for reading.`) })
    return () => { isOver = true; work?.stop() }
  }, [source, page, resizeMode, size?.width, size?.height])
  useEffect(() => {
    let isOver = false
    const read = async () => (annotationStr ? JSON.parse(annotationStr) : annotation ? JSON.parse(new TextDecoder().decode(await bytesOf(annotation))) : [])
    read().then(all => { if (!isOver) { notes.current = all; write() } }, error => { if (!isOver) fail(`Failed to load annotation from '${annotation ?? ''}'. ${error.message}`) })
    return () => { isOver = true }
  }, [annotation, annotationStr])
  useEffect(write, [shape, page])
  useCommands(ref, box, { imperativeApplyAnnotation(text) { try { notes.current = JSON.parse(text); write() } catch (error) { fail(error.message) } } })
  return (
    <View {...props} ref={box} style={[{ overflow: 'hidden', backgroundColor: '#fff' }, style]}>
      <div style={{ position: 'absolute', left: '50%', top: resizeMode === 'contain' ? '50%' : 0, transform: resizeMode === 'contain' ? 'translate(-50%, -50%)' : 'translateX(-50%)', width: shape?.width, height: shape?.height }}><div ref={paper} style={fill} /><canvas ref={ink} style={{ ...fill, width: '100%', height: '100%' }} /></div>
    </View>
  )
})

const util = { getPageCount: async source => (await openPDF(source)).sizes.length, getPageSizes: async source => (await openPDF(source)).sizes }
provide({ NativePdfUtil: util, PdfUtil: util, RNPDFPdfViewManager: {} })
provideViews({ RNPDFPdfView, RCTPdf: RNPDFPdfView, RNPDFPdf: RNPDFPdfView, PdfView, PdfViewView: PdfView })
