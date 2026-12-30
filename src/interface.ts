import { type Element, readXML } from './xml.ts'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
type Fields = { [key: string]: Json }

/** What a storyboard or xib uses of a class of the project. */
export interface Used { outlets: Set<string>, actions: Set<string>, attributes: Set<string>, makers: Set<string> }
export interface InterfaceNames {
  /** By the class's full name, as in `App.Card`. */
  classes: Map<string, Used>
  /** Actions that go to whoever has them: those of First Responder and of an exit. */
  anyone: Set<string>
  /** All attributes and actions, for what the project adds to UIKit's own classes. */
  attributes: Set<string>
  actions: Set<string>
}
export interface Interface { json: string, names: InterfaceNames, /** What the demo shows without, for the report. */ unsupported: string[] }

/** The full name of a class of the project, by what Xcode calls it and its module. Undefined if it isn't in the project's Swift. */
export type ClassNamed = (name: string, module: string | undefined) => string | undefined

/** `Main.storyboard` is `Main.storyboardc` in the page, and `Card.xib` is `Card.nib`, as in an iPhone's app. */
export const builtName = (file: string) => file.replace(/\.storyboard$/, '.storyboardc').replace(/\.xib$/, '.nib')
export const isInterface = (file: string) => /\.(?:storyboard|xib)$/.test(file)

/** A storyboard or xib for an iPhone, or why it can't be read. Undefined for a launch screen that the app doesn't use itself: a demo has its own. */
export function openInterface(xml: string, file: string, isUsed = false): Element | string | undefined {
  let root: Element
  try {
    root = readXML(xml, file)
  } catch (error) {
    return (error as Error).message.replace(/^.*?:(?=\d+: )/, 'line ')
  }
  const kind = root.attributes.get('targetRuntime') ?? ''
  if (root.name === 'archive') return 'it is in the format of Xcode 4. Open it in Xcode once, so that it writes the file again'
  if (root.name !== 'document') return 'it is no storyboard or xib'
  if (root.attributes.get('launchScreen') === 'YES' && !isUsed) return undefined
  return /^iOS\.CocoaTouch/.test(kind) ? root : 'it isn’t for an iPhone'
}

/** Words for Xcode alone. */
const noise = new Set(['id', 'key', 'customClass', 'customModule', 'customModuleProvider', 'sceneMemberID', 'storyboardIdentifier', 'useStoryboardIdentifierAsRestorationIdentifier', 'misplaced', 'ambiguous',
  'verifyAmbiguity', 'userLabel', 'placeholderIntrinsicWidth', 'placeholderIntrinsicHeight', 'propertyAccessControl', 'simulatedAppContext', 'toolTip', 'catalog', 'tableViewCell', 'colorLabel'])
const skipped = new Set(['nil', 'animations', 'frame', 'value', 'designables', 'inferredMetricsTieBreakers', 'wkPreferences', 'point', 'resources', 'gestureRecognizers'])

const views = `view label button imageView textField textView switch slider segmentedControl stepper progressView activityIndicatorView pageControl datePicker pickerView searchBar scrollView tableView tableViewCell
  tableViewCellContentView tableViewHeaderFooterView collectionView collectionViewCell collectionViewCellContentView collectionReusableView stackView containerView visualEffectView toolbar navigationBar tabBar webView wkWebView
  mapView sceneKitView skView mtkView refreshControl colorWell calendarView`
const known = new Set(`${views} viewController tableViewController collectionViewController navigationController tabBarController splitViewController pageViewController avPlayerViewController hostingController
  viewControllerPlaceholder placeholder exit customObject navigationItem barButtonItem tabBarItem collectionViewFlowLayout collectionViewLayout tableViewSection segment state buttonConfiguration
  wkWebViewConfiguration navigationBarAppearance tabBarAppearance toolbarAppearance barButtonItemAppearance barButtonItemStateAppearance tabBarItemAppearance tabBarItemStateAppearance
  tapGestureRecognizer panGestureRecognizer pinchGestureRecognizer rotationGestureRecognizer swipeGestureRecognizer pongPressGestureRecognizer screenEdgePanGestureRecognizer hoverGestureRecognizer`.split(/\s+/))
const isController = (name: string) => /Controller(?:Placeholder)?$/.test(name)

