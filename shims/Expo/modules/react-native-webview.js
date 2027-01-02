import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Linking, View, useColorScheme } from 'react-native'
import { Alert, useClose } from '../kit/popup'
import { placeInApp } from '../react-native/inside/pictures'
import { isListed, missingPage, pageWith, viewportOf, widthFor } from './web-page'

/** The web views that have a page, for the scripts in those. */
const views = window.__webViews ??= new Map()
let count = 0
const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const globe = '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/></svg>'

/** Where the demo has an address: in a file of its own, on a live server, or nowhere. */
function placeOf(url) {
  if (!/^https?:/i.test(url)) return 'own'
  // It isn't in the page, and so loads nothing.
  const frame = document.createElement('iframe')
  frame.src = url
  return frame.src.startsWith('data:') ? undefined : new URL(frame.src).origin === window.location.origin ? 'own' : 'live'
}
const folder = 'file:///var/containers/Bundle/Application/App.app/'
/** iOS looks in the app for what has no `https:` or the like. Nothing if it isn't there. */
const inApp = name => (name != null && !/^[a-z][\w+.-]*:/i.test(name) && placeInApp(name) ? (name.startsWith('/') ? `file://${name}` : folder + name.replace(/^(?:\.\/)+/, '')) : undefined)
/** What the app knows a page by that a link in another one of its own leads to. */
const onPhone = url => { const root = placeInApp(''), start = root && new URL(root, document.baseURI).href; return start && url.startsWith(start) ? folder + url.slice(start.length) : url }
/** A page's text for anything that has an address. */
async function read({ url, method, headers, body }) {
  const answer = await fetch(url, { method, body, headers: Array.isArray(headers) ? Object.fromEntries(headers.map(one => [one.name, one.value])) : headers }), type = answer.headers.get('content-type') ?? ''
  if (/html|xml(?!.*svg)/.test(type) || (!type && !/\.(?:pdf|png|jpe?g)$/i.test(url))) return { html: (window.__withFiles ?? String)(await answer.text(), url), status: answer.status }
  if (/^text|json/.test(type)) return { html: `<meta name="viewport" content="width=device-width"><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${(await answer.text()).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`, status: answer.status }
  const file = URL.createObjectURL(await answer.blob())
  return { html: `<meta name="viewport" content="width=device-width"><style>body{margin:0;height:100vh;display:grid;place-items:center}</style>${/^image/.test(type) ? `<img src="${file}" style="max-width:100%">` : `<iframe src="${file}" style="border:0;width:100%;height:100%"></iframe>`}`, status: answer.status }
}

const Ok = () => { const close = useClose(); return <button type="button" onClick={close}>OK</button> }
const cover = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }

