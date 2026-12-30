import { expect, test } from 'vitest'
import { withDelegatesThatCanBeMade } from '../src/generate/delegates.ts'
import { withOverridesInClasses } from '../src/generate/extensions.ts'
import { withInterface } from '../src/generate/interface.ts'
import { asOnPhone, selectorName } from '../src/generate/source.ts'
import { builtName, compileInterface, type Interface } from '../src/interface.ts'

const inXib = (objects: string, rest = '') => `<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.XIB" version="3.0" targetRuntime="iOS.CocoaTouch" useAutolayout="YES">
<device id="retina6_12" orientation="portrait"/><dependencies><plugIn identifier="x" version="1"/></dependencies>
<objects>${objects}</objects>${rest}</document>`
const inStoryboard = (scenes: string, words = '', rest = '') => `<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" targetRuntime="iOS.CocoaTouch" ${words}><scenes>${scenes}</scenes>${rest}</document>`
const scene = (objects: string, id = 's') => `<scene sceneID="${id}"><objects>${objects}</objects><point key="canvasLocation" x="1" y="2"/></scene>`
const own = (name: string, module?: string) => name.startsWith('UI') || name === 'Unknown' ? undefined : `${module ?? 'App'}.${name}`
const compile = (xml: string) => {
  const one = compileInterface(xml, 'A.xib', own) as Interface
  expect(compileInterface(xml, 'A.xib', own)).toEqual(one)
  return { ...one, tree: JSON.parse(one.json) }
}
/** The JSON of one object in a xib. */
const object = (xml: string, rest?: string) => compile(inXib(xml, rest)).tree.objects[0]

test('has the names an iPhone gives them, and leaves out what isn’t for one', () => {
  expect(['Main.storyboard', 'de.lproj/Card.xib'].map(builtName)).toEqual(['Main.storyboardc', 'de.lproj/Card.nib'])
  const launch = inXib('').replace('useAutolayout', 'launchScreen="YES" useAutolayout')
  expect(compileInterface(launch, 'L.xib', own)).toBeUndefined()
  expect(compileInterface(launch, 'L.xib', own, [], true)).toMatchObject({ json: '{"version":1,"objects":[]}' })
  expect(compileInterface(inXib('').replace('iOS.CocoaTouch', 'MacOSX.Cocoa'), 'M.xib', own)).toBe('it isn’t for an iPhone')
  expect(compileInterface('<archive type="old"/>', 'O.xib', own)).toContain('Xcode 4')
  expect(compileInterface('<document>\n<a></document>', 'B.xib', own)).toBe('line 2: "</document>" closes nothing')
})

test('a xib: a label, colors, fonts and connections of its owner', () => {
  const { json, names, unsupported } = compile(inXib(`
    <placeholder placeholderIdentifier="IBFilesOwner" id="-1" userLabel="File's Owner" customClass="Panel" customModule="Kit"><connections>
      <outlet property="title" destination="lab" id="o1"/><outletCollection property="all" destination="lab" id="o2"/><outletCollection property="all" destination="top" id="o3"/></connections></placeholder>
    <placeholder placeholderIdentifier="IBFirstResponder" id="-2" customClass="UIResponder"/>
    <view contentMode="scaleToFill" id="top" userLabel="Top" misplaced="YES"><rect key="frame" x="0.0" y="0.0" width="320" height="44.5"/><autoresizingMask key="autoresizingMask" widthSizable="YES" flexibleMaxY="YES"/>
      <subviews><label opaque="NO" text="Hi &amp; bye" numberOfLines="0" id="lab"><fontDescription key="fontDescription" type="boldSystem" pointSize="17"/><color key="textColor" systemColor="secondaryLabelColor"/><nil key="highlightedColor"/>
        <connections><outletCollection property="gestureRecognizers" destination="tap" appends="YES" id="g"/></connections></label></subviews>
      <color key="backgroundColor" white="0.5" alpha="1" colorSpace="custom" customColorSpace="genericGamma22GrayColorSpace"/><viewLayoutGuide key="safeArea" id="safe"/><point key="canvasLocation" x="1" y="1"/></view>
    <tapGestureRecognizer id="tap"><connections><action selector="tapped:" destination="-1" id="a1"/></connections></tapGestureRecognizer>`,
  '<resources><systemColor name="secondaryLabelColor"><color red="0" green="0" blue="0.25" alpha="0.5" colorSpace="custom"/></systemColor></resources>'))
  expect(json).toBe('{"version":1,"owner":"-1","firstResponder":"-2","objects":['
    + '{"id":"top","is":"view","at":{"contentMode":"scaleToFill"},"frame":[0,0,320,44.5],"mask":34,"values":{"backgroundColor":{"color":[0.5,0.5,0.5,1]}},"children":['
    + '{"id":"lab","is":"label","at":{"opaque":"NO","text":"Hi & bye","numberOfLines":"0"},"values":{"fontDescription":{"font":"system","size":17,"weight":"bold"},"textColor":{"systemColor":"secondaryLabelColor","or":[0,0,0.25,0.5]}},"gestures":["tap"]}],'
    + '"guides":{"safeArea":"safe"}},{"id":"tap","is":"tapGestureRecognizer","actions":[["tapped:","-1",null]]}],'
    + '"ownerNode":{"id":"-1","is":"placeholder","class":"Kit.Panel","at":{"placeholderIdentifier":"IBFilesOwner"},"outlets":[["title","lab"]],"collections":[["all",["lab","top"]]]}}')
  expect([...names.classes]).toEqual([['Kit.Panel', { outlets: new Set(['title', 'all']), actions: new Set(['tapped:']), attributes: new Set(), makers: new Set() }]])
  expect(unsupported).toEqual([])
})

