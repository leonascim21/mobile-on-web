// A browser stand-in for Crashlytics as it was before Firebase, which only comes as a finished program for
// iPhones. What an app reports goes nowhere.
import Foundation

public protocol CrashlyticsDelegate: NSObjectProtocol {
    func crashlyticsDidDetectReport(forLastExecution report: CLSReport)
    func crashlyticsDidDetectReport(forLastExecution report: CLSReport, completionHandler: @escaping (Bool) -> Void)
    func crashlyticsCanUseBackgroundSessions(_ crashlytics: Crashlytics) -> Bool
}

extension CrashlyticsDelegate {
    public func crashlyticsDidDetectReport(forLastExecution report: CLSReport) {}
    public func crashlyticsDidDetectReport(forLastExecution report: CLSReport, completionHandler: @escaping (Bool) -> Void) {}
    public func crashlyticsCanUseBackgroundSessions(_ crashlytics: Crashlytics) -> Bool { true }
}

/// There never is one: nothing here knows that the page has crashed.
open class CLSReport: NSObject {
    open var identifier: String { "" }
    open var customKeys: [AnyHashable: Any] { [:] }
    open var bundleVersion: String { "" }
    open var bundleShortVersionString: String { "" }
    open var dateCreated: Date { Date() }
    open var osVersion: String { "" }
    open var osBuildVersion: String { "" }
    open var isCrash: Bool { false }
    open var userIdentifier: String?
    open var userName: String?
    open var userEmail: String?
}

open class CLSStackFrame: NSObject {
    open var symbol: String?
    open var library: String?
    open var fileName: String?
    open var rawSymbol: String?
    open var lineNumber: UInt32 = 0
    open var offset: UInt64 = 0
    open var address: UInt64 = 0
}

open class Crashlytics: NSObject, @unchecked Sendable {
    private static let one = Crashlytics()

    public let apiKey = ""
    public let version = ""
    open var debugMode = false
    open weak var delegate: (any CrashlyticsDelegate)?

    @discardableResult open class func start(withAPIKey apiKey: String) -> Crashlytics { one }
    @discardableResult open class func start(withAPIKey apiKey: String, delegate: (any CrashlyticsDelegate)?) -> Crashlytics {
        one.delegate = delegate
        return one
    }
    open class func sharedInstance() -> Crashlytics { one }

    open func setUserIdentifier(_ identifier: String?) {}
    open func setUserName(_ name: String?) {}
    open func setUserEmail(_ email: String?) {}
    open func setObjectValue(_ value: Any?, forKey key: String) {}
    open func setIntValue(_ value: Int32, forKey key: String) {}
    open func setBoolValue(_ value: Bool, forKey key: String) {}
    open func setFloatValue(_ value: Float, forKey key: String) {}
    open func recordError(_ error: any Error) {}
    open func recordError(_ error: any Error, withAdditionalUserInfo userInfo: [String: Any]?) {}
    open func recordCustomExceptionName(_ name: String, reason: String?, frameArray: [CLSStackFrame]) {}
    open func logEvent(_ eventName: String) {}
    open func logEvent(_ eventName: String, attributes: [AnyHashable: Any]?) {}

    /// For trying it out. An app that asks to crash does.
    open func crash() { fatalError("The app asked Crashlytics to crash it") }
    open func throwException() { fatalError("The app asked Crashlytics to crash it") }
}

public func CLSLogv(_ format: String, _ arguments: CVaListPointer) {}
public func CLSNSLogv(_ format: String, _ arguments: CVaListPointer) { print(NSString(format: format, arguments)) }

/// What people do in the app, which nobody is told.
open class Answers: NSObject {
    open class func logSignUp(withMethod signUpMethodOrNil: String?, success signUpSucceededOrNil: NSNumber?, customAttributes: [String: Any]?) {}
    open class func logLogin(withMethod loginMethodOrNil: String?, success loginSucceededOrNil: NSNumber?, customAttributes: [String: Any]?) {}
    open class func logShare(withMethod shareMethodOrNil: String?, contentName: String?, contentType: String?, contentId: String?, customAttributes: [String: Any]?) {}
    open class func logInvite(withMethod inviteMethodOrNil: String?, customAttributes: [String: Any]?) {}
    open class func logPurchase(withPrice itemPriceOrNil: NSDecimalNumber?, currency: String?, success purchaseSucceededOrNil: NSNumber?, itemName: String?, itemType: String?, itemId: String?, customAttributes: [String: Any]?) {}
    open class func logLevelStart(_ levelNameOrNil: String?, customAttributes: [String: Any]?) {}
    open class func logLevelEnd(_ levelNameOrNil: String?, score: NSNumber?, success levelCompletedSuccesfullyOrNil: NSNumber?, customAttributes: [String: Any]?) {}
    open class func logAddToCart(withPrice itemPriceOrNil: NSDecimalNumber?, currency: String?, itemName: String?, itemType: String?, itemId: String?, customAttributes: [String: Any]?) {}
    open class func logStartCheckout(withPrice totalPriceOrNil: NSDecimalNumber?, currency: String?, itemCount: NSNumber?, customAttributes: [String: Any]?) {}
    open class func logRating(_ ratingOrNil: NSNumber?, contentName: String?, contentType: String?, contentId: String?, customAttributes: [String: Any]?) {}
    open class func logContentView(withName contentNameOrNil: String?, contentType: String?, contentId: String?, customAttributes: [String: Any]?) {}
    open class func logSearch(withQuery queryOrNil: String?, customAttributes: [String: Any]?) {}
    open class func logCustomEvent(withName eventName: String, customAttributes: [String: Any]?) {}
}
