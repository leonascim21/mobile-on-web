import { blank } from '../swift.ts'

/**
 * Small changes to well-known packages, for lines that only work on an iPhone. Each says which file it is
 * for, by the end of its path. A version of the package that doesn't have the text is left as it is.
 */
export const edits: Record<string, { file: string, from: string | RegExp, to: string }[]> = {
  // Swift makes a view from its type only if that type promises its `init()`, which UIKit's own do in Objective-C. Lottie
  // carries these helpers along from another library and never calls them.
  'lottie-ios': [
    { file: 'EpoxyableView+SwiftUIView.swift', from: /(?<![\w.])Self\(\)/g, to: '{ () -> Self in fatalError("Give it a view") }()' },
    { file: 'MakeViewProviding.swift', from: 'defaultValue: View.init,', to: 'defaultValue: { fatalError("Give it a view") },' },
    // It has two ways to play an animation, and picks the older one itself for what the newer can't. That one can always be used.
    { file: 'LottieAnimationLayer.swift', from: /case \.automatic:\n(\s*)makeAutomaticEngineLayer\(for: animation\)/, to: 'case .automatic:\n$1makeMainThreadAnimationLayer(for: animation)' },
    { file: 'LottieAnimationLayer.swift', from: /case \.specific\(\.coreAnimation\):\n(\s*)makeCoreAnimationLayer\(for: animation\)/, to: 'case .specific(.coreAnimation):\n$1makeMainThreadAnimationLayer(for: animation)' },
    { file: 'LottieAnimationLayer.swift', from: /rootAnimationLayer\?\.presentation\(\)\?\.currentFrame/g, to: '(rootAnimationLayer?._shownValue("currentFrame") as CGFloat?)' },
    { file: 'MainThreadAnimationLayer.swift', from: /presentation\(\)\?\.currentFrame/g, to: '(_shownValue("currentFrame") as CGFloat?)' },
    // It is `CGFloat`'s, which is `Double` here.
    { file: 'VectorsExtensions.swift', from: /init\(x: CGFloat, y: CGFloat, z: CGFloat\) \{[^}]*\}/, to: '' },
    { file: 'CoreAnimationLayer.swift', from: /(?<!\.)presentation\(\)/g, to: 'self.presentation()' },
  ],
  // It looks these four up by name in the running program, which a browser can't do: without them tables are lost.
  'swift-markdown-ui': [
    { file: 'MarkdownParser.swift', from: /findNodeType\("(\w+)", in: handle\) \?\? CMARK_NODE_NONE/g, to: 'cmark_gfm_extensions.$1' },
  ],
  'swift-cmark': [
    { file: 'extensions/include/cmark-gfm-core-extensions.h', from: '#include "cmark-gfm-extension_api.h"\n', to: '#include "cmark-gfm-extension_api.h"\nextern cmark_node_type CMARK_NODE_TABLE, CMARK_NODE_TABLE_ROW, CMARK_NODE_TABLE_CELL, CMARK_NODE_STRIKETHROUGH;\n' },
  ],
  // Its delegates have requirements an app can leave out, which are Objective-C's, and it finds three of Apple's functions
  // by name: what it asks them for, a browser has none of.
  'purchases-ios': [
    // Texts and dates are no objects here.
    { file: 'SubscriberAttribute.swift', from: /(self\.\w+) as NS(?:String|Date)\b/g, to: '$1' },
    // The key of an error's details is a text here, so what is said for such keys is said twice.
    { file: 'PurchasesError.swift', from: /init\(error: ErrorCode, userInfo: \[NSError\.UserInfoKey: Any\]\) \{[^}]*\}/, to: '' },
    { file: 'ErrorUtils.swift', from: /@_disfavoredOverload\s*func addingUserInfo<[^}]*\}/, to: '' },
    { file: 'ErrorUtils.swift', from: /return \.init\((domain: nsError\.domain,\s*code: nsError\.code,\s*userInfo: nsError\.userInfo \+ userInfo\))/, to: 'return NSError($1 as! Result' },
    { file: 'PurchasesDelegate.swift', from: '@objc(RCPurchasesDelegate) public protocol', to: 'public protocol' },
    { file: 'PurchasesDelegate.swift', from: /@available\((?:swift|iOS), obsoleted: 1, renamed[^]*?(?:CustomerInfo|StartPurchaseBlock)\)\n/g, to: '' },
    { file: 'PurchasesDelegate.swift', from: /@objc(?:\([\w:]*\))?\s+optional /g, to: '' },
    { file: 'PurchasesDelegate.swift', from: /$/, to: `
public extension PurchasesDelegate {
    func purchases(_ purchases: Purchases, receivedUpdated customerInfo: CustomerInfo) {}
    func purchases(_ purchases: Purchases, readyForPromotedProduct product: StoreProduct, purchase startPurchase: @escaping StartPurchaseBlock) {}
    var shouldShowPriceConsent: Bool { true }
}
` },
    { file: 'Purchases.swift', from: /\bdelegate\?\.purchases\?\(/g, to: 'delegate?.purchases(' },
    { file: 'Authentication.swift', from: /@objc\(RCPurchasesAuthenticationDelegate\)\s+public protocol/, to: 'public protocol' },
    { file: 'Authentication.swift', from: '@objc optional ', to: '' },
    { file: 'Authentication.swift', from: 'if let impl = delegate.authenticatorDidUpdateAccessToken {', to: 'if case let impl = delegate.authenticatorDidUpdateAccessToken {' },
    { file: 'Authentication.swift', from: /$/, to: '\n@_spi(Internal) public extension AuthenticationDelegate {\n    func authenticatorDidUpdateAccessToken(_ newAccessToken: String?) {}\n}\n' },
    { file: 'TrackingManagerProxy.swift', from: 'return classType.trackingAuthorizationStatus()', to: '_ = classType; return FakeTrackingManager.trackingAuthorizationStatus()' },
    { file: 'ASIdManagerProxy.swift', from: /return classType\.sharedManager\(\).*/, to: '_ = classType; return nil' },
    { file: 'AttributionFetcher.swift', from: /typealias ClosureType =[^]*?return authStatus\n/, to: 'return .notDetermined\n' },
    { file: 'ManageSubscriptionsHelper.swift', from: /typealias ClosureType =[^]*?openURLMethod\(.*\n/, to: 'application.open(url)\n' },
  ],
  // Its button takes a picture, a font and its words from the part in Objective-C, which we have in Swift and without them.
  'googlesignin-ios': [
    { file: 'GoogleSignInButton.swift', from: /fatalError\("Unable to load Google icon image url[^\n]*/g, to: 'return Image(uiImage: UIGraphicsImageRenderer(size: CGSize(width: 18, height: 18)).image { _ in NSAttributedString(string: "G", attributes: [.font: UIFont.boldSystemFont(ofSize: 17), .foregroundColor: UIColor.systemBlue]).draw(at: CGPoint(x: 2, y: -1)) })' },
    { file: 'GoogleSignInButtonStrings.swift', from: /key: (\w+), text: "No translation"/g, to: 'key: $1, text: $1' },
    { file: 'GoogleSignInButton.swift', from: /, let dataProvider = CGDataProvider\(filename: fontURL\.path\),[^]*?return CTFontManagerRegisterGraphicsFont\(newFont, nil\)/, to: ' else { return false }\n    return CTFontManagerRegisterFontsForURL(fontURL as CFURL, .process, nil)' },
  ],
  // These are about what an extension declares, which only Objective-C lets a class change.
  kingfisher: [
    { file: 'ImageView+Kingfisher.swift', from: /func shouldPreloadAllAnimation\(\) -> Bool \{ return true \}/, to: 'func shouldPreloadAllAnimation() -> Bool { return !(self is AnimatedImageView) }' },
    { file: 'AnimatedImageView.swift', from: /override func shouldPreloadAllAnimation\(\) -> Bool \{\s*return false\s*\}/, to: '' },
  ],
  // Its formatter is only left out where Foundation can't cut a text by an `NSRange`, which the browser's can.
  phonenumberkit: [{ file: 'PartialFormatter.swift', from: /#if canImport\(ObjectiveC\)/, to: '#if true' }],
  // A view can't be made from its class alone when that is only known as the app runs.
  eureka: [
    { file: 'HeaderFooterView.swift', from: /return ViewType\(\)/, to: 'return (ViewType.self == UIView.self ? UIView() : UITableViewHeaderFooterView(reuseIdentifier: nil)) as! ViewType' },
    // A section hears from Objective-C when its list of rows changes. Here the list says so itself.
    { file: 'Section.swift', from: /@objc dynamic private var _rows = NSMutableArray\(\)\s*var rows: NSMutableArray \{[^}]*\}/, to: 'private(set) lazy var rows = _WatchedRows { [unowned self] in observeValue(forKeyPath: "_rows", of: self, change: $0, context: nil) }' },
    { file: 'Form.swift', from: /@objc dynamic private var _sections = NSMutableArray\(\)\s*var sections: NSMutableArray \{[^}]*\}/, to: 'private(set) lazy var sections = _WatchedRows { [unowned self] in observeValue(forKeyPath: "_sections", of: self, change: $0, context: nil) }' },
    { file: 'Section.swift', from: /addObserver\(self, forKeyPath: "_rows"[^)]*\)/, to: '' },
    { file: 'Form.swift', from: /addObserver\(self, forKeyPath: "_sections"[^)]*\)/, to: '' },
    { file: 'Section.swift', from: /removeObserver\(self, forKeyPath: "_rows"\)\s*_rows\.removeAllObjects\(\)/, to: '' },
    { file: 'Form.swift', from: /removeObserver\(self, forKeyPath: "_sections"\)\s*_sections\.removeAllObjects\(\)/, to: '' },
    { file: 'Section.swift', from: '_rows = []', to: 'rows.setArray([])' },
    { file: 'Form.swift', from: '_sections = []', to: 'sections.setArray([])' },
    { file: 'Section.swift', from: /$/, to: `
/// Says each change as key-value observing does.
final class _WatchedRows: NSMutableArray, @unchecked Sendable {
    private let changed: ([NSKeyValueChangeKey: Any]) -> Void
    init(_ changed: @escaping ([NSKeyValueChangeKey: Any]) -> Void) {
        self.changed = changed
        super.init(elements: [])
    }
    private func say(_ kind: NSKeyValueChange, _ index: Int, old: [Any]? = nil, new: [Any]? = nil) {
        var change: [NSKeyValueChangeKey: Any] = [.kindKey: NSNumber(value: kind.rawValue), .indexesKey: IndexSet(integer: index)]
        change[.oldKey] = old
        change[.newKey] = new
        changed(change)
    }
    override func add(_ anObject: Any) { insert(anObject, at: count) }
    override func addObjects(from otherArray: [Any]) { otherArray.forEach(add) }
    override func insert(_ anObject: Any, at index: Int) {
        super.insert(anObject, at: index)
        say(.insertion, index, new: [anObject])
    }
    override func removeObject(at index: Int) {
        let old = object(at: index)
        super.removeObject(at: index)
        say(.removal, index, old: [old])
    }
    override func removeObjects(in otherArray: [Any]) {
        for index in elements.indices.reversed() where otherArray.contains(where: { $0 as AnyObject === elements[index] as AnyObject }) { removeObject(at: index) }
    }
    override func removeObjects(in range: NSRange) {
        for index in (range.location..<(range.location + range.length)).reversed() { removeObject(at: index) }
    }
    override func remove(_ anObject: Any) { removeObjects(in: [anObject]) }
    override func removeLastObject() { if count > 0 { removeObject(at: count - 1) } }
    override func removeAllObjects() { removeObjects(in: NSRange(location: 0, length: count)) }
    override func replaceObject(at index: Int, with anObject: Any) {
        let old = object(at: index)
        super.replaceObject(at: index, with: anObject)
        say(.replacement, index, old: [old], new: [anObject])
    }
    override func setArray(_ otherArray: [Any]) {
        let old = elements
        super.setArray(otherArray)
        changed([.kindKey: NSNumber(value: NSKeyValueChange.setting.rawValue), .oldKey: old, .newKey: otherArray])
    }
}
` },
    // It reads what was typed into memory of another kind.
    { file: 'FieldRow.swift', from: /let value: AutoreleasingUnsafeMutablePointer<AnyObject\?> = AutoreleasingUnsafeMutablePointer<AnyObject\?>\.init\(unsafePointer\)/g, to: 'let value = UnsafeMutablePointer<AnyObject?>.allocate(capacity: 1); value.initialize(to: nil); defer { value.deinitialize(count: 1).deallocate() }' },
    { file: 'TextAreaRow.swift', from: /let value: AutoreleasingUnsafeMutablePointer<AnyObject\?> = AutoreleasingUnsafeMutablePointer<AnyObject\?>\.init\(UnsafeMutablePointer<T>\.allocate\(capacity: 1\)\)/g, to: 'let value = UnsafeMutablePointer<AnyObject?>.allocate(capacity: 1); value.initialize(to: nil); defer { value.deinitialize(count: 1).deallocate() }' },
    // Controllers and segues that are made from their class alone, for what a storyboard or a nib file would have.
    { file: 'Core.swift', from: /return VCType\.init\(nibName: nibName, bundle:.*/, to: 'return { () -> VCType in fatalError("\\(nibName): a browser can’t read nib files") }()' },
    { file: 'Core.swift', from: /let segue = segueClass\.init\([^)]*\)/, to: 'let segue: UIStoryboardSegue = { fatalError("\\(segueClass) can’t be made from its class alone") }()' },
  ],
  // What an object can watch, for the frameworks' own classes in a browser, which have more than one ancestor.
  'swift-navigation': [
    { file: 'NSObject+Observe.swift', from: /#if canImport\(ObjectiveC\)/, to: '#if true' },
    { file: 'NSObject+Observe.swift', from: /public import ObjectiveC/, to: 'public import Foundation' },
    { file: 'NSObject+Observe.swift', from: /extension NSObject \{/, to: 'extension _KeyValueCodingAndObserving {' },
    { file: 'NSObject+Observe.swift', from: /\bSelf\.tokensKey/g, to: 'tokensKey' },
    { file: 'NSObject+Observe.swift', from: /private static let tokensKey = malloc\(1\)!\n(\s*\})/, to: '$1\n  private nonisolated(unsafe) let tokensKey = malloc(1)!' },
  ],
  // A text can be stored in two ways here, and Foundation's own has to be told from the other.
  defaults: [
    { file: 'Defaults+Extensions.swift', from: /(extension String: Defaults\.Serializable \{\n)/, to: '$1\tpublic static var bridge: Defaults.TopLevelCodableBridge<String> { Defaults.TopLevelCodableBridge() }\n' },
  ],
  // A label's properties can't be reached by name.
  marqueelabel: [
    { file: 'MarqueeLabel.swift', from: /for prop in properties \{[^}]*\}/, to: `_ = properties
        sublabel.baselineAdjustment = super.baselineAdjustment
        sublabel.isEnabled = super.isEnabled
        sublabel.isHighlighted = super.isHighlighted
        sublabel.highlightedTextColor = super.highlightedTextColor
        sublabel.textAlignment = super.textAlignment
        sublabel.isUserInteractionEnabled = super.isUserInteractionEnabled
        sublabel.adjustsFontSizeToFitWidth = super.adjustsFontSizeToFitWidth
        sublabel.minimumScaleFactor = super.minimumScaleFactor
        sublabel.lineBreakMode = super.lineBreakMode
        sublabel.numberOfLines = super.numberOfLines
        sublabel.contentMode = super.contentMode` },
  ],
  // Its own engine needs a raw connection. The other one uses URLSession, which has WebSockets here.
  starscream: [{ file: 'WebSocket.swift', from: /(tvOS 13\.0, \*\)), !useCustomEngine \{/, to: '$1 {' }],
  // This stops everything until something has happened, and in a browser nothing happens until it goes on.
  promisekit: [
    { file: 'hang.swift', from: /var context = CFRunLoopSourceContext\(\)[^]*?CFRunLoopRemoveSource\([^)]*\)/, to: '_ = runLoopMode\n        fatalError("A browser can’t wait for a promise with hang()")' },
  ],
  // On an iPhone it changes classes as the app runs. What that is for is done in shims/Packages/RxCocoaRuntime and
  // src/generate/proxies.ts as far as it goes. UIKit's objects aren't Foundation's here, so what holds for those is said again.
  rxswift: [
    { file: 'NSObject+Rx.swift', from: /\b(self\.)?base\.rx\./g, to: 'Reactive($1base).' },
    // Only a protocol of Objective-C counts as a class itself.
    { file: 'DelegateProxyType.swift', from: /,\s*DelegateProxy\.Delegate: AnyObject/g, to: '' },
    { file: 'DelegateProxyType.swift', from: 'proxy === DelegateProxy.currentDelegate(', to: 'proxy === DelegateProxy._currentDelegate(' },
    { file: 'DelegateProxy.swift', from: 'import RxSwift', to: 'import RxSwift\n    import UIKit' },
    { file: 'DelegateProxy.swift', from: /(self\.)?_forwardToDelegate\?\.responds\(to: (\w+)\)/g, to: '$1_forwardToDelegate.map { _answers($$0, $2) }' },
    ...['ControlTarget.swift', 'UIGestureRecognizer+Rx.swift'].map(file => ({ file, from: /let method = (?:self\.)?method\(for: ((?:self\.)?selector)\)/g, to: 'let method: Selector? = $1' })),
    { file: 'RxCocoaObjCRuntimeError+Extensions.swift', from: /let error = self as NSError[^]*?(?=return RxCocoaObjCRuntimeError\.unknown\()/, to: '' },
    ...['Point', 'Rect', 'Size'].map(name => ({
      file: 'KVORepresentable+CoreGraphics.swift', from: new RegExp(`if strcmp\\(KVOValue\\.objCType, CG${name}Type\\)[^]*?self = typedValue`),
      to: `guard KVOValue == NSValue(cg${name}: KVOValue.cg${name}Value) else { return nil }\n        self = KVOValue.cg${name}Value`,
    })),
    { file: 'NSObject+Rx.swift', from: /#if SWIFT_PACKAGE && !DISABLE_SWIZZLING[^\n]*/, to: '#if SWIFT_PACKAGE' },
    { file: 'NSObject+Rx.swift', from: /!DISABLE_SWIZZLING\b/g, to: 'false' },
    ...['NSObject+Rx.swift', 'NSObject+Rx+KVORepresentable.swift', 'NSObject+Rx+RawRepresentable.swift'].map(file => ({ file, from: /\bBase: NSObject\b/g, to: 'Base: _KeyValueCodingAndObserving' })),
    { file: 'NSObject+Rx.swift', from: /^(?=[^]*\bReactive\b)/, to: 'import UIKit\n' },
    { file: 'NSObject+Rx.swift', from: /(\bReactive\b[^]*)$/, to: `$1
extension UIResponderBase: ReactiveCompatible {}
extension UINavigationItem: ReactiveCompatible {}
extension NSTextStorage: ReactiveCompatible {}

public extension Reactive where Base: _KeyValueCodingAndObserving {
    func observeWeakly<Value>(_ type: Value.Type, _ keyPath: String, options: KeyValueObservingOptions = [.new, .initial]) -> Observable<Value?> {
        observe(type, keyPath, options: options, retainSelf: false)
    }
}

public extension Reactive where Base: AnyObject {
    var deallocating: Observable<Void> { deallocated }
    func sentMessage(_ selector: Selector) -> Observable<[Any]> { methodInvoked(selector) }
    func methodInvoked(_ selector: Selector) -> Observable<[Any]> {
        print("[demo] RxCocoa can’t see calls of \\(selector) in a browser, so what waits for them never happens.")
        return .never()
    }
}
` },
    { file: 'UIScrollView+Rx.swift', from: /castOrThrow\(NSValue\.self, (value\[2\])\)\s*guard let rawPointer = targetContentOffsetValue\.pointerValue/, to: 'castOrThrow(UInt.self, $1)\n\n                guard let rawPointer = UnsafeMutableRawPointer(bitPattern: targetContentOffsetValue)' },
    { file: 'RxScrollViewDelegateProxy.swift', from: /(self\.)?_forwardToDelegate\?\.scrollViewDidScroll/, to: '($1_forwardToDelegate as? UIScrollViewDelegate)?.scrollViewDidScroll' },
  ],
  inputbaraccessoryview: [
    // An attachment only has the picture it was given here.
    { file: 'InputTextView.swift', from: /attachment\.image\(forBounds:[^()]*\)/g, to: 'Optional<UIImage>.none' },
  ],
  // A text field's placeholder is set along with its attributed one here, which would set the other again and again.
  skyfloatinglabeltextfield: [{ file: 'SkyFloatingLabelTextField.swift', from: /(\bvar placeholder: String\? \{\s*didSet \{)/, to: '$1\n            if oldValue == placeholder { return }' }],
  // It writes points as texts, `{0, 5}`, for UIKit to read, and puts what it made of them into objects.
  nvactivityindicatorview: [
    // A layout sets the frame of a view here, and its bounds follow without a word.
    { file: 'NVActivityIndicatorView.swift', from: /public override var bounds: CGRect \{/, to: 'public override var frame: CGRect {\n        didSet { if oldValue.size != frame.size && isAnimating { setUpAnimation() } }\n    }\n\n    $&' },
    { file: 'NVActivityIndicatorView.swift', from: /layer\.sublayers\?\.removeAll\(\)|layer\.sublayers = nil/g, to: 'layer.sublayers?.forEach { $$0.removeFromSuperlayer() }' },
    { file: 'NVActivityIndicatorAnimationAudioEqualizer.swift', from: 'CAKeyframeAnimation()', to: 'CAKeyframeAnimation(keyPath: nil)' },
    { file: 'NVActivityIndicatorAnimationBallTrianglePath.swift', from: /let values = NSMutableArray\(capacity: \d+\)/, to: 'var values: [Any] = []' },
    { file: 'NVActivityIndicatorAnimationBallTrianglePath.swift', from: /let point = (?:NSCoder\.cgPoint\(for: |CGPointFromString\()(.*)\)\n/, to: 'let numbers = $1.split { "{}, ".contains($0) }.compactMap { Double($0) }, point = CGPoint(x: numbers[0], y: numbers[1])\n' },
    { file: 'NVActivityIndicatorAnimationBallTrianglePath.swift', from: /values\.add\(NSValue\(caTransform3D: (.*)\)\)\n/, to: 'values.append($1)\n' },
    { file: 'NVActivityIndicatorAnimationBallTrianglePath.swift', from: 'animation.values = values as [AnyObject]', to: 'animation.values = values' },
  ],
  // It lets go of a message with UIKit's physics, which the browser's UIKit doesn't have. This is as much of it as the file asks for.
  swiftmessages: [
    // A view is no NSObject here.
    ...['AccessibleMessage.swift', 'MaskingView.swift', 'MessageView.swift'].map(file => ({ file, from: /\bNSObject\b/g, to: 'UIView' })),
    // It takes the first of these that is there, and in a browser each seems to be.
    { file: 'NSBundle+Extensions.swift', from: '"SwiftMessages_SwiftMessages",', to: '' },
    { file: 'AccessibleMessage.swift', from: 'import Foundation', to: 'import UIKit' },
    { file: 'Presenter.swift', from: 'var elements: [NSObject]', to: 'var elements: [UIView]' },
    { file: 'SwiftMessages.swift', from: 'T.description()', to: 'String(reflecting: T.self)' },
    { file: 'PhysicsPanHandler.swift', from: /^(?=[^]*\bUIDynamicAnimator\b)([^]*)$/, to: `$1
class UIDynamicBehavior {
    var action: (() -> Void)?
    func step(_ time: CGFloat) {}
}

final class UIDynamicItemBehavior: UIDynamicBehavior {
    var allowsRotation = true
    private weak var item: UIView?
    private var speed = CGPoint.zero, turning: CGFloat = 0
    init(items: [UIView]) { item = items.first }
    func addLinearVelocity(_ velocity: CGPoint, for item: UIView) { speed.x += velocity.x; speed.y += velocity.y }
    func addAngularVelocity(_ velocity: CGFloat, for item: UIView) { turning += velocity }
    override func step(_ time: CGFloat) {
        guard let item, speed != .zero || turning != 0 else { return }
        item.center = CGPoint(x: item.center.x + speed.x * time, y: item.center.y + speed.y * time)
        item.transform = item.transform.rotated(by: turning * time)
    }
}

final class UIAttachmentBehavior: UIDynamicBehavior {
    var anchorPoint: CGPoint
    private weak var item: UIView?
    private let offset: UIOffset
    init(item: UIView, offsetFromCenter offset: UIOffset, attachedToAnchor point: CGPoint) {
        self.item = item
        self.offset = offset
        anchorPoint = point
    }
    override func step(_ time: CGFloat) { item?.center = CGPoint(x: anchorPoint.x - offset.horizontal, y: anchorPoint.y - offset.vertical) }
}

final class UIDynamicAnimator {
    private var behaviors: [UIDynamicBehavior] = []
    private var timer: Timer?
    init(referenceView: UIView) {
        timer = Timer.scheduledTimer(withTimeInterval: 1 / 60, repeats: true) { [weak self] timer in
            guard let self else { return timer.invalidate() }
            for behavior in self.behaviors {
                behavior.step(1 / 60)
                behavior.action?()
            }
        }
    }
    func addBehavior(_ behavior: UIDynamicBehavior) { behaviors.append(behavior) }
    func removeBehavior(_ behavior: UIDynamicBehavior) { behaviors.removeAll { $0 === behavior } }
    func removeAllBehaviors() { behaviors = [] }
    deinit { timer?.invalidate() }
}
` },
  ],
}
edits['lottie-spm'] = edits['lottie-ios']!
edits['purchases-ios-spm'] = edits['purchases-ios']!

/** A file of a package from the web, with what has to be different in a browser. */
export const edited = (identity: string, file: string, text: string): string =>
  (edits[identity] ?? []).filter(one => file.endsWith(`/${one.file}`)).reduce((now, { from, to }) => now.replace(from, to), text)

const wipe = (text: string) => text.replace(/[^\n]/g, ' ')
/** Where what opens at a place in blanked code closes again. */
export const endOf = (code: string, open: number) => {
  let depth = 0
  for (let i = open; i < code.length; i++) {
    if (code[i] === '{') depth++
    else if (code[i] === '}' && !--depth) return i + 1
  }
  return code.length
}

/** What is another name for something else in a browser. */
const twins = { CGFloat: 'Double', NSDate: 'Date', CFString: 'String' }

/**
 * In a browser `CGFloat` is another name for `Double`, so a module can't say how each of them does something.
 * What it says about `Double` stays.
 */
export function withoutTwins(files: Map<string, string | Uint8Array>): void {
  for (const [twin, type] of Object.entries(twins)) withoutTwin(files, twin, type)
}

/** Takes what an extension says out when one of the type it stands for says the same: a member, or that it conforms to a protocol. */
function withoutTwin(files: Map<string, string | Uint8Array>, twin: string, type: string): void {
  const swift = [...files].filter((file): file is [string, string] => file[0].endsWith('.swift') && typeof file[1] === 'string')
  if (!swift.some(([, text]) => new RegExp(`extension\\s+(?:\\w+\\.)?${twin}\\b`).test(text))) return
  const codes = swift.map(([name, text]) => [name, blank(text)] as const)
  const members = (of: string) => codes.flatMap(([file, code]) => [...code.matchAll(new RegExp(`\\bextension\\s+(?:CoreGraphics\\.|Foundation\\.|Swift\\.)?${of}\\s*(?::[^{]*)?\\{`, 'g'))].flatMap(match => {
    const start = match.index + match[0].length, inside = ownMembers(code.slice(start, endOf(code, start - 1) - 1))
    return [...inside.matchAll(/^[ \t]*((?:(?:@\w+(?:\([^()\n]*\))?|public|internal|private|fileprivate|static|mutating|prefix|postfix|infix)[ \t\n]+)*)((?:func|var|init)\b[^{}=]*)\{/gm)].map(one => {
      const at = start + one.index, open = at + one[0].length - 1, end = endOf(code, open)
      return {
        file, at, end, head: one[2]!, body: code.slice(open, end), isPrivate: /private/.test(one[1]!),
        said: `${/static/.test(one[1]!)}${one[2]!.replace(new RegExp(`\\b${twin}\\b`, 'g'), type).replace(new RegExp(`(?<=[-:>(\\[ ])Self\\b`, 'g'), type).replace(/\s+/g, '')}`,
      }
    })
  }))
  const about = (code: string, type: string) => [...code.matchAll(new RegExp(`^[ \\t]*(?:@[\\w() ]+\\s+)*(?:public\\s+|internal\\s+|fileprivate\\s+|private\\s+)?extension\\s+(?:CoreGraphics\\.|Foundation\\.|Swift\\.)?${type}\\s*(:\\s*([^{]+))\\{`, 'gm'))]
    .map(match => ({ at: match.index, open: match.index + match[0].length - 1, clause: match[1]!, end: endOf(code, match.index + match[0].length - 1), protocols: match[2]!.split(/\bwhere\b/)[0]!.split(',').map(name => name.trim()) }))

  const known = members(type), other = [twin, ...known.flatMap(one => new RegExp(`^(?:var|func)\\s+(\\w+).*(?::|->)\\s*${twin}\\s*$`, 's').exec(one.head)?.[1] ?? [])].join('|'), gone: { file: string, at: number, end: number }[] = [], stay: typeof known = []
  for (const one of members(twin)) {
    const same = known.filter(other => other.said === one.said && (!other.isPrivate || other.file === one.file))
    if (!same.length) continue
    const asking = same.filter(one => asks(one, other))
    if (!asking.length) { gone.push(one); continue }
    // The type only hands this on to its twin, which would now be itself, for ever: the twin's is the one that does it.
    stay.push(one)
    // If each hands it on to the other, or not everyone could see what stays, the compiler says that there are two. So it
    // does if only one of several in an `#if` hands it on.
    if (asking.length === same.length && !asks(one, type) && same.every(other => !one.isPrivate || other.isPrivate)) gone.push(...same)
  }
  const others = new Set(codes.flatMap(([, code]) => about(code, type).flatMap(one => one.protocols)))
  for (const [file, code] of codes) {
    for (const { at, open, end, clause, protocols } of about(code, twin)) {
      if (!protocols.every(one => others.has(one))) continue
      gone.push(stay.some(one => one.file === file && one.at > at && one.at < end) ? { file, at: open - clause.length, end: open } : { file, at, end })
    }
  }
  for (const [name, text] of swift) {
    const now = gone.filter(one => one.file === name).reduce((now, { at, end }) => now.slice(0, at) + wipe(now.slice(at, end)) + now.slice(end), text)
    if (now !== text) files.set(name, now)
  }
}

/** Whether a member's code asks another type for the same member, as in `Double(CGFloat(self).rounded(toPlaces: 2))`. `other` is that type, `|` and what gives one. */
function asks({ head, body }: { head: string, body: string }, other: string): boolean {
  if (!new RegExp(`\\b(?:${other})\\b`).test(body)) return false
  const [, kind, name = ''] = /^(func|var|init)\s*(`?\w+`?|[^\s\w(]+)?/.exec(head)!
  if (kind === 'var') return new RegExp(`\\.\\s*${name}\\b`).test(body)
  // An operator, which stands between two values.
  if (kind === 'func' && !/\w/.test(name)) return body.split(/[\w\s()[\]{},;:"'`@#$\\]+/).includes(name)
  const own = argumentsAt(head, head.indexOf('(')).labels
  // A type is also made from much else without a label. Only from the same value it is the same question.
  const same = /^(?:_:)+$/.test(own) ? `\\(\\s*${[...head.matchAll(/(\w+)\s*:/g)].map(match => match[1]).join('\\s*,\\s*')}\\s*\\)` : '\\('
  return [...body.matchAll(kind === 'init' ? new RegExp(`\\b(?:${other})(?:\\s*\\.\\s*init)?\\s*(?=${same})`, 'g') : new RegExp(`\\.\\s*${name}\\s*(?=[({])`, 'g'))]
    .some(match => fits(body, match.index + match[0].length, own))
}

/** Whether what a call at a place in blanked code hands on is for a function with these labels. Closures may stand behind the brackets, without theirs. */
export function fits(code: string, open: number, labels: string): boolean {
  const { labels: given, end } = code[open] === '(' ? argumentsAt(code, open) : { labels: '', end: open }
  return given === labels || labels.startsWith(given) && /^\s*\{/.test(code.slice(end, end + 200))
}

/** The labels of what stands in brackets at a place in blanked code, `_:for:` for `(a, for: b)` as for `(_ a: Int, for b: Int)`, and where it ends. */
export function argumentsAt(code: string, open: number): { labels: string, end: number } {
  const { parts, end } = partsAt(code, open)
  return { labels: parts.map(({ text }) => `${/^\s*(`?\w+`?)(?:\s+`?\w+`?)?\s*:/.exec(text)?.[1] ?? '_'}:`).join(''), end }
}

/** What stands between the commas in brackets at a place in blanked code, each with its place, and where the brackets end. */
export function partsAt(code: string, open: number): { parts: { text: string, at: number }[], end: number } {
  const inside: string[] = [], parts: { text: string, at: number }[] = []
  let from = open + 1, i = open
  const add = () => { const text = code.slice(from, i); if (text.trim()) parts.push({ text, at: from }); from = i + 1 }
  for (; i < code.length; i++) {
    const letter = code[i]!
    // Two types can stand in `<>`. Behind anything but a type's name, it is about which is less, or moves bits as in `1 << 3`.
    if ('([{'.includes(letter) || (letter === '<' && /\b_*[A-Z]\w*<[^\s<=]$/.test(code.slice(Math.max(0, i - 80), i + 2)))) inside.push(letter)
    else if (letter === '>' && inside.at(-1) === '<' && code[i - 1] !== '-') inside.pop()
    else if (letter === ',' && inside.length === 1) add()
    else if (')]}'.includes(letter)) {
      while (inside.pop() === '<');
      if (!inside.length) break
    }
  }
  add()
  return { parts, end: i + 1 }
}

/** Blanks what stands inside further braces, so that what is left are a type's own members. */
export function ownMembers(code: string): string {
  let depth = 0
  return [...code].map(letter => {
    if (letter === '}') depth--
    const now = depth > 0 && letter !== '\n' ? ' ' : letter
    if (letter === '{') depth++
    return now
  }).join('')
}

/** An extension can only override what is Objective-C's. A description says something to developers, so it can go. */
export function withoutDescriptions(source: string): string {
  if (!/\boverride\b/.test(source)) return source
  const code = blank(source)
  for (const match of [...code.matchAll(/^[ \t]*(?:\w+\s+)*?extension\s+[\w.]+[^{}]*\{/gm)].reverse()) {
    const start = match.index + match[0].length, inside = code.slice(start, endOf(code, start - 1))
    for (const one of [...inside.matchAll(/(?:\b(?:public|open)\s+)?\boverride\s+(?:(?:public|open)\s+)?var\s+(?:debugD|d)escription\s*:\s*String\s*\{/g)].reverse()) {
      // Not one of a class that is declared inside the extension.
      const before = inside.slice(0, one.index)
      if (before.split('{').length !== before.split('}').length) continue
      const at = start + one.index, end = endOf(code, at + one[0].length - 1)
      source = source.slice(0, at) + wipe(source.slice(at, end)) + source.slice(end)
    }
  }
  return source
}

interface OwnClass { file: string, name: string, parent: string, /** Where its words start, behind the brace that opens it, and where it ends. */ from: number, at: number, end: number, code: string }
interface Change { file: string, at: number, length: number, text: string }

const classesIn = (files: Map<string, string | Uint8Array>): OwnClass[] => [...files].flatMap(([file, text]) => {
  if (!file.endsWith('.swift') || typeof text !== 'string' || !/\bclass\b/.test(text)) return []
  const code = blank(text)
  return [...code.matchAll(/\bclass\s+(\w+)(?:\s*<(?:[^<>{]|<[^<>{]*>)*>)?\s*:\s*([\w.]+)[^{;}]*\{/g)].map(match => (
    { file, name: match[1]!, parent: match[2]!.split('.').at(-1)!, from: match.index, at: match.index + match[0].length, end: endOf(code, match.index + match[0].length - 1), code }))
})

/** Whether a word such as `open` stands before what starts at a place. */
const says = (word: string, code: string, at: number) => new RegExp(`(?<![.\\w])(?:${word})\\s+(?:\\w+\\s+)*$`).test(code.slice(Math.max(0, at - 200), at))

/** The words before each `init` of a class itself (not a value on the line above, as in `= .required`), where they are, its labels and its types. */
const initsOf = (one: OwnClass) => [...ownMembers(one.code.slice(one.at, one.end)).matchAll(/((?<![.\w])(?:(?:public|open|package|internal|private|fileprivate|override|required|convenience|nonisolated|dynamic|final)\s+)+)?(?<!\.)\binit[?!]?\s*(?:<[^>(]*>\s*)?(?=\()/g)].map(match => {
  const open = one.at + match.index + match[0].length
  return { words: match[1] ?? '', at: one.at + match.index, labels: argumentsAt(one.code, open).labels, types: typesAt(one.code, open) }
})
/** The types in brackets, without what they are part of: `CellStyle,String?` for `(style: UITableViewCell.CellStyle, id: String? = nil)`. */
const typesAt = (code: string, open: number) => partsAt(code, open).parts
  .map(({ text }) => text.replace(/^[^:]*:/, '').replace(/=.*$/s, '').trim().replace(/^.*\./, '').replace('UITableViewCellStyle', 'CellStyle').replace('!', '?')).join()

/** Makes an `init` of a class a required one, whether or not it says that it overrides. Whoever can have a class of its kind has to see it. */
function required(one: OwnClass, { words, at }: { words: string, at: number }): Change {
  let text = /\boverride\b/.test(words) ? words.replace(/\boverride\b/, 'required') : `${words}required `
  text = text.replace(/\b(?:file)?private[ \t]*/, '')
  if (says('open', one.code, one.from) && !/\b(?:open|public)\b/.test(text)) text = `public ${text}`
  return { file: one.file, at, length: words.length, text }
}

/** Makes changes that were all found in the same text. */
function change(files: Map<string, string | Uint8Array>, changes: Change[]): void {
  for (const { file, at, length, text } of changes.sort((a, b) => b.at - a.at)) {
    const now = files.get(file) as string
    files.set(file, now.slice(0, at) + text + now.slice(at + length))
  }
}

/**
 * The classes of all modules that come from one of Apple's in a table, each with what the browser's frameworks make it
 * with. The class above one can be another module's.
 */
function madeFromClass(sources: Map<string, string | Uint8Array>[], roots: Record<string, string>): (OwnClass & { module: number, maker: string })[] {
  const found = sources.flatMap((files, module) => classesIn(files).map(one => ({ ...one, module, seen: says('open', one.code, one.from) })))
  const names = new Set(found.map(one => `${one.module} ${one.name}`))
  // `typealias Cell = UICollectionViewCell & Reusable` can stand above a class as well.
  const others = sources.flatMap((files, module) => [...files].flatMap(([file, text]) => {
    if (!file.endsWith('.swift') || typeof text !== 'string' || !text.includes('typealias')) return []
    const code = ownMembers(blank(text))
    return [...code.matchAll(/\btypealias\s+(\w+)\s*=\s*([\w.]+)/g)]
      .map(match => ({ module, name: match[1]!, parent: match[2]!.split('.').at(-1)!, seen: says('public', code, match.index) }))
  })).filter(one => !names.has(`${one.module} ${one.name}`))
  for (const one of others) names.add(`${one.module} ${one.name}`)

  /** What makes each class, by its module and its name, and by its name alone for what other modules can build on. */
  const makers = new Map(Object.entries(roots))
  // A class of the module's own comes before another module's of that name.
  const above = ({ module, parent }: { module: number, parent: string }) => makers.get(names.has(`${module} ${parent}`) ? `${module} ${parent}` : parent)
  for (let size = -1; size !== makers.size;) {
    size = makers.size
    for (const one of [...found, ...others]) {
      const maker = above(one)
      if (!maker || one.name in roots) continue
      makers.set(`${one.module} ${one.name}`, maker)
      if (one.seen) makers.set(one.name, maker)
    }
  }
  return found.flatMap(one => { const maker = above(one); return maker && !(one.name in roots) ? [{ ...one, maker }] : [] })
}

/**
 * An `init` that a class has to have here, and that stops the app when it is used, as one that is missing does on an
 * iPhone. Where the class has one of its own that can be called the same way, as `Ring()` with `init(width: CGFloat = 2)`,
 * Swift takes that.
 */
const missing = (one: OwnClass, maker: string, says: string) => `@_disfavoredOverload ${isShared(one)}required ${maker} { fatalError("${one.name} ${says}") }`
const isShared = (one: OwnClass) => says('open|public', one.code, one.from) ? 'public ' : ''

const layers = Object.fromEntries(['CALayer', 'CAShapeLayer', 'CAGradientLayer', 'CATextLayer', 'CAReplicatorLayer', 'CAEmitterLayer', 'CAScrollLayer', 'CATiledLayer', 'CATransformLayer',
  'AVPlayerLayer', 'AVCaptureVideoPreviewLayer', 'AVSampleBufferDisplayLayer'].map(name => [name, 'init()']))

/**
 * The browser's Core Animation makes a layer from its class alone, which Swift only allows for a class that promises
 * `init()`. One that needs more to be made gets one that says so when it is tried, as Objective-C does.
 */
export function withEmptyLayers(sources: Map<string, string | Uint8Array>[]): void {
  const found = madeFromClass(sources, layers)
  sources.forEach((files, module) => change(files, found.filter(one => one.module === module).flatMap(one => {
    // `init(layer:)` and `init(coder:)` alone still leave the inherited one out.
    const all = initsOf(one), empty = all.find(init => !init.labels)
    // CALayer's own is a required one here, because its class makes the layer that is drawn.
    if (empty) return /\brequired\b/.test(empty.words) ? [] : [required(one, empty)]
    if (!all.some(init => !/\bconvenience\b/.test(init.words))) return []
    return [{ file: one.file, at: one.at, length: 0, text: ` ${missing(one, 'init()', 'can’t be made without arguments')}; ${isShared(one)}override class var _canBeMadeEmpty: Bool { false };` }]
  })))
}

/** What a table, a collection or Core Data makes from a class it is given, each with what it makes it with. */
const fromClass: Record<string, string> = {
  UITableViewCell: 'init(style: UITableViewCell.CellStyle, reuseIdentifier: String?)', UITableViewHeaderFooterView: 'init(reuseIdentifier: String?)',
  UICollectionReusableView: 'init(frame: CGRect)', UICollectionViewCell: 'init(frame: CGRect)', UICollectionViewListCell: 'init(frame: CGRect)',
  TipUICollectionReusableView: 'init(frame: CGRect)', TipUICollectionViewCell: 'init(frame: CGRect)',
  UICollectionViewLayoutAttributes: 'init()', UICollectionViewLayoutInvalidationContext: 'init()', UICollectionViewFlowLayoutInvalidationContext: 'init()',
  NSManagedObject: 'init(entity: NSEntityDescription, insertInto context: NSManagedObjectContext?)',
}

/** The same goes for the cells of a table: `override init(style:reuseIdentifier:)` is a required one in a browser. */
export function withCellsThatCanBeMade(sources: Map<string, string | Uint8Array>[]): void {
  const found = madeFromClass(sources, fromClass)
  sources.forEach((files, module) => change(files, found.filter(one => one.module === module).flatMap(one => {
    const { maker } = one, all = initsOf(one), open = maker.indexOf('('), { labels } = argumentsAt(maker, open), types = typesAt(maker, open)
    // One with other types is another one.
    const same = all.filter(init => init.labels === labels && (init.types === types || /\boverride\b/.test(init.words)))
    // Core Data's other one is required as well, but comes with the first.
    const context = maker === fromClass.NSManagedObject ? all.filter(init => init.labels === 'context:' && init.types === 'NSManagedObjectContext') : []
    const changes = [...same, ...context].filter(init => !/\brequired\b/.test(init.words)).map(init => required(one, init))
    // One with an `init` of its own doesn't inherit any, and no table can make it, on an iPhone either.
    if (same.length || !all.some(init => !/\bconvenience\b/.test(init.words))) return changes
    return [...changes, { file: one.file, at: one.at, length: 0, text: ` ${missing(one, maker, `has no ${maker.replace(/(?: \w+)?: [\w.?]+(?:, )?/g, ':')}`)};` }]
  })))
}

/**
 * A class of Core Data's objects can be on the main actor on an iPhone, though what it overrides isn't: Objective-C
 * doesn't say so, and Core Data only calls it there. Swift's own classes have to say it. `isOnMain` tells of each module
 * whether that is where everything in it is unless told otherwise.
 */
export function withObjectsOnMain(sources: Map<string, string | Uint8Array>[], isOnMain: boolean[]): void {
  const maker = fromClass.NSManagedObject!, names = argumentsAt(maker, maker.indexOf('(')).labels
  // These work for any thread as a whole.
  const whole = 'whole', roots = { NSManagedObject: maker, ValueTransformer: whole, NSEntityMigrationPolicy: whole, NSPersistentContainer: whole }
  const found = madeFromClass(sources, roots).filter(one => {
    const words = /(?:@\w+(?:\([^()]*\))?\s+|\b(?:public|open|internal|private|fileprivate|package|final|nonisolated)\s+)*$/.exec(one.code.slice(Math.max(0, one.from - 400), one.from))![0]
    return !/\bnonisolated\b/.test(words) && (/@MainActor\b/.test(words) ? one.maker !== whole : isOnMain[one.module])
  })
  sources.forEach((files, module) => change(files, found.filter(one => one.module === module).flatMap(one => {
    if (one.maker === whole) return [{ file: one.file, at: one.from, length: 0, text: 'nonisolated ' }]
    const free = (words: string, at: number): Change[] => (/\bnonisolated\b|@MainActor\b/.test(words) ? [] : [{ file: one.file, at, length: 0, text: 'nonisolated ' }])
    const inits = initsOf(one).filter(init => init.labels === names || init.labels === 'context:'), body = ownMembers(one.code.slice(one.at, one.end))
    const changes = inits.flatMap(init => free(init.words, init.at))
    if (!inits.some(init => init.labels === names)) changes.push({ file: one.file, at: one.at, length: 0, text: ` ${isShared(one)}nonisolated required ${maker} { super.init(entity: entity, insertInto: context) };` })
    for (const match of body.matchAll(/(?<![.\w@])(?:(?:public|open|internal|final|class|nonisolated|override)\s+)*\boverride\s+(?:(?:public|open|internal|final|class|nonisolated)\s+)*(var|func)\s+[^{]*\{/g)) {
      const at = one.at + match.index, open = at + match[0].length
      if (/\bnonisolated\b/.test(match[0])) continue
      changes.push(...free(match[0], at))
      // What gives nothing back can still do what only the main actor may.
      if (match[1] === 'func' && !match[0].includes('->')) changes.push({ file: one.file, at: open, length: 0, text: `${/\bthrows\b/.test(match[0]) ? ' try' : ''} MainActor.assumeIsolated { () -> Void in` }, { file: one.file, at: endOf(one.code, open - 1) - 1, length: 0, text: '} ' })
    }
    return changes
  })))
}