test('constraints know both of their views, and variations keep what they change', () => {
  const view = object(`<view id="v"><subviews><view id="w"/></subviews><constraints>
      <constraint firstItem="w" firstAttribute="top" secondItem="v" secondAttribute="top" constant="8" id="c1"/><constraint firstAttribute="width" secondItem="w" secondAttribute="height" multiplier="16:9" priority="750" id="c2"/>
      <constraint firstAttribute="height" relation="greaterThanOrEqual" constant="1" placeholder="YES" id="gone"/><constraint firstItem="w" firstAttribute="leading" secondItem="v" secondAttribute="leading" symbolic="YES" identifier="side" id="c3">
        <variation key="heightClass=compact-widthClass=regular" constant="20"/></constraint></constraints>
    <variation key="default"><mask key="constraints"><exclude reference="c1"/><exclude reference="gone"/></mask></variation>
    <variation key="widthClass=compact" hidden="YES"><mask key="constraints"><include reference="c1"/></mask><color key="backgroundColor" name="Sand"/></variation>
    <connections><outlet property="line" destination="c1" id="o"/><outlet property="lost" destination="gone" id="p"/></connections></view>`)
  expect(view.constraints).toEqual([
    { id: 'c1', first: 'w', firstAttribute: 'top', second: 'v', secondAttribute: 'top', constant: 8 },
    { id: 'c2', first: 'v', firstAttribute: 'width', second: 'w', secondAttribute: 'height', multiplier: 16 / 9, priority: 750 },
    { id: 'c3', first: 'w', firstAttribute: 'leading', second: 'v', secondAttribute: 'leading', constant: 8, identifier: 'side', variations: [{ width: 'regular', height: 'compact', constant: 20 }] },
  ])
  expect(view.variations).toEqual([{ exclude: { constraints: ['c1'] } }, { width: 'compact', at: { hidden: 'YES' }, values: { backgroundColor: { namedColor: 'Sand' } }, include: { constraints: ['c1'] } }])
  expect(view.outlets).toEqual([['line', 'c1']])
})

test('a view that Xcode pins to its frame says so', () => {
  expect(object('<label fixedFrame="YES" misplaced="YES" translatesAutoresizingMaskIntoConstraints="NO" id="l"><rect key="frame" x="1" y="2" width="3" height="4"/></label>'))
    .toEqual({ id: 'l', is: 'label', at: { fixedFrame: 'YES', translatesAutoresizingMaskIntoConstraints: 'NO' }, frame: [1, 2, 3, 4] })
})

test('a button with its states, pictures and configuration', () => {
  expect(object(`<button buttonType="system" id="b"><inset key="imageEdgeInsets" minX="1" minY="2" maxX="3" maxY="4"/><state key="normal" title="Go" image="star.fill" catalog="system" backgroundImage="Box"><color key="titleColor" red="1" green="0" blue="0" alpha="1" customColorSpace="displayP3" colorSpace="custom"/><preferredSymbolConfiguration key="preferredSymbolConfiguration" configurationType="pointSize" pointSize="20" scale="large"/></state>
      <buttonConfiguration key="configuration" style="filled" title="Go"><imageReference key="image" image="heart" catalog="system" symbolScale="small"/><fontDescription key="titleFontDescription" style="UICTFontTextStyleBody"/></buttonConfiguration>
      <connections><action selector="go" destination="b" eventType="touchUpInside" id="x"/></connections></button>`, '<resources><image name="Box" width="1" height="1"/></resources>')).toEqual({
    id: 'b', is: 'button', at: { buttonType: 'system' }, values: { imageEdgeInsets: { inset: [2, 1, 4, 3] } },
    children: [{ is: 'buttonConfiguration', key: 'configuration', at: { style: 'filled', title: 'Go' }, values: { image: { image: 'heart', system: true, scale: 'small' }, titleFontDescription: { style: 'UICTFontTextStyleBody' } } }],
    items: [{ is: 'state', key: 'normal', at: { title: 'Go' }, values: { image: { image: 'star.fill', system: true }, backgroundImage: { image: 'Box' }, titleColor: { color: [1, 0, 0, 1], space: 'displayP3' }, preferredSymbolConfiguration: { symbol: { scale: 'large', pointSize: 20 } } } }],
    actions: [['go', 'b', 'touchUpInside']],
  })
})

