import { describe, expect, it } from 'vitest'
// @ts-expect-error Plain JavaScript
import { merge, Native, wayOf } from '../shims/Expo/modules/navigation/native.js'

const screen = (id: string, options = {}, children: unknown[] = []) => ({ id, type: 'Component', data: { name: id.toUpperCase(), options }, children })
const stack = (id: string, children: unknown[], options = {}) => ({ id, type: 'Stack', data: { options }, children })
/** What is done one after the other has as many turns here, so that it doesn't matter how busy the computer is. */
const rest = async () => { for (let turn = 0; turn < 10; turn++) await new Promise(done => setTimeout(done)) }

/** One whose screens are there at once, as without animations. */
function start() {
  const events: string[] = [], native = new Native({ emit: (name: string, body: any) => events.push([name.slice(4), body.componentId ?? body.commandName ?? '', body.buttonId, body.modalsDismissed, body.selectedTabIndex].filter(part => part !== undefined && part !== '').join(' ')) })
  const known = new Set<string>()
  const draw = (node: any) => {
    if (!node) return
    if (node.type === 'Component' && !known.has(node.key)) { known.add(node.key); native.ready(node.id) }
    for (const child of node.children) draw(child)
    if (node.type === 'Stack') { node.isDrawn = true; if (node.shown !== node.front) native.appeared(node, node.front) }
    if (node.type === 'SideMenuRoot' && node.shown !== node.open) native.slid(node)
  }
  native.draw = () => {
    for (const one of [native.root, ...native.modals, ...native.overlays]) draw(one)
    for (const modal of native.modals) if (!native.shownModals.includes(modal)) native.modalAppeared(modal)
    for (const modal of native.shownModals) if (!native.modals.includes(modal)) native.modalDisappeared(modal)
  }
  const commands = native.commands(), ask = (name: string, ...args: unknown[]) => commands[name]('1', ...args)
  // Long enough for a busy computer as well.
  const during = async (work: () => unknown) => { await rest(); events.length = 0; await work(); await rest(); return [...events] }
  return { native, commands, ask, events, during }
}

describe('options of react-native-navigation', () => {
  it('go over others one by one, and lists take each other’s place', () => {
    expect(merge({ topBar: { title: { text: 'a', color: 1 }, rightButtons: [{ id: 'x' }] } }, { topBar: { title: { text: 'b', color: null }, rightButtons: [] } })).toEqual({ topBar: { title: { text: 'b', color: 1 }, rightButtons: [] } })
  })
  it('don’t mix two colours, pictures or components', () => {
    expect(merge({ color: { dynamic: { light: 1, dark: 2 } } }, { color: { semantic: 'label' } })).toEqual({ color: { semantic: 'label' } })
    expect(merge({ icon: { uri: 'a', width: 3 } }, { icon: { uri: 'b' } })).toEqual({ icon: { uri: 'b' } })
  })
  it('come from the screen first, then from what it is in, then from the defaults', async () => {
    const { native, commands, ask } = start()
    commands.setDefaultOptions({ topBar: { visible: false, animate: false, title: { text: 'default', color: 1, fontSize: 9 } } })
    await ask('setRoot', { root: stack('s', [screen('a', { topBar: { title: { text: 'own' } } })], { topBar: { title: { text: 'stack', color: 2 } } }) })
    expect(native.resolved(native.find('a')).topBar).toEqual({ visible: false, animate: false, title: { text: 'own', color: 2, fontSize: 9 } })
    expect(native.resolved(native.find('s')).topBar.title.text).toBe('own')
    commands.mergeOptions('a', { topBar: { title: { color: 3 } } })
    await rest()
    expect(native.resolved(native.find('a')).topBar.title).toEqual({ text: 'own', color: 3, fontSize: 9 })
  })
  it('say how a screen moves', () => {
    expect(wayOf({ enabled: false })).toEqual({ animation: 'none' })
    expect(wayOf(undefined)).toEqual({ animation: 'default' })
    expect(wayOf({ content: { enter: { alpha: { from: 0, to: 1, duration: 200 } } } })).toEqual({ animation: 'fade', duration: 200 })
    expect(wayOf({ content: { enter: { translationY: { duration: 300 } } } }).animation).toBe('slide_from_bottom')
    expect(wayOf({}, true).animation).toBe('none')
  })
})

