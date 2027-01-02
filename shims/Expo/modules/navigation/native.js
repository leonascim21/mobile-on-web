// What react-native-navigation leaves to iOS: which screens there are, how each command changes them, and what the app hears of
// that. Nothing here draws: `draw` does, which then says with `appeared` and `disappeared` what has come to rest.

/** What is a value of its own, though it is an object: a colour, a picture, a component. */
const isWhole = value => ['dynamic', 'semantic', 'uri', 'system', 'componentId'].some(name => name in value)
const isMap = value => typeof value === 'object' && value !== null && !Array.isArray(value) && !isWhole(value)
/** Options over others. What is null says nothing, and lists take each other's place. */
export function merge(under, over) {
  if (!isMap(under) || !isMap(over)) return over
  const all = { ...under }
  for (const [name, value] of Object.entries(over)) if (value != null) all[name] = merge(all[name], value)
  return all
}

const sides = { SideMenuLeft: 'left', SideMenuRight: 'right', SideMenuCenter: 'center' }
let made = 0
/** One layout: a screen, or what holds others. An app may use an id again, `key` is only ever that of one. */
class Node {
  constructor({ id, type, data = {}, children = [] }, parent) {
    Object.assign(this, { key: `layout-${++made}`, id, type, parent, name: data.name, options: data.options ?? {}, children: [], index: 0, open: undefined, shown: undefined, waits: [], way: undefined })
    this.children = children.map(child => new Node(child, this))
  }
  side(name) { return this.children.find(({ type }) => sides[type] === name) }
  /** The one that is seen of what it holds. */
  get front() {
    if (this.type === 'Stack') return this.children.at(-1)
    if (this.type === 'SideMenuRoot') return this.side(this.open ?? 'center')
    return this.children[this.index]
  }
  up(type) { let one = this; while (one && one.type !== type) one = one.parent; return one }
  get top() { let one = this; while (one.parent) one = one.parent; return one }
  /** Where a screen goes that is pushed from here. */
  get stack() {
    const own = this.up('Stack')
    if (own) return own
    let one = this
    while (one && one.type !== 'Stack') one = one.front
    return one
  }
  find(id) {
    if (this.id === id) return this
    for (const child of this.children) { const found = child.find(id); if (found) return found }
    return undefined
  }
}

const kinds = {
  default: 'pageSheet', automatic: 'pageSheet', pageSheet: 'pageSheet', formSheet: 'pageSheet', popover: 'pageSheet', fullScreen: 'fullScreenModal', currentContext: 'fullScreenModal', overFullScreen: 'transparentModal', overCurrentContext: 'transparentModal',
}
const turns = { crossDissolve: 'fade' }

/** How an app wants a screen to come or go. Of its own animations there is what they are mostly made of. */
export function wayOf(animation, isOff = false) {
  const { enabled } = animation ?? {}
  if (enabled === false || (isOff && enabled !== true)) return { animation: 'none' }
  const parts = [animation?.content?.enter, animation?.content?.exit, animation?.enter, animation?.exit, animation].filter(Boolean)
  const own = parts.find(({ alpha, translationX, translationY, x, y }) => alpha || translationX || translationY || x || y)
  if (!own) return { animation: 'default' }
  const main = own.translationX ?? own.x ?? own.translationY ?? own.y ?? own.alpha
  return { animation: own.translationX || own.x ? 'default' : own.translationY || own.y ? 'slide_from_bottom' : 'fade', duration: main.duration }
}

const fail = (code, message) => { throw Object.assign(new Error(message), { code }) }

export class Native {
  /** `later(work)` does something after what is done now, in order. */
  constructor({ emit, later = work => setTimeout(work) }) {
    Object.assign(this, { emit, later, draw: () => {}, root: undefined, modals: [], overlays: [], defaults: {}, shownModals: [], closing: new Set(), isReady: new Set(), known: new Map(), willed: new Set(), left: [], isWaiting: false })
  }

  find(id) { for (const one of [this.root, ...this.modals, ...this.overlays]) { const found = one?.find(id); if (found) return found } return undefined }

  /** All that is said of a layout: what is deeper in comes before what is around it, and that before the defaults. */
  resolved(node) {
    const all = []
    for (let one = node; one; one = one.parent) all.unshift(one.options)
    for (let one = node.front; one; one = one.front) all.push(one.options)
    return all.reduce((under, over) => merge(under, over), this.defaults)
  }

  // What is seen