test('texts of every kind', () => {
  expect(object('<label id="l"><string key="text">One\nTwo &lt;</string><accessibility key="accessibilityConfiguration" label="A" identifier="i"><accessibilityTraits key="traits" button="YES"/><bool key="isElement" value="NO"/></accessibility></label>'))
    .toEqual({ id: 'l', is: 'label', at: { text: 'One\nTwo <' }, accessibility: { label: 'A', identifier: 'i', isElement: false, traits: ['button'] } })
  expect(object(`<label id="l" usesAttributedText="YES"><attributedString key="attributedText"><fragment content="Bold "><attributes><color key="NSColor" white="0" alpha="1" colorSpace="custom"/><font key="NSFont" size="12" name="Lato-Bold"/><real key="NSKern" value="0.5"/>
    <paragraphStyle key="NSParagraphStyle" alignment="center" lineHeightMultiple="1.5"/></attributes></fragment><fragment><string key="content" base64-UTF8="YES">\nCgk\n</string></fragment></attributedString><attributedString key="userComments"><fragment content="no"/></attributedString></label>`).values)
    .toEqual({ attributedText: { attributed: [{ text: 'Bold ', font: { fontName: 'Lato-Bold', size: 12 }, color: { color: [0, 0, 0, 1] }, kern: 0.5, paragraph: { alignment: 'center', lineHeightMultiple: 1.5 } }, { text: '\n\t' }] } })
  expect(object('<textField id="f" placeholder="Name"><textInputTraits key="textInputTraits" keyboardType="emailAddress" secureTextEntry="YES"/></textField>').traits).toEqual({ keyboardType: 'emailAddress', secureTextEntry: 'YES' })
})

test('runtime attributes with their types', () => {
  const { tree, names, unsupported } = compile(inXib(`<view id="v" customClass="Card"><userDefinedRuntimeAttributes>
    <userDefinedRuntimeAttribute type="number" keyPath="layer.cornerRadius"><integer key="value" value="8"/></userDefinedRuntimeAttribute><userDefinedRuntimeAttribute type="number" keyPath="ratio"><real key="value" value="0.5"/></userDefinedRuntimeAttribute>
    <userDefinedRuntimeAttribute type="boolean" keyPath="round" value="YES"/><userDefinedRuntimeAttribute type="string" keyPath="name" value="7"/><userDefinedRuntimeAttribute type="string" keyPath="empty"/><userDefinedRuntimeAttribute type="nil" keyPath="none"/>
    <userDefinedRuntimeAttribute type="color" keyPath="edge"><color key="value" name="Sand"/></userDefinedRuntimeAttribute><userDefinedRuntimeAttribute type="image" keyPath="icon" value="pin"/><userDefinedRuntimeAttribute type="size" keyPath="shift"><size key="value" width="1" height="2"/></userDefinedRuntimeAttribute>
    </userDefinedRuntimeAttributes></view><glkView id="g"/><glkView id="h"/><view id="u" customClass="Unknown"/><view id="c" customClass="UIControl"/>`))
  expect(tree.objects[0].runtime).toEqual([['layer.cornerRadius', 'number', 8], ['ratio', 'number', 0.5], ['round', 'boolean', true], ['name', 'string', '7'], ['empty', 'string', ''], ['none', 'nil', null],
    ['edge', 'color', { namedColor: 'Sand' }], ['icon', 'image', { image: 'pin' }], ['shift', 'size', { size: [1, 2] }]])
  expect(tree.objects.slice(1).map((one: any) => [one.is, one.class])).toEqual([['glkView', undefined], ['glkView', undefined], ['view', 'Unknown'], ['view', 'UIControl']])
  expect(names.classes.get('App.Card')!.attributes).toEqual(new Set(['layer.cornerRadius', 'ratio', 'round', 'name', 'empty', 'none', 'edge', 'icon', 'shift']))
  expect(unsupported).toEqual(['glkView 2 times, which only shows as an empty view', 'the class Unknown, which isn’t in the project’s Swift: a plain one is in its place'])
})

