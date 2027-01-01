import Foundation
import UIKit

/// Stands in the place of a delegate. What the delegate's protocol asks for is added to each class that comes from it when
/// an app is built, as there is no runtime here that could pass on any message.
open class _RXDelegateProxy: NSObject {
    public private(set) weak var _forwardToDelegate: AnyObject?
    private var kept: AnyObject?

    public override init() { super.init() }

    public func _setForwardToDelegate(_ forwardToDelegate: Any?, retainDelegate: Bool) {
        let object = forwardToDelegate.map { $0 as AnyObject }
        _forwardToDelegate = object
        kept = retainDelegate ? object : nil
    }

    public func hasWiredImplementation(for selector: Selector) -> Bool { false }
    public func voidDelegateMethodsContain(_ selector: Selector) -> Bool { true }
    open func _sentMessage(_ selector: Selector, withArguments arguments: [Any]) {}
    open func _methodInvoked(_ selector: Selector, withArguments arguments: [Any]) {}

    // The values of a message are objects on an iPhone, and those who get them turn them back.
    public static func _argument(_ value: Any?) -> Any { value ?? NSNull() }
    public static func _argument<Value: RawRepresentable>(_ value: Value) -> Any where Value.RawValue == Int { NSNumber(value: value.rawValue) }
    public static func _argument<Value: RawRepresentable>(_ value: Value) -> Any where Value.RawValue == UInt { value.rawValue }
    public static func _argument(_ value: NSRange) -> Any { NSValue(range: value) }
    public static func _argument<Value>(_ value: UnsafeMutablePointer<Value>) -> Any { UInt(bitPattern: value) }
}

/// Watches a property by its name.
open class _RXKVOObserver: NSObject {
    private weak var target: (any _KeyValueCodingAndObserving)?
    private var kept: AnyObject?
    private let keyPath: String
    private let callback: (Any?) -> Void

    public init(target: AnyObject, retainTarget: Bool, keyPath: String, options: NSKeyValueObservingOptions, callback: @escaping (Any?) -> Void) {
        self.target = target as? any _KeyValueCodingAndObserving
        self.keyPath = keyPath
        self.callback = callback
        super.init()
        if retainTarget { kept = target }
        self.target?.addObserver(self, forKeyPath: keyPath, options: options, context: nil)
    }

    open override func observeValue(forKeyPath keyPath: String?, of object: Any?, change: [NSKeyValueChangeKey: Any]?, context: UnsafeMutableRawPointer?) {
        callback(Self.boxed(change?[.newKey]))
    }

    // Numbers and what CoreGraphics has are objects in a change on an iPhone, and are looked for as such.
    private static func boxed(_ value: Any?) -> Any? {
        switch value {
        case let value as Bool: NSNumber(value: value)
        case let value as Int: NSNumber(value: value)
        case let value as Int32: NSNumber(value: value)
        case let value as Int64: NSNumber(value: value)
        case let value as UInt: NSNumber(value: value)
        case let value as UInt32: NSNumber(value: value)
        case let value as UInt64: NSNumber(value: value)
        case let value as CGPoint: NSValue(cgPoint: value)
        case let value as CGRect: NSValue(cgRect: value)
        case let value as CGSize: NSValue(cgSize: value)
        case let value as any RawRepresentable: boxed(value.rawValue)
        default: value
        }
    }

    open func dispose() {
        target?.removeObserver(self, forKeyPath: keyPath)
        target = nil
        kept = nil
    }
}

public func _answers(_ object: AnyObject, _ selector: Selector) -> Bool {
    (object as? NSObject)?.responds(to: selector) ?? (object as? UIResponderBase)?.responds(to: selector) ?? false
}