describe('commands of react-native-navigation', () => {
  it('push and pop, and tell what comes and goes', async () => {
    const { ask, during } = start()
    expect(await during(() => ask('setRoot', { root: stack('s', [screen('a')]) }))).toEqual(['ComponentWillAppear a', 'ComponentDidAppear a', 'CommandCompleted setRoot'])
    expect(await during(async () => expect(await ask('push', 'a', screen('b'))).toBe('b'))).toEqual(['ComponentWillAppear b', 'ComponentDidDisappear a', 'ComponentDidAppear b', 'CommandCompleted push'])
    expect(await during(() => ask('pop', 'b'))).toEqual(['ComponentWillAppear a', 'ComponentDidDisappear b', 'ComponentDidAppear a', 'ScreenPopped b', 'CommandCompleted pop'])
  })
  it('fail as iOS has them fail', async () => {
    const { ask } = start()
    await ask('setRoot', { root: stack('s', [screen('a')]) })
    await expect(ask('pop', 'a')).rejects.toMatchObject({ code: '1012' })
    await expect(ask('pop', 'x')).rejects.toMatchObject({ code: '1012', message: "Popping component failed - componentId 'x' not found" })
    await expect(ask('dismissModal', 'a')).rejects.toMatchObject({ code: '1013' })
    await expect(ask('dismissOverlay', 'x')).rejects.toMatchObject({ code: '1010' })
  })
  it('only hide what is below a modal that covers it', async () => {
    const { ask, during } = start()
    await ask('setRoot', { root: stack('s', [screen('a')]) })
    expect(await during(() => ask('showModal', screen('m')))).not.toContain('ComponentDidDisappear a')
    expect(await during(() => ask('showModal', screen('f', { modalPresentationStyle: 'fullScreen' })))).toContain('ComponentDidDisappear a')
    const end = await during(() => ask('dismissAllModals'))
    expect(end).toContain('ModalDismissed f 2')
    expect(end).toContain('ComponentDidAppear a')
  })
  it('answer for a modal that is still on its way out when everything else is replaced', async () => {
    const { native, ask, during } = start()
    await ask('setRoot', { root: stack('s', [screen('a')]) })
    await ask('showModal', screen('m'))
    native.draw = () => {}
    const closed = ask('dismissModal', 'm')
    expect(await during(() => ask('setRoot', { root: stack('t', [screen('b')]) }))).toContain('ModalDismissed m 1')
    expect(await closed).toBe('m')
  })
  it('open a tab once, and say nothing of a tab that the app opens', async () => {
    const { native, commands, ask, during } = start()
    await ask('setRoot', { root: { id: 't', type: 'BottomTabs', data: { options: { bottomTabs: { currentTabIndex: 1 } } }, children: [stack('s1', [screen('a')]), stack('s2', [screen('b')])] } })
    expect(native.find('t').index).toBe(1)
    expect(native.find('t').options.bottomTabs).toEqual({})
    expect(await during(() => commands.mergeOptions('b', { bottomTabs: { currentTabId: 's1' } }))).toEqual(['ComponentWillAppear a', 'ComponentDidDisappear b', 'ComponentDidAppear a'])
    expect(await during(() => native.tabPressed(native.find('t'), native.find('s2')))).toContain('BottomTabSelected 1')
  })
  it('open a side menu from anywhere in it', async () => {
    const { native, commands, ask, during } = start(), part = (type: string, child: unknown) => ({ id: type, type, data: {}, children: [child] })
    await ask('setRoot', { root: { id: 'm', type: 'SideMenuRoot', data: {}, children: [part('SideMenuLeft', screen('l')), part('SideMenuCenter', stack('s', [screen('a')]))] } })
    expect(await during(() => commands.mergeOptions('a', { sideMenu: { left: { visible: true } } }))).toEqual(['ComponentWillAppear l', 'ComponentDidAppear l'])
    expect(native.find('m').open).toBe('left')
    expect(await during(() => commands.mergeOptions('l', { sideMenu: { left: { visible: false } } }))).toEqual(['ComponentDidDisappear l'])
  })
  it('leave the button back to an app that wants it', async () => {
    const { native, ask, during } = start()
    await ask('setRoot', { root: stack('s', [screen('a'), screen('b', { topBar: { backButton: { popStackOnPress: false } } })]) })
    expect(await during(() => native.back(native.find('s')))).toEqual(['NavigationButtonPressed b RNN.back'])
    native.find('b').options = {}
    expect(await during(() => native.back(native.find('s')))).toContain('ScreenPopped b')
  })
})