test('a storyboard with bars, segues and an exit', () => {
  const { tree, names } = compile(inStoryboard([
    scene(`<navigationController id="nav" sceneMemberID="viewController" storyboardIdentifier="Start" useStoryboardIdentifierAsRestorationIdentifier="YES"><nil name="viewControllers"/><toolbarItems/><simulatedTabBarMetrics key="simulatedBottomBarMetrics"/>
      <navigationBar key="navigationBar" largeTitles="YES" id="bar"><textAttributes key="titleTextAttributes"><color key="textColor" white="1" alpha="1"/></textAttributes></navigationBar>
      <connections><segue destination="list" kind="relationship" relationship="rootViewController" id="r"/></connections></navigationController><placeholder placeholderIdentifier="IBFirstResponder" id="fr" customClass="UIResponder" sceneMemberID="firstResponder"/>`, 's1'),
    scene(`<viewController title="List" id="list" customClass="ListController" customModuleProvider="target" customModule="Old" sceneMemberID="viewController"><layoutGuides><viewControllerLayoutGuide type="top" id="tg"/><viewControllerLayoutGuide type="bottom" id="bg"/></layoutGuides>
      <view key="view" id="v"><subviews><button id="go"><connections><segue destination="end" kind="popoverPresentation" identifier="more" popoverAnchorView="go" id="sg"><popoverArrowDirection key="popoverArrowDirection" up="YES" down="YES"/></segue><action selector="help:" destination="fr2" eventType="touchUpInside" id="h"/></connections></button></subviews></view>
      <navigationItem key="navigationItem" title="All" id="ni"><barButtonItem key="rightBarButtonItem" systemItem="add" id="add"><connections><segue destination="end" kind="custom" customClass="Fade" destinationCreationSelector="makeEnd:" id="cs"/></connections></barButtonItem><leftBarButtonItems><barButtonItem id="l1"/><barButtonItem id="l2"/></leftBarButtonItems></navigationItem>
      <extendedEdge key="edgesForExtendedLayout" bottom="YES"/></viewController><placeholder placeholderIdentifier="IBFirstResponder" id="fr2"/><view id="loose"/>`, 's2'),
    scene(`<viewControllerPlaceholder storyboardName="Other" id="end" sceneMemberID="viewController"><connections><segue destination="ex" kind="unwind" unwindAction="back:" id="uw"/></connections></viewControllerPlaceholder><exit id="ex" sceneMemberID="exit"/>`, 's3'),
  ].join(''), 'initialViewController="nav"', '<color key="tintColor" name="Sand"/>'))
  expect({ ...tree, scenes: Object.keys(tree.scenes) }).toEqual({ version: 1, initial: 'nav', tint: { namedColor: 'Sand' }, identifiers: { Start: 'nav' }, scenes: ['nav', 'list', 'end'] })
  expect(tree.scenes.nav).toEqual({
    controller: { id: 'nav', is: 'navigationController', children: [{ id: 'bar', is: 'navigationBar', key: 'navigationBar', at: { largeTitles: 'YES' }, values: { titleTextAttributes: { textAttributes: { color: { color: [1, 1, 1, 1] } } } } }], segues: [{ id: 'r', kind: 'relationship', destination: 'list', relationship: 'rootViewController' }] },
    firstResponder: 'fr',
  })
  const { controller, others } = tree.scenes.list
  expect(others).toEqual([{ id: 'loose', is: 'view' }])
  expect(controller).toMatchObject({ class: 'App.ListController', at: { title: 'List' }, guides: { top: 'tg', bottom: 'bg' }, values: { edgesForExtendedLayout: { set: ['bottom'] } } })
  expect(controller.children.map((one: any) => one.key)).toEqual(['view', 'navigationItem'])
  expect(controller.children[0].children[0].segues).toEqual([{ id: 'sg', kind: 'popoverPresentation', destination: 'end', identifier: 'more', popoverAnchorView: 'go', arrows: ['up', 'down'] }])
  expect(controller.children[1].children.map((one: any) => [one.id, one.key])).toEqual([['add', 'rightBarButtonItem'], ['l1', 'leftBarButtonItems'], ['l2', 'leftBarButtonItems']])
  expect(controller.children[1].children[0].segues).toEqual([{ id: 'cs', kind: 'custom', destination: 'end', class: 'App.Fade', destinationCreationSelector: 'makeEnd:' }])
  expect(tree.scenes.end).toEqual({ controller: { id: 'end', is: 'viewControllerPlaceholder', at: { storyboardName: 'Other' }, segues: [{ id: 'uw', kind: 'unwind', destination: 'ex', unwindAction: 'back:' }] }, exit: 'ex' })
  expect(names.anyone).toEqual(new Set(['help:', 'back:']))
  expect([...names.classes.keys()].sort()).toEqual(['App.Fade', 'App.ListController'])
  expect(names.classes.get('App.ListController')!.makers).toEqual(new Set(['makeEnd:']))
})

test('tables and collections with their cells', () => {
  const cell = (id: string) => `<tableViewCell style="IBUITableViewCellStyleValue1" textLabel="${id}t" reuseIdentifier="Row" id="${id}"><tableViewCellContentView key="contentView" tableViewCell="${id}" id="${id}c"><subviews><label id="${id}t"/></subviews></tableViewCellContentView></tableViewCell>`
  const made = (id: string) => ({ id, is: 'tableViewCell', at: { style: 'IBUITableViewCellStyleValue1', textLabel: `${id}t`, reuseIdentifier: 'Row' }, children: [{ id: `${id}c`, is: 'tableViewCellContentView', key: 'contentView', children: [{ id: `${id}t`, is: 'label' }] }] })
  expect(object(`<tableView dataMode="prototypes" rowHeight="-1" id="t"><view key="tableHeaderView" id="h"/><prototypes>${cell('a')}</prototypes></tableView>`))
    .toEqual({ id: 't', is: 'tableView', at: { dataMode: 'prototypes', rowHeight: '-1' }, children: [{ id: 'h', is: 'view', key: 'tableHeaderView' }], items: [made('a')] })
  expect(object(`<tableView dataMode="static" id="t"><sections><tableViewSection headerTitle="Top" id="s"><string key="footerTitle">Long\ntext</string><cells>${cell('a')}${cell('b')}</cells></tableViewSection></sections></tableView>`).items)
    .toEqual([{ id: 's', is: 'tableViewSection', at: { headerTitle: 'Top', footerTitle: 'Long\ntext' }, items: [made('a'), made('b')] }])
  expect(object('<collectionView id="c"><collectionViewFlowLayout key="collectionViewLayout" minimumLineSpacing="10" id="f"><size key="itemSize" width="50" height="60"/><inset key="sectionInset" minX="0.0" minY="1" maxX="0.0" maxY="0.0"/></collectionViewFlowLayout><cells><collectionViewCell reuseIdentifier="C" id="x"/></cells><collectionReusableView key="sectionHeaderView" id="y"/></collectionView>')).toEqual({
    id: 'c', is: 'collectionView', children: [{ id: 'f', is: 'collectionViewFlowLayout', key: 'collectionViewLayout', at: { minimumLineSpacing: '10' }, values: { itemSize: { size: [50, 60] }, sectionInset: { inset: [1, 0, 0, 0] } } }, { id: 'y', is: 'collectionReusableView', key: 'sectionHeaderView' }],
    items: [{ id: 'x', is: 'collectionViewCell', at: { reuseIdentifier: 'C' } }],
  })
})