const number = (text: string | undefined, usual = 0) => { const found = Number(text ?? usual); return Number.isFinite(found) ? found : usual }
const numbers = (element: Element, ...names: string[]) => names.map(name => number(element.attributes.get(name)))
const yes = (element: Element) => [...element.attributes].filter(([, value]) => value === 'YES').map(([name]) => name)
/** `1/3` and `16:9` are ratios. */
const ratio = (text: string) => { const [a, b] = text.split(/[:/]/); return b === undefined ? number(a, 1) : number(a) / (number(b) || 1) }

/** The fields that have something in them, in this order. */
function filled(fields: { [key: string]: Json | undefined }): Fields {
  return Object.fromEntries(Object.entries(fields).filter((one): one is [string, Json] => {
    const value = one[1]
    return value !== undefined && !(Array.isArray(value) && !value.length) && !(value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length)
  }))
}

const textOf = (element: Element) => element.attributes.get('base64-UTF8') === 'YES' ? Buffer.from(element.text, 'base64').toString() : element.text

/**
 * What the browser's UIKit makes a storyboard or a xib from: its objects as JSON, with the words Xcode writes. The same file
 * always gives the same text.
 */
export function compileInterface(xml: string, file: string, classNamed: ClassNamed, setup: string[] = [], isUsed = false): Interface | string | undefined {
  const root = openInterface(xml, file, isUsed)
  if (!root || typeof root === 'string') return root
  const names: InterfaceNames = { classes: new Map(), anyone: new Set(), attributes: new Set(), actions: new Set() }
  const strange = new Map<string, number>(), lost = new Set<string>()

  // What an element with an id is, for connections from elsewhere in the file.
  const objects = new Map<string, Element>(), gone = new Set<string>()
  const visit = (element: Element) => {
    const id = element.attributes.get('id')
    if (id) element.name === 'constraint' && element.attributes.get('placeholder') === 'YES' ? gone.add(id) : objects.set(id, element)
    element.children.forEach(visit)
  }
  visit(root)
  const pictures = new Set<string>(), colors = new Map<string, number[]>()

  const classOf = (element: Element): string | undefined => {
    const name = element.attributes.get('customClass')
    if (!name || element.attributes.get('placeholderIdentifier') === 'IBFirstResponder') return undefined
    const module = element.attributes.get('customModuleProvider') === 'target' ? undefined : element.attributes.get('customModule')
    return classNamed(name, module) ?? name
  }
  const usedOf = (element: Element | undefined): Used | undefined => {
    const name = element && classOf(element)
    if (!name?.includes('.')) return undefined
    if (!names.classes.has(name)) names.classes.set(name, { outlets: new Set(), actions: new Set(), attributes: new Set(), makers: new Set() })
    return names.classes.get(name)
  }

  const partsOf = (color: Element): number[] | undefined => {
    const has = (name: string) => color.attributes.has(name), [alpha] = [number(color.attributes.get('alpha'), 1)]
    if (has('red')) return [...numbers(color, 'red', 'green', 'blue'), alpha]
    if (has('white')) { const [white] = numbers(color, 'white'); return [white!, white!, white!, alpha] }
    if (!has('cyan')) return undefined
    const [cyan, magenta, yellow, black] = numbers(color, 'cyan', 'magenta', 'yellow', 'black') as [number, number, number, number]
    return [...[cyan, magenta, yellow].map(one => (1 - one) * (1 - black)), alpha]
  }
  const color = (element: Element): Fields | undefined => {
    const get = (name: string) => element.attributes.get(name), own = partsOf(element)
    const system = get('systemColor') ?? get('xcode11CocoaTouchSystemColor') ?? get('cocoaTouchSystemColor') ?? (get('catalog') === 'System' ? get('name') : undefined), named = get('name')
    if (system) return filled({ systemColor: system, or: own ?? colors.get(system) })
    if (named) return filled({ namedColor: named, or: own ?? colors.get(named) })
    return own && filled({ color: own, space: get('customColorSpace') === 'displayP3' ? 'displayP3' : undefined })
  }
  const font = (element: Element): Fields => {
    const get = (name: string) => element.attributes.get(name), type = get('type') ?? (get('metaFont') ? 'system' : undefined), size = number(get('pointSize') ?? get('size'), 17)
    if (get('style')) return { style: get('style')! }
    if (!type && get('name')) return filled({ fontName: get('name'), family: get('family'), size })
    return filled({ font: 'system', size, weight: get('weight') ?? (type === 'boldSystem' ? 'bold' : undefined), italic: type === 'italicSystem' || undefined, design: get('design') })
  }
  const image = (name: string, isSystem: boolean, more: Fields = {}): Fields => filled({ image: name, system: isSystem || pictures.has(name) || undefined, ...more })
  const paragraph = (element: Element): Fields => Object.fromEntries([...element.attributes].filter(([name]) => name !== 'key').map(([name, value]) => [name, value !== '' && Number.isFinite(Number(value)) ? Number(value) : value]))
  const attributed = (element: Element): Fields => ({
    attributed: element.children.flatMap(one => one.name === 'fragments' ? one.children : [one]).filter(one => one.name === 'fragment').map(one => {
      const inside = one.children.find(child => child.name === 'attributes')?.children ?? []
      const has = (key: string) => inside.find(child => child.attributes.get('key') === key && child.name !== 'nil')
      const as = (key: string, read: (element: Element) => Json | undefined) => { const found = has(key); return found && read(found) }
      const value = (child: Element) => number(child.attributes.get('value'))
      const words = one.children.find(child => /^(?:mutableS|s)tring$/.test(child.name) && child.attributes.get('key') === 'content')
      return {
        text: words ? textOf(words) : one.attributes.get('content') ?? '',
        ...filled({
          font: as('NSFont', font), color: as('NSColor', color), background: as('NSBackgroundColor', color), kern: as('NSKern', value), underline: as('NSUnderline', value), strikethrough: as('NSStrikethrough', value),
          baseline: as('NSBaselineOffset', value), link: as('NSLink', child => child.attributes.get('string') ?? textOf(child)), paragraph: as('NSParagraphStyle', paragraph),
        }),
      }
    }),
  })

  /** A color, a font, a size: what isn't an object of its own. */
  const valueOf = (element: Element): Json | undefined => {
    const get = (name: string) => element.attributes.get(name)
    switch (element.name) {
      case 'color': return color(element)
      case 'fontDescription': case 'font': return font(element)
      case 'imageReference': return get('image') === undefined ? undefined : image(get('image')!, get('catalog') === 'system', filled({ scale: get('symbolScale'), weight: get('symbolWeight'), renderingMode: get('renderingMode') }))
      case 'preferredSymbolConfiguration': return { symbol: filled({ scale: get('scale'), weight: get('weight'), pointSize: get('pointSize') === undefined ? undefined : number(get('pointSize')), style: get('style') ?? get('textStyle') }) }
      case 'rect': return { rect: numbers(element, 'x', 'y', 'width', 'height') }
      case 'size': return { size: numbers(element, 'width', 'height') }
      case 'point': return { point: numbers(element, 'x', 'y') }
      case 'range': return { range: numbers(element, 'location', 'length') }
      case 'inset': return { inset: numbers(element, 'minY', 'minX', 'maxY', 'maxX') }
      case 'edgeInsets': return { inset: numbers(element, 'top', 'left', 'bottom', 'right') }
      case 'directionalEdgeInsets': return { directional: numbers(element, 'top', 'leading', 'bottom', 'trailing') }
      case 'offsetWrapper': return { offset: numbers(element, 'horizontal', 'vertical') }
      case 'attributedString': return attributed(element)
      case 'textAttributes': {
        const inside = (key: string) => element.children.find(one => one.attributes.get('key') === key), text = inside('fontDescription') ?? inside('font'), front = inside('textColor'), shadow = inside('textShadowColor')
        return { textAttributes: filled({ font: text && font(text), color: front && color(front), shadowColor: shadow && color(shadow) }) }
      }
      case 'dataDetectorType': case 'dataDetectorTypes': case 'extendedEdge': case 'audiovisualMediaTypes': return { set: yes(element).filter(one => one !== 'none') }
      case 'date': return { date: number(get('timeIntervalSinceReferenceDate')) }
      case 'locale': return { locale: get('localeIdentifier') ?? '' }
      case 'timeZone': return { timeZone: get('name') ?? '' }
      case 'url': return { url: get('string') ?? '' }
      case 'integer': case 'real': return number(get('value'))
      case 'bool': return get('value') === 'YES'
      case 'string': case 'mutableString': return textOf(element)
      default: return undefined
    }
  }

  /** Puts what an object says of itself in attributes and in small elements where it belongs. */
  const describe = (element: Element) => {
    const at: Fields = {}, values: Fields = {}
    for (const [name, value] of element.attributes) {
      // The name of a picture. `imageView` is the id of one.
      if (/^(?:\w+I|i)mage$/.test(name)) values[name] = image(value, name === 'image' && element.attributes.get('catalog') === 'system')
      else if (!noise.has(name)) at[name] = value
    }
    for (const child of element.children) {
      const key = child.attributes.get('key')
      if (child.name === 'blurEffect' || child.name === 'vibrancyEffect') {
        const blur = child.name === 'blurEffect' ? child : child.children.find(one => one.name === 'blurEffect')
        values.effect = filled({ effect: blur?.attributes.get('style') ?? 'regular', vibrancy: child === blur ? undefined : child.attributes.get('style') ?? 'label' })
      }
      if (child.name === 'scopeButtonTitles') values.scopeButtonTitles = { strings: child.children.map(textOf) }
      if (!key || skipped.has(child.name) && !(child.name === 'point' && key !== 'canvasLocation') || /^(?:freeformSize|frameInset|userComments)$/.test(key) || key === 'frame' && child.name === 'rect') continue
      const value = valueOf(child)
      if (value === undefined) continue
      if (typeof value === 'object') values[key] = value
      else at[key] = typeof value === 'boolean' ? value ? 'YES' : 'NO' : String(value)
    }
    return { at, values }
  }

  const variationsOf = (element: Element): Json[] => element.children.filter(one => one.name === 'variation').map(one => {
    const { at, values } = describe(one), when = one.attributes.get('key') ?? ''
    const mask = (kind: string) => Object.fromEntries(one.children.filter(child => child.name === 'mask').flatMap(child => {
      const ids = child.children.filter(part => part.name === kind).map(part => part.attributes.get('reference') ?? '').filter(id => id && !gone.has(id))
      return ids.length ? [[child.attributes.get('key') ?? '', ids]] : []
    }))
    const constant = element.name === 'constraint' && at.constant !== undefined ? number(String(at.constant)) : undefined
    if (constant !== undefined) delete at.constant
    return filled({ width: /widthClass=(\w+)/.exec(when)?.[1], height: /heightClass=(\w+)/.exec(when)?.[1], at, values, constant, exclude: mask('exclude'), include: mask('include') })
  })

  const constraintsOf = (element: Element, holder: string): Json[] => element.children.filter(one => one.name === 'constraint' && one.attributes.get('placeholder') !== 'YES').map(one => {
    const get = (name: string) => one.attributes.get(name), value = (name: string) => get(name) === undefined ? undefined : number(get(name))
    const custom = classOf(one)
    if (custom) lost.add(`a constraint of the class ${custom}, for which there is a plain one`)
    return filled({
      id: get('id'), first: get('firstItem') ?? holder, firstAttribute: get('firstAttribute'), relation: get('relation'), second: get('secondItem') ?? (get('secondAttribute') ? holder : undefined), secondAttribute: get('secondAttribute'),
      // One with the usual space between two views can leave out how much that is.
      constant: value('constant') ?? (get('symbolic') === 'YES' ? 8 : undefined), multiplier: get('multiplier') === undefined ? undefined : ratio(get('multiplier')!), priority: value('priority'), identifier: get('identifier'),
      class: custom, variations: variationsOf(one),
    })
  })

  const connectionsOf = (element: Element) => {
    const outlets: Json[] = [], collections = new Map<string, string[]>(), actions: Json[] = [], segues: Json[] = [], gestures: string[] = []
    const used = usedOf(element)
    for (const one of element.children.find(child => child.name === 'connections')?.children ?? []) {
      const get = (name: string) => one.attributes.get(name), to = get('destination') ?? '', property = get('property') ?? ''
      if (gone.has(to)) continue
      if (one.name === 'outlet') {
        outlets.push([property, to])
        used?.outlets.add(property)
      } else if (one.name === 'outletCollection') {
        if (property === 'gestureRecognizers' && /GestureRecognizer$/.test(objects.get(to)?.name ?? '')) { gestures.push(to); continue }
        collections.set(property, [...collections.get(property) ?? [], to])
        used?.outlets.add(property)
      } else if (one.name === 'action') {
        const selector = get('selector') ?? '', target = objects.get(to)
        actions.push([selector, to, get('eventType') ?? null])
        names.actions.add(selector)
        if (target?.name === 'exit' || target?.attributes.get('placeholderIdentifier') === 'IBFirstResponder') names.anyone.add(selector)
        else usedOf(target)?.actions.add(selector)
      } else if (one.name === 'segue') {
        const custom = classOf(one), maker = get('destinationCreationSelector')
        if (custom) usedOf(one)
        if (get('unwindAction')) names.anyone.add(get('unwindAction')!)
        // The controller that the segue is in makes the next one.
        if (maker) for (const owner of controllersAround.slice(-1)) usedOf(owner)?.makers.add(maker)
        const arrows = one.children.find(child => child.name === 'popoverArrowDirection')
        segues.push(filled({
          id: get('id'), kind: get('kind'), destination: to, identifier: get('identifier'), class: custom,
          ...Object.fromEntries(['relationship', 'trigger', 'unwindAction', 'destinationCreationSelector', 'modalPresentationStyle', 'modalTransitionStyle', 'animates', 'popoverAnchorView', 'popoverAnchorBarButtonItem'].map(name => [name, get(name)])),
          arrows: arrows && yes(arrows),
        }))
      }
    }
    return { outlets, collections: [...collections].map(([name, ids]): Json => [name, ids]), actions, segues, gestures }
  }

  const runtimeOf = (element: Element): Json[] => {
    const used = usedOf(element)
    return (element.children.find(child => child.name === 'userDefinedRuntimeAttributes')?.children ?? []).map(one => {
      const path = one.attributes.get('keyPath') ?? '', type = one.attributes.get('type') ?? 'string', given = one.attributes.get('value')
      const child = one.children.find(part => part.attributes.get('key') === 'value')
      used?.attributes.add(path)
      names.attributes.add(path)
      if (type === 'nil' || child?.name === 'nil') return [path, type, null]
      const value = child ? valueOf(child) : given === undefined ? undefined : type === 'boolean' ? given === 'YES' : type === 'number' ? number(given) : type === 'image' ? image(given, one.attributes.get('catalog') === 'system') : given
      // An empty text is left out.
      return [path, type, value ?? (/string$/i.test(type) ? '' : null)]
    })
  }

  const accessibilityOf = (element: Element): Fields => {
    const one = element.children.find(child => child.name === 'accessibility')
    if (!one) return {}
    const { at } = describe(one), traits = one.children.find(child => child.name === 'accessibilityTraits')
    return filled({ label: at.label, hint: at.hint, identifier: at.identifier, isElement: at.isElement === undefined ? undefined : at.isElement === 'YES', traits: traits && yes(traits).filter(name => name !== 'none') })
  }

  const controllersAround: Element[] = []
  const lists = new Set(['cells', 'prototypes', 'sections', 'segments', 'items'])
  /** Everything about one object, with those in it. */
  const node = (element: Element, key?: string): Fields => {
    const id = element.attributes.get('id'), isHolder = isController(element.name)
    if (isHolder) controllersAround.push(element)
    if (!known.has(element.name)) strange.set(element.name, (strange.get(element.name) ?? 0) + 1)
    const custom = classOf(element)
    if (custom) usedOf(element)
    if (custom && !custom.includes('.') && !/^(?:UI|NS|WK|MK|SCN|SK|AV|MTK|MTL|AR|CN|PK|GL|CA|PDF|PH|MP|QL|SF)[A-Z]/.test(custom)) lost.add(`the class ${custom}, which isn’t in the project’s Swift: a plain one is in its place`)
    const { at, values } = describe(element), children: Json[] = [], items: Json[] = [], guides: Fields = {}, constraints: Json[] = []
    let frame: Json | undefined, mask: number | undefined, traits: Fields | undefined
    for (const child of element.children) {
      const its = child.attributes.get('key')
      if (child.name === 'rect' && its === 'frame') frame = numbers(child, 'x', 'y', 'width', 'height')
      else if (child.name === 'autoresizingMask') mask = ['flexibleMinX', 'widthSizable', 'flexibleMaxX', 'flexibleMinY', 'heightSizable', 'flexibleMaxY'].reduce((sum, name, index) => sum + (child.attributes.get(name) === 'YES' ? 1 << index : 0), 0)
      else if (child.name === 'subviews') children.push(...child.children.map(one => node(one)))
      else if (child.name === 'constraints') constraints.push(...constraintsOf(child, id ?? ''))
      else if (child.name === 'viewLayoutGuide') guides[its ?? ''] = child.attributes.get('id') ?? ''
      else if (child.name === 'layoutGuides') for (const one of child.children) guides[one.attributes.get('type') ?? ''] = one.attributes.get('id') ?? ''
      else if (child.name === 'textInputTraits') traits = describe(child).at
      else if (lists.has(child.name)) items.push(...child.children.map(one => node(one)))
      else if (child.name === 'state') items.push(node(child, its))
      else if (/^(?:toolbarItems|leftBarButtonItems|rightBarButtonItems)$/.test(child.name)) children.push(...child.children.map(one => node(one, child.name)))
      else if (its && !skipped.has(child.name) && !/^(?:simulated|freeform|modal\w*Simulated)/.test(child.name) && !/^simulated/.test(its) && !/^(?:accessibility|variation|mask)$/.test(child.name) && valueOf(child) === undefined) children.push(node(child, its))
    }
    const { outlets, collections, actions, segues, gestures } = connectionsOf(element)
    const found = filled({
      id, is: element.name, class: custom, key, at, frame, mask, values, children, items, gestures, guides, constraints, outlets, collections, actions, segues, runtime: runtimeOf(element), variations: variationsOf(element),
      accessibility: accessibilityOf(element), traits,
    })
    if (isHolder) controllersAround.pop()
    return found
  }

  for (const one of root.children.find(child => child.name === 'resources')?.children ?? []) {
    const name = one.attributes.get('name') ?? '', inside = one.children.find(child => child.name === 'color')
    if (one.name === 'image' && one.attributes.get('catalog') === 'system') pictures.add(name)
    const parts = inside && partsOf(inside)
    if (parts) colors.set(name, parts)
  }

  const isPlaceholder = (element: Element, kind: string) => element.name === 'placeholder' && element.attributes.get('placeholderIdentifier') === kind
  const all: Fields = { version: 1, ...setup.length ? { setup } : {} }
  const scenes = root.children.find(child => child.name === 'scenes')
  if (scenes) {
    const identifiers: Fields = {}, found: Fields = {}
    for (const scene of scenes.children) {
      const inside = scene.children.find(child => child.name === 'objects')?.children ?? []
      const controller = inside.find(one => one.attributes.get('sceneMemberID') === 'viewController') ?? inside.find(one => isController(one.name)), id = controller?.attributes.get('id')
      if (!controller || !id) continue
      const name = controller.attributes.get('storyboardIdentifier')
      if (name) identifiers[name] = id
      const made = node(controller), exit = inside.find(one => one.name === 'exit')?.attributes.get('id'), first = inside.find(one => isPlaceholder(one, 'IBFirstResponder'))?.attributes.get('id')
      // Segues of the scene's other objects come from its controller as well.
      controllersAround.push(controller)
      found[id] = filled({ controller: made, others: inside.filter(one => one !== controller && one.name !== 'placeholder' && one.name !== 'exit').map(one => node(one)), exit, firstResponder: first })
      controllersAround.pop()
    }
    Object.assign(all, filled({ initial: root.attributes.get('initialViewController'), tint: tintOf(), identifiers }), { scenes: found })
  } else {
    const inside = root.children.find(child => child.name === 'objects')?.children ?? []
    const owner = inside.find(one => isPlaceholder(one, 'IBFilesOwner')), first = inside.find(one => isPlaceholder(one, 'IBFirstResponder'))
    Object.assign(all, filled({ owner: owner?.attributes.get('id'), firstResponder: first?.attributes.get('id') }), { objects: inside.filter(one => one.name !== 'placeholder').map(one => node(one)) })
    const itself = owner && node(owner)
    if (itself && (itself.outlets || itself.collections || itself.runtime)) all.ownerNode = itself
  }
  function tintOf(): Json | undefined {
    const tint = root && typeof root !== 'string' ? root.children.find(child => child.name === 'color' && child.attributes.get('key') === 'tintColor') : undefined
    return tint && color(tint)
  }

  return {
    json: JSON.stringify(all), names,
    unsupported: [...[...strange].sort(([a], [b]) => a < b ? -1 : 1).map(([name, count]) => `${name}${count > 1 ? ` ${count} times` : ''}, which only shows as an empty view`), ...[...lost].sort()],
  }
}