  /** The screens that are seen in a layout, or will be once everything has come to rest. */
  leaves(node, isNow) {
    if (!node) return []
    if (node.type === 'Component') return [node]
    if (node.type === 'SideMenuRoot') {
      const open = isNow ? node.shown : node.open
      return ['center', open].flatMap(name => (name ? this.leaves(node.side(name), isNow) : []))
    }
    return this.leaves(isNow && node.type === 'Stack' ? node.shown : node.front, isNow)
  }
  /** Whether nothing around it has another one in front, as a tab that isn't selected. */
  isOpen(node) {
    for (let one = node; one.parent; one = one.parent) if (!/^(?:Stack|SideMenuCenter)$/.test(one.parent.type) && one.type !== 'SideMenuCenter' && one.parent.front !== one) return false
    return true
  }
  windows(isNow) {
    let all = this.root ? [this.root] : []
    for (const modal of isNow ? this.shownModals : this.modals) all = modal.kind === 'fullScreenModal' ? [modal] : [...all, modal]
    return all
  }
  /** Components by their ids: the screens, and those an app has in their bars. */
  seen(isNow) {
    const all = new Map(), add = (component, type) => { if (component?.componentId) all.set(component.componentId, { name: component.name, type }) }
    for (const window of [...this.windows(isNow), ...this.overlays]) {
      for (const leaf of this.leaves(window, isNow)) {
        all.set(leaf.id, { name: leaf.name, type: 'Component', key: leaf.key })
        if (!leaf.up('Stack')) continue
        const { title, background, leftButtons = [], rightButtons = [] } = this.resolved(leaf).topBar ?? {}
        add(title?.component, 'TopBarTitle')
        add(background?.component, 'TopBarBackground')
        for (const button of [...[leftButtons].flat(), ...[rightButtons].flat()]) add(button?.component, 'TopBarButton')
      }
    }
    return all
  }
  say(event, [componentId, { name, type }]) { this.emit(`RNN.${event}`, { componentId, componentName: name, componentType: type }) }
  will(all) { for (const one of all) if (!this.known.has(one[0]) && !this.willed.has(one[0]) && this.isReady.has(one[0])) { this.willed.add(one[0]); this.say('ComponentWillAppear', one) } }

  /** Tells the app what came and went, once everything that changes at the same time has. */
  touch() {
    if (this.isWaiting) return
    this.isWaiting = true
    this.later(() => {
      this.isWaiting = false
      const now = new Map([...this.seen(true)].filter(([id]) => this.isReady.has(id)))
      this.will(this.seen(false))
      for (const one of [...this.known].reverse()) if (!now.has(one[0]) || now.get(one[0]).key !== one[1].key) { this.known.delete(one[0]); this.say('ComponentDidDisappear', one) }
      this.will(now)
      for (const one of now) if (!this.known.has(one[0])) { this.known.set(...one); this.willed.delete(one[0]); this.say('ComponentDidAppear', one) }
      for (const [stack, screen] of this.left.splice(0)) if (!stack.children.includes(screen)) this.emit('RNN.ScreenPopped', { componentId: screen.id })
    })
  }
  /** A component is drawn, or isn't any more. */
  ready(id, is = true) { if (is) this.isReady.add(id); else { this.isReady.delete(id); this.willed.delete(id) } this.touch() }

  /** A screen of a stack is at rest in front. */
  appeared(stack, screen) {
    const before = stack.shown
    stack.shown = screen
    screen.way = undefined
    if (before && before !== screen) this.left.push([stack, before])
    this.touch()
    const at = stack.waits.findLastIndex(({ target }) => target === screen)
    for (const { done } of stack.waits.splice(0, at + 1)) done()
  }
  /** One comes in sight, though it may not stay: a finger can still take it back. */
  coming(screen, isSure = this.isOpen(screen)) { if (isSure) this.later(() => this.will(this.leaves(screen, true).map(({ id, name }) => [id, { name, type: 'Component' }]))) }
  cameBack(screen) { for (const { id } of this.leaves(screen, true)) this.willed.delete(id) }
  modalAppeared(modal) { if (!this.shownModals.includes(modal)) this.shownModals.push(modal); this.touch(); for (const { done } of modal.waits.splice(0)) done() }
  modalDisappeared(modal) {
    this.shownModals = this.shownModals.filter(one => one !== modal)
    this.touch()
    for (const { done } of modal.waits.splice(0)) done()
    if (this.closing.delete(modal)) modal.gone()
  }

  // What the app asks for