/** What the code of some modules becomes with one xib in each that has one. */
const build = (modules: Record<string, Record<string, string>>, xibs: Record<string, string>) => {
  const all = Object.entries(modules).map(([name, files]) => ({ name, isApp: name === 'App', files: new Map<string, string | Uint8Array>(Object.entries(files)), lost: [] as string[], imports: [] as string[] }))
  const files = Object.entries(xibs).map(([module, xml]) => ({ file: 'A.xib', module, xml }))
  const made = withInterface(all, files)
  for (const module of all) for (const [name, text] of module.files) {
    const before = modules[module.name]![name]
    // Whatever is added stands behind what was there.
    if (before !== undefined) expect((text as string).split('\n').length - before.split('\n').length, name).toBeLessThanOrEqual(3)
  }
  const file = (module: string, name: string) => all.find(one => one.name === module)!.files.get(name) as string | undefined
  return { file, json: files.map(one => JSON.parse(made.get(one)!)), lost: all.flatMap(one => one.lost), modules: all }
}
const connected = (name: string, outlets: string[], actions: string[] = [], words = '') => `<view id="${name}" customClass="${name}" ${words}><connections>${outlets.map((one, i) => `<outlet property="${one}" destination="${name}" id="o${i}"/>`).join('')}${actions.map((one, i) => `<action selector="${one}" destination="${name}" id="a${i}"/>`).join('')}</connections></view>`

test('a class says which of its members the names in a file are, on its last line', () => {
  const code = `import UIKit

final class Pad: UIView {
    @IBOutlet private weak var label: UILabel!
    @IBOutlet
    fileprivate var line: NSLayoutConstraint? { didSet { print("}") } }
    @IBOutlet var unused: UILabel!
    @IBOutlet let fixed: UILabel
    @IBInspectable var shown: Int { 3 }
    @IBInspectable var size: CGFloat { get { 1 } set { _ = newValue } }
    @IBOutlet var one: UILabel!, two: UILabel!
    let notes = "@IBOutlet var label"
    @IBAction private func tap(_ sender: UIButton) {}
    @IBAction func plain() {}
    @IBAction func twice(_ sender: UIButton) {}
    func twice(_ count: Int) {}
    @objc(renamed:) func other(_ sender: Any) {}
    @IBAction func pan(of sender: Any, event: UIEvent) {}
    @objc func never() {}
}
`
  const { file, lost, json } = build({ App: { 'Pad.swift': code } }, { App: inXib(connected('Pad', ['label', 'line', 'fixed', 'shown', 'size', 'two', 'gone', 'delegate'], ['tap:', 'plain', 'twice:', 'renamed:', 'panOf:event:', 'missing:'])) })
  const lines = file('App', 'Pad.swift')!.split('\n')
  expect(lines.slice(0, 19)).toEqual(code.replaceAll('@IBOutlet', '         ').replace('"          var label"', '"@IBOutlet var label"').split('\n').slice(0, 19))
  expect(lines[19]).toBe('override func _setInterfaceValue(_ value: Any?, forKey key: String) -> Bool { switch key { case "label": self.label = _interfaceValue(value, or: self.label); return true; case "line": self.line = _interfaceValue(value, or: self.line); return true; '
    + 'case "size": self.size = _interfaceValue(value, or: self.size); return true; case "two": self.two = _interfaceValue(value, or: self.two); return true; default: return super._setInterfaceValue(value, forKey: key) } }; '
    + 'override class func _interfaceAction(_ name: String) -> Selector? { switch name { case "panOf:event:": return Selector("panOf:event:", Pad.pan(of:event:)); case "plain": return Selector("plain", Pad.plain as (Pad) -> () -> Void); case "renamed:": return Selector("renamed:", Pad.other(_:)); '
    + 'case "tap:": return Selector("tap:", Pad.tap(_:)); case "twice:": return Selector("twice:", Pad.twice(_:) as (Pad) -> (UIButton) -> Void); default: return super._interfaceAction(name) } } }')
  expect(lines.slice(20)).toEqual([''])
  expect(lost).toEqual(['`fixed` of `Pad` gets no value from a storyboard or xib, because it is a constant.', '`shown` of `Pad` gets no value from a storyboard or xib, because it only gives a value.'])
  expect(json[0].setup).toEqual(['App._InterfaceSetup_App'])
  expect(file('App', 'MobileOnWeb/Interface.swift')).toBe('import UIKit\n\npublic final class _InterfaceSetup_App: _InterfaceSetup {\n    public static func _setUp() {\n        _InterfaceClasses.add("App.Pad", Pad.self)\n    }\n}\n')
})