const WebView = forwardRef(function WebView(props, ref) {
  const { source, style, containerStyle, renderLoading, startInLoadingState, testID, nativeID, accessibilityLabel, onLayout } = props
  const [state, setState] = useState(startInLoadingState ? 'loading' : ''), [message, setMessage] = useState(), host = useRef(), scheme = useColorScheme(), own = useRef(), latest = useRef(props)
  latest.current = props
  const view = own.current ??= { id: ++count, entries: [], index: -1, waiting: [], url: 'about:blank', title: '', object: '{}' }

  const about = more => ({ url: view.url, title: view.title, loading: !!view.isLoading, canGoBack: view.index > 0, canGoForward: view.index < view.entries.length - 1, lockIdentifier: 0, target: view.id, ...more })
  const event = more => { let isStopped = false; return { nativeEvent: about(more), persist() {}, stopPropagation() {}, preventDefault() { isStopped = true }, isDefaultPrevented: () => isStopped } }
  const tell = (name, more) => latest.current[name]?.(event(more))

  const size = () => {
    const { frame } = view, { offsetWidth, offsetHeight } = host.current ?? {}
    if (!frame || !offsetWidth) return
    const width = widthFor(view.viewport, offsetWidth), scale = offsetWidth / width
    Object.assign(frame.style, scale === 1 ? { width: '100%', height: '100%', transform: '' } : { width: `${width}px`, height: `${offsetHeight / scale}px`, transform: `scale(${scale})` })
  }
  const finish = () => {
    if (!view.isLoading) return
    view.isLoading = false
    tell('onLoadProgress', { progress: 1 })
    tell('onLoad')
    tell('onLoadEnd')
    setState('')
    latest.current.onNavigationStateChange?.(about({ navigationType: view.kind }))
  }
  /** What a page can do in the app, and the app's scripts for it. */
  const connect = page => {
    view.page = page
    queueMicrotask(() => { for (const code of view.waiting.splice(0)) run(code) })
    const isHere = () => view.page === page, look = () => { const tag = page.document.querySelector('meta[name=viewport]'); if (isHere() && tag && tag.content !== view.viewport) { view.viewport = tag.content; size() } }
    return {
      url: view.url, object: view.object, agent: latest.current.userAgent ?? `${agent}${latest.current.applicationNameForUserAgent ? ` ${latest.current.applicationNameForUserAgent}` : ''}`,
      post: data => setTimeout(() => tell('onMessage', { data })),
      alert: text => setTimeout(() => setMessage(text)),
      follow: (address, kind, { isNew, isFile, ...request } = {}) => {
        const url = onPhone(address)
        if (isFile && latest.current.onFileDownload) latest.current.onFileDownload({ nativeEvent: { downloadUrl: url } })
        else if (isNew && latest.current.onOpenWindow) tell('onOpenWindow', { targetUrl: url })
        else go({ url, ...request }, kind)
      },
      move: url => { view.url = url; if (!view.isLoading) latest.current.onNavigationStateChange?.(about({ navigationType: 'other' })) },
      scroll: () => {
        const { scrollLeft: x, scrollTop: y, scrollWidth, scrollHeight, clientWidth, clientHeight } = page.document.scrollingElement ?? page.document.documentElement
        tell('onScroll', { contentOffset: { x, y }, contentSize: { width: scrollWidth, height: scrollHeight }, layoutMeasurement: { width: clientWidth, height: clientHeight }, contentInset: { top: 0, left: 0, bottom: 0, right: 0 }, zoomScale: 1 })
      },
      parsed: () => {
        view.title = page.document.title
        if (latest.current.injectedJavaScript) run(latest.current.injectedJavaScript)
        look()
        if (page.document.head) new page.MutationObserver(look).observe(page.document.head, { childList: true, subtree: true, attributes: true })
      },
      loaded: () => { if (isHere()) { view.title = page.document.title; finish() } },
    }
  }
  const run = code => {
    if (!view.page) { if (view.isLive) console.warn(`[demo] A script can’t run in the page of another site: ${view.url}`); else view.waiting.push(code); return }
    // As an element, so that an error in it is the page's own.
    const { document } = view.page, script = Object.assign(document.createElement('script'), { textContent: code })
    ;(document.head ?? document.documentElement).append(script)
    script.remove()
  }
  const show = async (entry, kind) => {
    const turn = view.turn = {}
    Object.assign(view, { page: undefined, isLive: false, isLoading: true, kind, url: entry.url, title: '', waiting: [] })
    if (latest.current.startInLoadingState) setState('loading')
    tell('onLoadStart', { navigationType: kind })
    latest.current.onNavigationStateChange?.(about({ navigationType: kind }))
    tell('onLoadProgress', { progress: 0.1 })
    // What a page of the app itself names is next to it, in the demo as well.
    const inside = placeInApp(entry.url), from = inside ? new URL(inside, document.baseURI).href : entry.url, place = entry.html === undefined ? placeOf(entry.url) : 'own'
    let html = entry.html ?? missingPage(entry.url.replace(/^https?:\/\/(?:www\.)?|[?#].*$|\/$/g, ''), globe), status = 200
    if (place === 'own' && entry.html === undefined) try { ({ html, status } = await read({ ...entry, url: from })) } catch (error) { console.warn(`[demo] ${entry.url} can’t be shown: ${error.message}`) }
    if (view.turn !== turn || !host.current) return
    // Pictures that the app's code has an address for aren't.
    if (inside && entry.html !== undefined) html = html.replace(/(?<![\w./-])app\/assets\//g, new URL('app/assets/', document.baseURI).href)
    if (status >= 400) tell('onHttpError', { statusCode: status, description: '' })
    // A new one each time, or the browser's own way back would go through its pages.
    const frame = view.frame = document.createElement('iframe'), { injectedJavaScriptBeforeContentLoaded: before, injectedJavaScriptObject, javaScriptEnabled, scrollEnabled = true } = latest.current
    Object.assign(frame.style, { position: 'absolute', left: 0, top: 0, border: 0, transformOrigin: '0 0', colorScheme: /prefers-color-scheme/.test(html) ? scheme : 'normal' })
    frame.referrerPolicy = 'no-referrer'
    frame.title = entry.url
    frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'
    view.object = JSON.stringify(injectedJavaScriptObject) ?? '{}'
    view.viewport = place === 'live' ? 'width=device-width' : viewportOf(html)
    if (place === 'live') { view.isLive = true; frame.onload = finish; frame.src = entry.url }
    else {
      if (javaScriptEnabled === false) { frame.sandbox = 'allow-same-origin'; frame.onload = finish }
      frame.srcdoc = pageWith({ html, base: /^https?:/.test(from) ? from : document.baseURI, id: view.id, before, isStill: !scrollEnabled })
    }
    host.current.replaceChildren(frame)
    size()
  }
  /** Goes somewhere if the app lets it. */
  const go = (entry, kind = 'other') => {
    const { originWhitelist = ['http://*', 'https://*'], onShouldStartLoadWithRequest } = latest.current, { url } = entry
    if (!isListed(originWhitelist, url) && entry.html === undefined && !entry.isOwn) { Linking.openURL(url).catch(error => console.warn('Error opening URL: ', error)); return }
    if (onShouldStartLoadWithRequest?.(about({ url, navigationType: kind, isTopFrame: true, mainDocumentURL: url, loading: false })) === false) return
    view.entries.splice(++view.index, Infinity, entry)
    show(entry, kind)
  }
  const step = by => { const entry = view.entries[view.index + by]; if (entry) { view.index += by; show(entry, 'backforward') } }

  const resolved = typeof source === 'number' ? Image.resolveAssetSource?.(source) ?? {} : typeof source === 'string' ? { uri: source } : source ?? {}, { html, baseUrl, uri, method, headers, body } = resolved
  useEffect(() => {
    if (html !== undefined) go({ url: inApp(baseUrl) ?? (baseUrl || 'about:blank'), html: html ?? '' })
    else if (uri) go({ url: /^[a-z][\w+.-]*:/i.test(uri) ? uri : inApp(uri) ?? new URL(uri, document.baseURI).href, method, headers, body, isOwn: typeof source !== 'object' || !/^[a-z][\w+.-]*:/i.test(uri) })
    else setState('')
  }, [html, baseUrl, uri, method, JSON.stringify(headers), body])
  useLayoutEffect(() => {
    views.set(view.id, connect)
    const observer = new ResizeObserver(size)
    observer.observe(host.current)
    return () => { views.delete(view.id); view.turn = undefined; observer.disconnect() }
  }, [])
  useImperativeHandle(ref, () => ({
    goBack: () => step(-1), goForward: () => step(1), reload: () => { if (view.index >= 0) show(view.entries[view.index], 'reload') }, stopLoading: () => { if (view.isLoading) { view.turn = undefined; finish() } },
    postMessage: data => run(`window.dispatchEvent(new MessageEvent('message', ${JSON.stringify({ data })}))`), injectJavaScript: run, requestFocus: () => view.frame?.focus(), clearCache() {}, clearHistory() {}, clearFormData() {},
  }), [])
  return (
    <View style={[{ flex: 1, overflow: 'hidden' }, containerStyle]}>
      <View testID={testID} nativeID={nativeID} accessibilityLabel={accessibilityLabel} onLayout={onLayout} style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', overflow: 'hidden', backgroundColor: '#fff' }, style]}><div ref={host} style={{ position: 'absolute', inset: 0 }} /></View>
      {state === 'loading' ? renderLoading ? renderLoading() : <View style={cover}><ActivityIndicator /></View> : null}
      <Alert open={message !== undefined} onClose={() => setMessage()} message={message}><Ok /></Alert>
    </View>
  )
})
const WholeView = Object.assign(WebView, { isFileUploadSupported: async () => true })
export { WholeView as WebView }
export default WholeView
