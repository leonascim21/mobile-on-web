import { blank } from '../swift.ts'
import { argumentsAt, endOf, fits } from './edits.ts'

const requirement = /@objc\s+optional\s+(?:func\s+(\w+)\s*(?:<[^>]*>\s*)?\(|var\s+(\w+)\s*:\s*([^{\n]+?)\s*\{)/g

/**
 * The methods that the delegates, data sources and observers of Apple's frameworks can leave out: those that have one
 * in the browser's frameworks which does nothing. These are called with one value and no label.
 */
const plain = new Set(`
  animationDidStart animationEnded applicationDidBecomeActive applicationDidEnterBackground applicationDidReceiveMemoryWarning applicationWillEnterForeground applicationWillResignActive
  applicationWillTerminate calendarChooserDidCancel calendarChooserDidFinish calendarChooserSelectionDidChange canvasViewDidBeginUsingTool canvasViewDidEndUsingTool canvasViewDidFinishRendering
  canvasViewDrawingDidChange collectionViewDidEndMultipleSelectionInteraction colorPickerViewControllerDidFinish colorPickerViewControllerDidSelectColor completerDidUpdateResults contactPickerDidCancel
  controllerDidChangeContent controllerWillChangeContent dataServiceIdentifierDidChange didDismissSearchController didPresentSearchController display documentCameraViewControllerDidCancel
  documentInteractionControllerDidDismissOpenInMenu documentInteractionControllerDidDismissOptionsMenu documentInteractionControllerDidEndPreview documentInteractionControllerRectForPreview
  documentInteractionControllerViewControllerForPreview documentInteractionControllerViewForPreview documentInteractionControllerWillBeginPreview documentInteractionControllerWillPresentOpenInMenu
  documentInteractionControllerWillPresentOptionsMenu documentPickerWasCancelled fallDetectionManagerDidChangeAuthorization gestureRecognizerShouldBegin imagePickerControllerDidCancel interactionDidEnd
  interactionWillBegin layerWillDraw locationManagerDidChangeAuthorization locationManagerDidPauseLocationUpdates locationManagerDidResumeLocationUpdates locationManagerShouldDisplayHeadingCalibration
  mapViewDidBecomeIdle mapViewDidChangeVisibleRegion mapViewDidFinishLoadingMap mapViewDidStopLocatingUser mapViewRegionIsChanging mapViewWillStartLoadingMap mapViewWillStartLocatingUser
  navigationControllerPreferredInterfaceOrientationForPresentation navigationControllerSupportedInterfaceOrientations parserDidEndDocument parserDidStartDocument paymentQueueDidChangeStorefront
  paymentQueueRestoreCompletedTransactionsFinished paymentQueueShouldShowPriceConsent peripheralDidUpdateName pictureInPictureControllerDidStartPictureInPicture
  pictureInPictureControllerDidStopPictureInPicture pictureInPictureControllerShouldProhibitBackgroundAudioPlayback pictureInPictureControllerWillStartPictureInPicture
  pictureInPictureControllerWillStopPictureInPicture playerViewControllerDidStartPictureInPicture playerViewControllerDidStopPictureInPicture playerViewControllerRestoreUserInterfaceForFullScreenExit
  playerViewControllerRestoreUserInterfaceForPictureInPictureStop playerViewControllerShouldAutomaticallyDismissAtPictureInPictureStart playerViewControllerWillStartPictureInPicture
  playerViewControllerWillStopPictureInPicture popoverPresentationControllerDidDismissPopover popoverPresentationControllerShouldDismissPopover prepareForPopoverPresentation
  presentationControllerDidAttemptToDismiss presentationControllerDidDismiss presentationControllerShouldDismiss presentationControllerWillDismiss previewControllerDidDismiss
  previewControllerWillDismiss printInteractionControllerDidDismissPrinterOptions printInteractionControllerDidFinishJob printInteractionControllerDidPresentPrinterOptions
  printInteractionControllerParentViewController printInteractionControllerWillDismissPrinterOptions printInteractionControllerWillPresentPrinterOptions printInteractionControllerWillStartJob
  productViewControllerDidFinish requestDidFinish routePickerViewDidEndPresentingRoutes routePickerViewWillBeginPresentingRoutes safariViewControllerDidFinish safariViewControllerWillOpenInBrowser
  sceneDidBecomeActive sceneDidDisconnect sceneDidEnterBackground sceneWillEnterForeground sceneWillResignActive scrollViewDidChangeAdjustedContentInset scrollViewDidEndDecelerating
  scrollViewDidEndScrollingAnimation scrollViewDidScroll scrollViewDidScrollToTop scrollViewDidZoom scrollViewShouldScrollToTop scrollViewWillBeginDecelerating scrollViewWillBeginDragging
  searchBarBookmarkButtonClicked searchBarCancelButtonClicked searchBarResultsListButtonClicked searchBarSearchButtonClicked searchBarShouldBeginEditing searchBarShouldEndEditing
  searchBarTextDidBeginEditing searchBarTextDidEndEditing sessionDidBecomeInactive sessionDidDeactivate sessionInterruptionEnded sessionReachabilityDidChange sessionShouldAttemptRelocalization
  sessionWasInterrupted sessionWatchStateDidChange sheetPresentationControllerDidChangeSelectedDetentIdentifier speechRecognitionDidDetectSpeech speechRecognitionTaskFinishedReadingAudio
  speechRecognitionTaskWasCancelled splitViewControllerDidCollapse splitViewControllerDidExpand tableViewDidEndMultipleSelectionInteraction textFieldDidBeginEditing textFieldDidChangeSelection
  textFieldDidEndEditing textFieldShouldBeginEditing textFieldShouldClear textFieldShouldEndEditing textFieldShouldReturn textViewDidBeginEditing textViewDidChange textViewDidChangeSelection
  textViewDidEndEditing textViewShouldBeginEditing textViewShouldEndEditing webViewDidClose webViewWebContentProcessDidTerminate willDismissSearchController willPresentSearchController
`.trim().split(/\s+/))
/**
 * And these with labels, which tells such a call from that of a closure: Swift has none there, only for a type with a
 * `callAsFunction(_:)` of its own. A few of these can't be left out in the browser's frameworks.
 */
const labelled = new Set(`
  accountAuthenticationModificationController action adaptivePresentationStyle animationController animationDidStop application audioPlayerDecodeErrorDidOccur audioPlayerDidFinishPlaying
  audioRecorderDidFinishRecording audioRecorderEncodeErrorDidOccur authorizationController cache calendarView captureOutput centralManager collectionView colorPickerViewController completer
  contactPicker contactViewController contextMenuInteraction controller cookiesDidChange dateSelection didApplyConstraints didEvaluateActions didFinishUpdate didSimulatePhysics
  documentCameraViewController documentInteractionController documentPicker dragInteraction draw dropInteraction editMenuInteraction eventEditViewControllerDefaultCalendar fallDetectionManager
  fileOutput findInteraction gestureRecognizer imagePickerController interactionControllerForDismissal interactionControllerForPresentation interactionShouldBegin layoutManager layoutSublayers
  livePhotoView locationManager mailComposeController mapView mapViewDidFailLoadingMap mapViewDidFinishRenderingFrame mapViewDidFinishRenderingMap messaging metadataOutput multiDateSelection
  navigationController numberOfSections pageViewController parser paymentQueue peripheral peripheralDidUpdateRSSI peripheralIsReady peripheralManager peripheralManagerDidStartAdvertising
  peripheralManagerIsReady photoOutput pickerView pictureInPictureController pointerInteraction presentationController presentationCount presentationIndex previewController printInteractionController
  renderer request resourceLoader safariViewController scene scrollViewDidEndDragging scrollViewDidEndZooming scrollViewWillBeginZooming scrollViewWillEndDragging searchBar sectionIndexTitles
  selectionContainerViewBelowText session speechRecognitionTask speechRecognizer speechSynthesizer splitViewController stateRestorationActivity storeOverlayDidFailToLoad storeOverlayDidFinishDismissal
  storeOverlayDidFinishPresentation storeOverlayWillStartDismissal storeOverlayWillStartPresentation stream tabBar tabBarController tableView textField textPasteConfigurationSupporting textStorage textView update
  urlSession userNotificationCenter view viewForZooming webView windowScene
`.trim().split(/\s+/))

/** Something a protocol of the project's could leave out: a function with its labels, or a property. `source` is the only module that sees it. */
interface Requirement { labels: string | undefined, givesBack: boolean, source: number | undefined }

/**
 * Swift only has optional requirements for Objective-C protocols. Here `@objc optional func b()` is one like any other
 * that does nothing unless a type says more, and `delegate?.b?()` is a call. One that gives something back can only be
 * that way if it may give back nothing: the rest is left for the compiler to point at, with its whole protocol.
 *
 * The same goes for calls of what a delegate of Apple's can leave out, which the browser's frameworks have done this to.
 */
export function withOptionalRequirements(sources: Map<string, string | Uint8Array>[]): void {
  const found = new Map<string, Requirement[]>()
  for (const [source, files] of sources.entries()) {
    for (const [file, text] of files) {
      if (typeof text !== 'string' || !/@objc\s+optional\b/.test(text)) continue
      const code = blank(text), changes: { from: number, to: number, text: string }[] = []
      for (const head of code.matchAll(/(@objc\s+)?((?:(?:public|internal|private|fileprivate|@\w+(?:\([^)]*\))?)\s+)*)protocol\s+(\w+)[^{}]*\{/g)) {
        const start = head.index + head[0].length, end = endOf(code, start - 1) - 1, inside = code.slice(start, end)
        const wanted = [...inside.matchAll(requirement)].map(match => {
          const from = start + match.index
          if (match[2]) return { from, name: match[2], labels: undefined, text: `var ${match[2]}: ${match[3]}`, empty: /\?$/.test(match[3]!) ? 'nil' : undefined }
          // As far as the end of the declaration: a line on which every bracket is closed again.
          let to = from + match[0].length, depth = 1, after = 0
          for (; to < end && (depth > 0 || !/[\n;}]/.test(code[to]!)); to++) {
            depth += '([{'.includes(code[to]!) ? 1 : ')]}'.includes(code[to]!) ? -1 : 0
            if (!depth) after ||= to + 1
          }
          const said = code.slice(from, to).replace(/^@objc\s+optional\s+/, '').trim(), back = /->\s*([^\n]+)$/.exec(code.slice(after, to))?.[1]?.trim()
          return { from, name: match[1]!, labels: argumentsAt(code, code.indexOf('(', from)).labels, text: said, empty: !back || /^(?:Void|\(\s*\))$/.test(back) ? '' : /\?$/.test(back) ? 'nil' : undefined }
        })
        if (!wanted.length || wanted.some(one => one.empty === undefined)) continue
        for (const one of wanted) {
          found.set(one.name, [...found.get(one.name) ?? [], { labels: one.labels, givesBack: one.empty !== '', source: /\bpublic\b/.test(head[2]!) ? undefined : source }])
          const words = /^@objc\s+optional/.exec(code.slice(one.from))![0]
          changes.push({ from: one.from, to: one.from + words.length, text: words.replace(/[^\n]/g, '') })
        }
        if (head[1]) changes.push({ from: head.index, to: head.index + head[1].length, text: head[1].replace(/[^\n]/g, '') })
        // Only classes have an Objective-C protocol, so one can be held weakly.
        const bound = classBound(head[0])
        if (bound) changes.push({ from: head.index + bound.at, to: head.index + bound.at, text: bound.text })
        const access = /\bpublic\b/.test(head[2]!) ? 'public ' : ''
        changes.push({ from: end, to: end, text: ` }; extension ${head[3]} { ${wanted.map(one => `${access}${one.text.replace(/\s+/g, ' ')} { ${one.empty} }`).join('; ')} ` })
      }
      files.set(file, changes.sort((a, b) => b.from - a.from).reduce((now, one) => now.slice(0, one.from) + one.text + now.slice(one.to), text))
    }
  }
  /** Whether a module can see something that is declared with a name and can be a closure, whose `?` has to stay. */
  const variables = new Map<string, { source: number, file: string, /** What stands behind it, on its line. */ rest: string, isPrivate: boolean, isPublic: boolean }[]>()
  /** The types whose values can be called with labels. */
  const callable = new Set(sources.flatMap(files => [...files.values()].flatMap(text => {
    if (typeof text !== 'string' || !text.includes('callAsFunction')) return []
    const code = blank(text)
    const types = [...code.matchAll(/\b(?:struct|class|enum|actor|protocol|extension)\s+(?:\w+\.)*(\w+)[^{}]*\{/g)].map(match => ({ name: match[1]!, at: match.index, end: endOf(code, match.index + match[0].length - 1) }))
    return [...code.matchAll(/\bfunc\s+callAsFunction\s*(?:<[^>]*>\s*)?(?=\()/g)].filter(call => /[^\W_]/.test(argumentsAt(code, call.index + call[0].length).labels)).flatMap(call => types.findLast(type => type.at < call.index && call.index < type.end)?.name ?? [])
  })))
  const canBeClosure = (name: string, hasLabel: boolean, source: number, file: string): boolean => {
    if (hasLabel && !callable.size) return false
    if (!variables.has(name)) {
      variables.set(name, sources.flatMap((files, source) => [...files].flatMap(([file, text]) => {
        if (typeof text !== 'string' || !text.includes(name)) return []
        const code = blank(text), inPublic = /\bpublic\s+(?:extension|protocol)\b/.test(code)
        return [...code.matchAll(new RegExp(`\\b(?:var|let)\\s+${name}\\b([^{\\n]*)|[(,]\\s*${name}\\s*:\\s*(?:@\\w+\\s+)*\\(`, 'g'))].flatMap(match => {
          // What is a number, a text or a list is no closure.
          if (/^\s*(?::\s*(?:\[|(?:Bool|U?Int\d*|Double|Float|CGFloat|String|Date|URL)\b)|=\s*(?:true\b|false\b|-?\d|"|\[))/.test(match[1] ?? '')) return []
          const before = /(?:\b\w+(?:\(\w+\))?\s+)*$/.exec(code.slice(Math.max(0, match.index - 100), match.index))![0]
          return { source, file, rest: match[1] ?? '', isPrivate: /\b(?:file)?private\s/.test(before), isPublic: inPublic || /\b(?:public|open|package)\s/.test(before) }
        })
      })))
    }
    return variables.get(name)!.some(one => (!hasLabel || one.rest.match(/\w+/g)?.some(word => callable.has(word))) && (one.isPrivate ? one.source === source && one.file === file : one.isPublic || one.source === source))
  }
  for (const [source, files] of sources.entries()) {
    for (const [file, text] of files) {
      if (typeof text !== 'string' || !/\w\?[?(]/.test(text)) continue
      const code = blank(text), changes: { at: number, length: number, text: string }[] = []
      for (const match of code.matchAll(/\.(\w+)\?(?=\(|\?[.([])/g)) {
        const name = match[1]!, at = match.index + match[0].length - 1, own = (found.get(name) ?? []).filter(one => one.source === undefined || one.source === source)
        // What such a property has may be nothing as well, so that is two on an iPhone, as in `delegate?.title??.count`.
        if (code[at + 1] === '?') { if (own.some(one => one.labels === undefined)) changes.push({ at, length: 1, text: '' }); continue }
        const { labels, end } = argumentsAt(code, at + 1), hasLabel = /[^\W_]/.test(labels), mine = own.find(one => one.labels !== undefined && fits(code, at + 1, one.labels))
        if (!mine && !(hasLabel ? labelled.has(name) || plain.has(name) : labels === '_:' && plain.has(name)) || canBeClosure(name, hasLabel, source, file)) continue
        const start = receiverOf(code, match.index), receiver = code.slice(start, match.index).trim(), before = /((?:\b(?:if|guard|while)|,)\s*)?\b(?:let|var)\s+(\w+)\s*(?::[^=\n]*)?=\s*(?:(?:try[?!]?|await)\s+)*$/.exec(code.slice(Math.max(0, start - 200), start))
        // Whether there is such a method is what this asks, and here there always is one.
        if (!mine?.givesBack && (isCompared(code, start, end) || (before?.[1] && (mine || before[2] === '_')))) continue
        // `super` is no value that could be wrapped.
        const wraps = !mine && before && receiver && !withoutBrackets(receiver).includes('?') && !/^\s*\?\?/.test(code.slice(end, end + 50))
        if (wraps && receiver === 'super') continue
        changes.push({ at, length: 1, text: '' })
        // It gave back something or nothing, and still has to for an `if let`.
        if (wraps) changes.push({ at: start, length: 0, text: 'Optional(' }, { at: match.index, length: 0, text: ')?' })
      }
      if (changes.length) files.set(file, changes.sort((a, b) => b.at - a.at).reduce((now, one) => now.slice(0, one.at) + one.text + now.slice(one.at + one.length), text))
    }
  }
}

/** Where what stands before a point in blanked code begins: `self.rows[0].delegate` for the last one in `= self.rows[0].delegate.ran`. The point can be on a line below. */
function receiverOf(code: string, point: number): number {
  let at = point, depth = 0, next = '.'
  for (; at > 0; at--) {
    const letter = code[at - 1]!
    if (/\s/.test(letter) && (depth || next === '.')) continue
    if (')]}'.includes(letter)) depth++
    else if ('([{'.includes(letter)) { if (!depth--) break } else if (!depth && !/[\w.?!`]/.test(letter)) break
    next = letter
  }
  while (/\s/.test(code[at] ?? '')) at++
  return at
}

/** Whether what stands from one place in blanked code to another is compared to nothing, also from around it: `(a?.b(c)) != nil`. */
function isCompared(code: string, start: number, end: number): boolean {
  for (;;) {
    const before = code.slice(Math.max(0, start - 50), start), after = code.slice(end, end + 50)
    if (/^\s*[!=]=\s*nil\b/.test(after) || /\bnil\s*[!=]=\s*$/.test(before)) return true
    // Brackets behind a name are those of a call.
    const open = /(?:(?<![\w`)\]>?!])|(?<=\b(?:if|guard|while|return)))\(\s*$/.exec(before), close = /^\s*\)/.exec(after)
    if (!open || !close) return false
    start -= open[0].length
    end += close[0].length
  }
}

const withoutBrackets = (code: string): string => {
  for (let before = ''; before !== code;) { before = code; code = code.replace(/\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\}/g, '') }
  return code
}

/** What to add to a protocol's head, and where, so that only classes conform to it. */
export function classBound(head: string): { at: number, text: string } | undefined {
  const place = /\bprotocol\s+\w+\s*(:?)([^{]*)/.exec(head)
  if (!place || /\b(?:AnyObject|class)\b/.test(place[2]!)) return
  return { at: place.index + place[0].length - place[2]!.length, text: place[1] ? ' AnyObject,' : ': AnyObject ' }
}