  /** Does a command once what was asked before is done, and answers when what it moved has come to rest. */
  run(commandName, commandId, work) {
    this.isAsked = true
    return new Promise((resolve, reject) => this.later(() => {
      const done = value => this.later(() => { this.emit('RNN.CommandCompleted', { commandId, commandName, completionTime: Date.now() }); resolve(value) })
      try { work(done) } catch (error) { reject(error) }
    }))
  }
  rest(stack, done) {
    const target = stack.children.at(-1)
    // Nobody waits for what isn't drawn, as in a tab that wasn't opened yet.
    if (!stack.isDrawn || stack.shown === target) done()
    else stack.waits.push({ target, done })
  }
  /** What is asked for once rather than kept: the tab and the side menu to open. */
  once(node, options) {
    const { bottomTabs, sideMenu } = options, { currentTabIndex: index, currentTabId: id, ...others } = bottomTabs ?? {}, kept = { ...options }
    if (index != null || id != null) {
      const tabs = node.up('BottomTabs'), at = id != null ? tabs?.children.findIndex(child => child.find(id)) : index
      if (tabs?.children[at]) tabs.index = at
      kept.bottomTabs = others
    }
    for (const side of ['left', 'right']) {
      const visible = sideMenu?.[side]?.visible
      if (visible == null) continue
      const menu = node.up('SideMenuRoot')
      if (menu?.side(side)) menu.open = visible ? side : menu.open === side ? undefined : menu.open
      kept.sideMenu = { ...kept.sideMenu, [side]: { ...sideMenu[side], visible: undefined } }
    }
    return kept
  }
  enter(node) {
    node.options = this.once(node, node.options)
    for (const child of node.children) this.enter(child)
    return node
  }

  commands() {
    const all = {
      setRoot: ({ root }) => done => {
        const old = [this.root, ...this.modals].filter(Boolean), node = this.enter(new Node(root)), { enter, alpha = enter?.alpha } = this.resolved(node).animations?.setRoot ?? {}
        const settle = one => { for (const { done } of one.waits.splice(0)) done(); for (const child of one.children) settle(child) }
        this.fading = this.root && alpha?.duration > 0 ? { node: this.root, duration: alpha.duration } : undefined
        Object.assign(this, { root: node, modals: [], shownModals: [], left: [] })
        this.draw()
        old.forEach(settle)
        // One that was on its way out went with the rest, and nobody sees it go any more.
        for (const one of this.closing) this.modalDisappeared(one)
        this.touch()
        done(node.id)
      },
      push: (id, layout) => done => {
        const stack = this.find(id)?.stack
        if (!stack) fail('1012', `Push component failed - componentId '${id}' not found`)
        const node = this.enter(new Node(layout, stack))
        node.way = wayOf(this.resolved(node).animations?.push)
        stack.children.push(node)
        this.draw()
        this.rest(stack, () => done(node.id))
      },
      pop: (id, options) => done => {
        const node = this.find(id) ?? fail('1012', `Popping component failed - componentId '${id}' not found`), stack = node.stack
        node.options = merge(node.options, options ?? {})
        if (!(stack?.children.length > 1)) fail('1012', 'popping component failed')
        this.take(stack, stack.children.length - 1)
        this.rest(stack, () => done(id))
      },
      popTo: (id, options) => done => {
        const node = this.find(id) ?? fail('1012', `PopTo component failed - componentId '${id}' not found`), stack = node.parent?.up('Stack')
        if (!stack?.children.includes(node)) fail('1011', 'component not found in stack')
        this.take(stack, stack.children.indexOf(node) + 1, options)
        this.rest(stack, () => done(id))
      },
      popToRoot: (id, options) => done => {
        const { stack } = this.find(id) ?? fail('1012', `PopToRoot component failed - componentId '${id}' not found`)
        if (!stack) fail('1012', `PopToRoot component failed - componentId '${id}' not found`)
        this.take(stack, 1, options)
        this.rest(stack, () => done(id))
      },
      setStackRoot: (id, layouts) => done => {
        const stack = this.find(id)?.stack
        if (!stack) fail('1012', `SetStackRoot component failed - componentId '${id}' not found`)
        stack.children = [layouts].flat().map(layout => new Node(layout, stack))
        for (const child of stack.children) this.enter(child)
        const top = stack.front
        top.way = wayOf(this.resolved(top).animations?.setStackRoot, true)
        this.draw()
        this.rest(stack, () => done(top.id))
      },
      showModal: layout => done => {
        const node = this.enter(new Node(layout)), { modalPresentationStyle: style = 'default', modalTransitionStyle: turn, animations } = this.resolved(node)
        node.kind = kinds[style] ?? 'fullScreenModal'
        node.way = wayOf(animations?.showModal)
        if (node.way.animation === 'default' && turns[turn]) node.way = { animation: turns[turn] }
        node.waits.push({ done: () => done(node.id) })
        this.modals.push(node)
        this.draw()
      },
      dismissModal: (id, options) => done => {
        const node = this.find(id)?.top
        if (!this.modals.includes(node)) fail('1013', `component with id: '${id}' is not a modal`)
        node.options = merge(node.options, options ?? {})
        this.close([node], () => { this.emit('RNN.ModalDismissed', { componentId: node.id, componentName: node.name, modalsDismissed: 1 }); done(node.id) })
      },
      dismissAllModals: options => done => {
        const all = this.modals, last = all.at(-1)
        if (!last) return done()
        last.options = merge(last.options, options ?? {})
        return this.close(all, () => { this.emit('RNN.ModalDismissed', { componentId: last.id, componentName: last.name, modalsDismissed: all.length }); done() })
      },
      showOverlay: layout => done => {
        const node = this.enter(new Node(layout))
        this.overlays = [...this.overlays, node]
        this.draw()
        this.touch()
        done(node.id)
      },
      dismissOverlay: id => done => {
        const node = this.find(id)?.top
        if (!this.overlays.includes(node)) fail('1010', 'ComponentId not found')
        this.overlays = this.overlays.filter(one => one !== node)
        this.draw()
        this.touch()
        done()
      },
      dismissAllOverlays: () => done => {
        this.overlays = []
        this.draw()
        this.touch()
        done()
      },
      // How an app was started, for which there is nothing here.
      getLaunchArgs: () => done => done([]),
    }
    return {
      ...Object.fromEntries(Object.entries(all).map(([name, work]) => [name, (commandId, ...args) => this.run(name, commandId, work(...args))])),
      setDefaultOptions: options => { this.later(() => { this.defaults = options ?? {}; this.draw(); this.touch() }) },
      mergeOptions: (id, options) => {
        this.later(() => {
          const node = this.find(id)
          if (!node) return
          node.options = merge(node.options, this.once(node, options))
          this.draw()
          this.touch()
        })
      },
    }
  }