test('a member is named by the class that has it, whatever module and file it is in', () => {
  const { file, json, lost } = build({
    'my-kit': { 'Base.swift': 'import UIKit\nopen class Base: UIViewController { @IBOutlet open var table: UITableView! }\npublic class Shut: UIView {\n    @IBOutlet var a: UIView!\n}\n' },
    App: {
      'Screen.swift': 'import UIKit\nclass Screen: Base {}\nenum Space { class Inner: UIView { @IBOutlet var a: UIView! } }\n@objc(OldName) class NewName: UIView {}\n', 'Page.swift': 'import UIKit\nclass Page: Screen {\n    @IBOutlet var own: UIView! }\n',
      'More.swift': 'import UIKit\nextension Screen {\n    @IBAction private func save(_ sender: Any) {}\n}\nprivate extension Page {\n    @IBAction func load(sender: Any) {}\n}\n',
    },
  }, { App: inXib([connected('Page', ['table', 'own'], ['save:', 'loadWithSender:'], 'customModule="App" customModuleProvider="target"'), connected('Shut', ['a'], [], 'customModule="my_kit"'), connected('Inner', ['a']), connected('OldName', [])].join('')) })
  expect(file('my-kit', 'Base.swift')).toContain('open var table: UITableView! ; open override func _setInterfaceValue(_ value: Any?, forKey key: String) -> Bool { switch key { case "table": ')
  expect(file('my-kit', 'Base.swift')).toContain('\npublic override func _setInterfaceValue(')
  expect(file('App', 'Screen.swift')).toContain('class Screen: Base {override class func _interfaceAction(_ name: String) -> Selector? { switch name { case "save:": return _interfaceBridge1();')
  expect(file('App', 'Page.swift')).toMatch(/own: UIView! ; override func _setInterfaceValue.*case "own".*case "loadWithSender:": return _interfaceBridge2\(\);/)
  // What is private in another file is used from there. The file itself stays as it is: two of its kind can have one name.
  expect(file('App', 'More.swift')).toBe('import UIKit\nextension Screen {\n    @IBAction private func save(_ sender: Any) {}\n}\nprivate extension Page {\n    @IBAction func load(sender: Any) {}\n}\n'
    + 'extension Screen { @MainActor static func _interfaceBridge1() -> Selector { Selector("save:", Screen.save(_:)) } }; extension Page { @MainActor static func _interfaceBridge2() -> Selector { Selector("loadWithSender:", Page.load(sender:)) } }\n')
  expect(json[0].objects.map((one: any) => one.class)).toEqual(['App.Page', 'my-kit.Shut', 'App.Space.Inner', 'App.NewName'])
  expect(json[0].setup).toEqual(['my_kit._InterfaceSetup_my_kit', 'App._InterfaceSetup_App'])
  expect(file('App', 'MobileOnWeb/Interface.swift')).toContain('_InterfaceClasses.add("App.Space.Inner", Space.Inner.self)\n')
  expect(lost).toEqual([])
})

test('a class can have the name of its superclass in another module', () => {
  const { file, lost, json } = build({
    Core: { 'Player.swift': 'import UIKit\nopen class Player: UIViewController { @IBOutlet open var stage: UIView! }\n' },
    App: { 'Player.swift': 'import UIKit\nimport Core\nclass Player: Core.Player { @IBAction func stop(_ sender: Any) {} }\n' },
  }, { App: inXib(connected('Player', ['stage'], ['stop:'], 'customModule="App" customModuleProvider="target"')) })
  expect(lost).toEqual([])
  expect(json[0].objects[0].class).toBe('App.Player')
  expect(file('Core', 'Player.swift')).toContain('case "stage"')
  expect(file('App', 'Player.swift')).toContain('Selector("stop:", Player.stop(_:))')
})

test('a method has the name Objective-C gives it', () => {
  const names: [string, string, string][] = [['tap', '', 'tap'], ['tap', '(_:)', 'tap:'], ['tap', '(sender:)', 'tapWithSender:'], ['pan', '(of:event:)', 'panOf:event:'], ['go', '(format:)', 'goWithFormat:'], ['goTo', '(place:_:)', 'goToPlace::'], ['open', '(forURL:)', 'openForURL:']]
  for (const [name, labels, selector] of names) expect(selectorName(name, labels)).toBe(selector)
})