  /** Leaves a stack with its first screens. */
  take(stack, count, options) {
    const top = stack.front, left = stack.children.slice(0, count)
    if (left.length === stack.children.length) return
    if (options) top.options = merge(top.options, options)
    top.way = wayOf(this.resolved(top).animations?.pop)
    // The one that goes has to know how before it does.
    this.draw()
    stack.children = left
    this.draw()
  }
  close(all, done) {
    const last = all.at(-1)
    last.way = wayOf(this.resolved(last).animations?.dismissModal)
    if (last.way.animation === 'default' && turns[this.resolved(last).modalTransitionStyle]) last.way = { animation: 'fade' }
    last.gone = done
    this.closing.add(last)
    this.draw()
    this.modals = this.modals.filter(one => !all.includes(one))
    this.draw()
  }

  // What the visitor does

  pressed(screen, buttonId) { this.emit('RNN.NavigationButtonPressed', { componentId: screen.id, buttonId }) }
  /** The button back. It is the app that goes back if it says so. */
  back(stack) {
    const top = stack.front, { popStackOnPress, id = 'RNN.back' } = this.resolved(top).topBar?.backButton ?? {}
    if (popStackOnPress === false) this.pressed(top, id)
    else if (stack.children.length > 1 && stack.shown === top) this.take(stack, stack.children.length - 1)
  }
  /** A swipe took screens away, or a second tap on their tab. */
  swiped(stack, top, count) {
    const { navigationButtonEventOnSwipeBack: tells, topBar } = this.resolved(top)
    stack.children = stack.children.slice(0, -count)
    if (tells) this.pressed(top, topBar?.backButton?.id ?? 'RNN.back')
    this.draw()
    this.touch()
  }
  swipedAway(modal) {
    this.modals = this.modals.filter(one => one !== modal)
    this.emit('RNN.ModalDismissed', { componentId: modal.id, componentName: modal.name, modalsDismissed: 1 })
    this.draw()
    this.touch()
  }
  tabPressed(tabs, tab) {
    const index = tabs.children.indexOf(tab), before = tabs.index, { selectTabOnPress, popToRoot } = this.resolved(tab).bottomTab ?? {}
    this.emit('RNN.BottomTabPressed', { tabIndex: index })
    if (selectTabOnPress === false) return
    tabs.index = index
    if (popToRoot && tab.stack) this.take(tab.stack, 1)
    this.emit('RNN.BottomTabSelected', { selectedTabIndex: index, unselectedTabIndex: before })
    this.draw()
    this.touch()
  }
  opened(menu, side) { menu.open = side; this.draw(); this.touch() }
  slid(menu) { menu.shown = menu.open; this.touch() }
}