test('objects that aren’t views are made with what their class has', () => {
  const { file, lost } = build({ App: { 'A.swift': `import UIKit
class Hold: UILongPressGestureRecognizer {}
class Keep: NSObject { let a: Int; init(a: Int) { self.a = a } }
class Read: UIBarButtonItem { required init?(coder: NSCoder) { super.init(coder: coder) } }
class Grid: UICollectionViewFlowLayout { override init() { super.init() } }
class Fade: UIStoryboardSegue { override func perform() {} }
class Plain: NSObject {}
class Box<Value>: UIView { @IBOutlet var a: UIView! }
class Loose: Drawable { @IBOutlet var a: UIView! }
protocol Drawable {}
private class Hidden: UITableViewCell {}
#if DEBUG
class Maybe: UIView { }
#endif
class Some: UIView {
#if DEBUG
    @IBOutlet var a: UIView!
#endif
}
#if os(macOS)
class Some: NSView { @IBOutlet var b: NSView! }
#endif
` } }, { App: inXib(['Hold', 'Keep', 'Read', 'Grid', 'Plain', 'Box', 'Loose', 'Hidden', 'Maybe', 'Some'].map(name => connected(name, ['a'])).join('') + '<button id="b"><connections><segue kind="custom" customClass="Fade" destination="b" id="s"/></connections></button>') })
  expect(file('App', 'MobileOnWeb/Interface.swift')!.split('\n').slice(4, -3).map(one => one.trim())).toEqual([
    '_InterfaceClasses.addSegue("App.Fade", Fade.self) { Fade(identifier: $0, source: $1, destination: $2) }', '_InterfaceClasses.add("App.Grid", Grid.self) { _ in Grid() }',
    '_InterfaceClasses.add("App.Hold", Hold.self) { _ in Hold(target: nil, action: nil) }', '_InterfaceClasses.add("App.Plain", Plain.self) { _ in Plain() }',
    '_InterfaceClasses.add("App.Read", Read.self) { Read(coder: $0) }', '_InterfaceClasses.add("App.Some", Some.self)', '_interfaceSetup1()',
  ])
  expect(file('App', 'A.swift')).toMatch(/\n#endif\n@MainActor func _interfaceSetup1\(\) \{ _InterfaceClasses\.add\("App\.Hidden", Hidden\.self\) \}\n$/)
  expect(lost).toEqual([
    '`Box` can’t be made from a storyboard or xib, because it is generic. A plain one is in its place.', '`Keep` can’t be made from a storyboard or xib, because it has no `init()` or `init(coder:)`.',
    '`Loose` can’t be in a storyboard or xib here, because nothing says that it is a view, a controller or an `NSObject`.', '`Maybe` can’t be made from a storyboard or xib, because only the compiler knows whether it is there.',
    '`a` of `Some` gets no value from a storyboard or xib, because only the compiler knows whether it is there.',
  ])
})

test('what the app adds to UIKit’s own classes', () => {
  const { file } = build({ App: { 'View+.swift': `import SwiftUI
extension UIView {
    @IBInspectable var corner: CGFloat { get { layer.cornerRadius } set { layer.cornerRadius = newValue } }
    @IBInspectable var unused: CGFloat { get { 1 } set { } }
}
extension UIViewController { @IBAction func close(_ sender: Any) { dismiss(animated: true) } }
extension CALayer { @objc var edge: UIColor? { get { nil } set { } } }
extension String { var corner: Int { 1 } }`, 'Screen.swift': `import UIKit
class Screen: UIViewController {
    @IBAction func help(_ sender: Any) {}
    @IBSegueAction func makeNext(_ coder: NSCoder, sender: Any?) -> UIViewController? { nil }
}
` } }, { App: inXib(`<viewController id="s" customClass="Screen"><connections><segue kind="show" destination="s" destinationCreationSelector="makeNext:sender:" id="g"/></connections></viewController><placeholder placeholderIdentifier="IBFirstResponder" id="-2"/>
    <button id="b"><userDefinedRuntimeAttributes><userDefinedRuntimeAttribute type="number" keyPath="corner"><integer key="value" value="8"/></userDefinedRuntimeAttribute><userDefinedRuntimeAttribute type="color" keyPath="layer.edge"><color key="value" name="A"/></userDefinedRuntimeAttribute></userDefinedRuntimeAttributes>
    <connections><action selector="close:" destination="s" id="a"/><action selector="help:" destination="-2" id="h"/></connections></button>`) })
  expect(file('App', 'View+.swift')!.split('\n').slice(8)).toEqual(['extension UIView { @MainActor static func _interfaceBridge1() { _InterfaceSetters.add("corner") { (object: UIView, value: Any?) in object.corner = _interfaceValue(value, or: object.corner) } } }; '
    + 'extension UIViewController { @MainActor static func _interfaceBridge2() { _InterfaceSetters.add(Selector("close:", UIViewController.close(_:))) } }; '
    + 'extension CALayer { @MainActor static func _interfaceBridge3() { _InterfaceSetters.add("edge") { (object: CALayer, value: Any?) in object.edge = _interfaceValue(value, or: object.edge) } } }; '
    + '@MainActor func _interfaceSetup1() { UIView._interfaceBridge1(); UIViewController._interfaceBridge2(); CALayer._interfaceBridge3() }', 'import UIKit', ''])
  expect(file('App', 'Screen.swift')!.split('\n')[4]).toBe('override class func _interfaceAction(_ name: String) -> Selector? { switch name { case "help:": return Selector("help:", Screen.help(_:)); default: return super._interfaceAction(name) } }; '
    + 'override func _interfaceMakes(_ name: String, _ coder: NSCoder, _ sender: Any?, _ identifier: String?) -> UIViewController?? { switch name { case "makeNext:sender:": return .some(self.makeNext(coder, sender: sender)); default: return super._interfaceMakes(name, coder, sender, identifier) } } }')
})

test('names that mean something else where they are used', () => {
  const { file, lost } = build({ App: { 'Page.swift': `import UIKit
class Page: UIViewController {
    @IBOutlet private weak var value: UITextField!
    @IBInspectable var key: String?
    @IBOutlet weak var \`switch\`: UISwitch!
    @IBAction func dismiss() {}
    @IBAction func \`default\`(_ sender: Any) {}
    @objc func reset() -> Bool { true }
    @objc func load() async {}
    @objc func save()
        throws {}
    @IBSegueAction func name(_ coder: NSCoder, sender: UIButton, identifier: String) -> UIViewController? { nil }
    @IBSegueAction func next(_ coder: NSCoder, sender: UIButton?) -> UIViewController? { nil }
}
`, 'Base.swift': 'import UIKit\nclass Base: UIView { func tap(_ count: Int) {} }\nclass Top: Base { @IBAction func tap(_ sender: Any) {} }\n' } }, { App: inXib(connected('Page', ['value', 'switch', 'key'], ['dismiss', 'default:', 'reset', 'load', 'save']) + connected('Top', [], ['tap:'])
    + '<viewController id="s" customClass="Page"><connections><segue kind="show" destination="s" destinationCreationSelector="name:sender:identifier:" id="g"/><segue kind="show" destination="s" destinationCreationSelector="next:sender:" id="h"/></connections></viewController>') })
  const page = file('App', 'Page.swift')!
  for (const name of ['value', 'key', 'switch']) expect(page).toContain(`case "${name}": self.${name} = _interfaceValue(value, or: self.${name}); return true;`)
  // UIKit's controllers have more methods that are called dismiss.
  expect(page).toContain('case "default:": return Selector("default:", Page.default(_:)); case "dismiss": return Selector("dismiss", Page.dismiss as (Page) -> () -> Void); case "reset": return Selector("reset", Page.reset as (Page) -> () -> Bool); default: ')
  expect(page).toContain('return .some(self.name(coder, sender: sender as! UIButton, identifier: identifier ?? "")); case "next:sender:": return .some(self.next(coder, sender: sender as? UIButton));')
  expect(file('App', 'Base.swift')).toContain('Selector("tap:", Top.tap(_:) as (Top) -> (Any) -> Void)')
  expect(lost).toEqual([])
})

test('what is for Interface Builder alone, or private, can be used', () => {
  const { file, lost } = build({ App: { 'Spinner.swift': `import UIKit
class Spinner: UIView {
    @available(*, unavailable, message: "Reserved (for Interface Builder)")
    @IBInspectable var kind: String { get { "" } set { } }
    @available(iOS 12, *) @IBInspectable var size: Int = 1
    private class Dot: UIView { private class Ring: UIView {} }
    fileprivate enum Space { class Star: UIView {} }
}
`, 'View+.swift': 'import UIKit\nextension UIView {\n    @IBInspectable private var corner: CGFloat { get { 1 } set { } }\n    @IBAction private func close() {}\n}\nclass Store: Codable { @objc func close() {} }\n' } }, {
    App: inXib(`${connected('Spinner', ['kind', 'size'], ['close'])}${['Dot', 'Ring', 'Star'].map(name => connected(name, [])).join('')}<placeholder placeholderIdentifier="IBFirstResponder" id="-2"/><button id="b"><userDefinedRuntimeAttributes><userDefinedRuntimeAttribute type="number" keyPath="layer.corner"><integer key="value" value="8"/></userDefinedRuntimeAttribute></userDefinedRuntimeAttributes><connections><action selector="close" destination="-2" id="h"/></connections></button>`),
  })
  const spinner = file('App', 'Spinner.swift')!.split('\n')
  expect([spinner[2]!.trim(), spinner[4]]).toEqual(['', '    @available(iOS 12, *) @IBInspectable var size: Int = 1'])
  expect(spinner[8]).toBe('extension Spinner { @MainActor static func _interfaceBridge2() { _InterfaceClasses.add("App.Spinner.Dot", Spinner.Dot.self); _InterfaceClasses.add("App.Spinner.Space.Star", Spinner.Space.Star.self) } }; @MainActor func _interfaceSetup2() { Spinner._interfaceBridge2() }')
  const view = file('App', 'View+.swift')!
  expect(view).toContain('extension UIView { @MainActor static func _interfaceBridge1() { _InterfaceSetters.add("corner") { (object: UIView, value: Any?) in object.corner = _interfaceValue(value, or: object.corner) }; _InterfaceSetters.add(Selector("close", UIView.close as (UIView) -> () -> Void)) } }; ')
  // It isn't asked for an action, and nothing says that it is an object UIKit knows.
  expect(view).toContain('class Store: Codable { @objc func close() {} }\n')
  expect(lost).toEqual(['`Ring` can’t be made from a storyboard or xib, because it is private inside of a private type.'])
})

test('goes together with the other changes to a class', () => {
  const { modules } = build({ App: { 'A.swift': 'import UIKit\nclass Base: UIViewController { @IBOutlet var a: UIView! }\nclass Screen: Base { @IBOutlet var b: UIView! }\nextension Screen {\n    override func viewDidLoad() {}\n    @IBAction func tap(_ sender: Any) {}\n}\n' } }, { App: inXib(connected('Screen', ['a', 'b'], ['tap:'])) })
  withDelegatesThatCanBeMade(modules[0]!.files)
  withOverridesInClasses(modules[0]!.files)
  const lines = asOnPhone(modules[0]!.files.get('A.swift') as string).split('\n')
  expect(lines[2]).toMatch(/case "b": .*Selector\("tap:", Screen\.tap\(_:\)\).*; override func viewDidLoad\(\) \{ _Screen_viewDidLoad\(\) \} \}$/)
  expect(lines[5]).toBe('              func tap(_ sender: Any) {}')
})

test('without a storyboard or xib only the word that asks for one goes', () => {
  const { file, modules } = build({ App: { 'A.swift': 'class A: UIView { @IBOutlet var a: UIView! } // @IBOutlet' } }, {})
  expect(file('App', 'A.swift')).toBe('class A: UIView {           var a: UIView! } // @IBOutlet')
  expect([...modules[0]!.files.keys()]).toEqual(['A.swift'])
})
