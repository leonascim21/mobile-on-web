// A browser stand-in for Apple's IdentityLookup. Filtering messages and reporting calls is the work of extensions,
// which are not part of a demo, so nothing ever asks one.
@_exported import Foundation

// MARK: - Filtering messages

public enum ILMessageFilterAction: Int, Sendable {
    case none = 0, allow, junk, promotion, transaction
    public static var filter: ILMessageFilterAction { .junk }
}

public enum ILMessageFilterSubAction: Int, Sendable {
    case none = 0
    case transactionalOthers = 10000, transactionalFinance, transactionalOrders, transactionalReminders, transactionalHealth
    case transactionalWeather, transactionalCarrier, transactionalRewards, transactionalPublicServices
    case promotionalOthers = 20000, promotionalOffers, promotionalCoupons
}

open class ILMessageFilterExtension: NSObject {
    public override init() { super.init() }
}

open class ILMessageFilterExtensionContext: NSObject, @unchecked Sendable {
    override init() { super.init() }
    @preconcurrency open func deferQueryRequestToNetwork(completion: @escaping @Sendable (ILNetworkResponse?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completion(nil, ILMessageFilterError(.networkRequestFailed)) }
    }
    open func deferQueryRequestToNetwork() async throws -> ILNetworkResponse { throw ILMessageFilterError(.networkRequestFailed) }
}

open class ILNetworkResponse: NSObject {
    public let urlResponse: HTTPURLResponse
    public let data: Data
    init(urlResponse: HTTPURLResponse, data: Data) {
        self.urlResponse = urlResponse
        self.data = data
        super.init()
    }
}

open class ILMessageFilterQueryRequest: NSObject {
    override init() { super.init() }
    open var sender: String? { nil }
    open var messageBody: String? { nil }
    open var receiverISOCountryCode: String? { nil }
}
open class ILMessageFilterQueryResponse: NSObject {
    open var action: ILMessageFilterAction = .none
    open var subAction: ILMessageFilterSubAction = .none
    public override init() { super.init() }
}
@preconcurrency
public protocol ILMessageFilterQueryHandling: AnyObject {
    @preconcurrency func handle(
        _ queryRequest: ILMessageFilterQueryRequest, context: ILMessageFilterExtensionContext,
        completion: @escaping @Sendable (ILMessageFilterQueryResponse) -> Void
    )
}

open class ILMessageFilterCapabilitiesQueryRequest: NSObject {
    override init() { super.init() }
}
open class ILMessageFilterCapabilitiesQueryResponse: NSObject {
    public final var transactionalSubActions: [ILMessageFilterSubAction] = []
    public final var promotionalSubActions: [ILMessageFilterSubAction] = []
    public override init() { super.init() }
}
@preconcurrency
public protocol ILMessageFilterCapabilitiesQueryHandling: AnyObject {
    @preconcurrency func handle(
        _ capabilitiesQueryRequest: ILMessageFilterCapabilitiesQueryRequest, context: ILMessageFilterExtensionContext,
        completion: @escaping @Sendable (ILMessageFilterCapabilitiesQueryResponse) -> Void
    )
}

// MARK: - Reporting

public enum ILClassificationAction: Int, Sendable { case none = 0, reportNotJunk, reportJunk, reportJunkAndBlockSender }

open class ILCommunication: NSObject {
    override init() { super.init() }
    open var sender: String? { nil }
    open var dateReceived: Date { .distantPast }
}
open class ILCallCommunication: ILCommunication {}
open class ILMessageCommunication: ILCommunication {
    open var messageBody: String? { nil }
}

open class ILClassificationRequest: NSObject {
    override init() { super.init() }
}
open class ILCallClassificationRequest: ILClassificationRequest {
    open var callCommunications: [ILCallCommunication] { [] }
}
open class ILMessageClassificationRequest: ILClassificationRequest {
    open var messageCommunications: [ILMessageCommunication] { [] }
}

open class ILClassificationResponse: NSObject {
    public let action: ILClassificationAction
    open var userString: String?
    open var userInfo: [String: Any]?
    public init(action: ILClassificationAction) {
        self.action = action
        super.init()
    }
    public convenience init(classificationAction action: ILClassificationAction) { self.init(action: action) }
}

// MARK: - Looking callers up

public enum CallLookupExtensionStatus: Hashable, Sendable { case enabled, disabled }

public final class LiveCallerIDLookupManager: Sendable {
    public static let shared = LiveCallerIDLookupManager()
    public func status(forExtensionWithIdentifier identifier: String) -> CallLookupExtensionStatus { .disabled }
    public func refreshPIRParameters(forExtensionWithIdentifier identifier: String) async throws { throw CocoaError(.featureUnsupported) }
    public func refreshExtensionContext(forExtensionWithIdentifier identifier: String) async throws { throw CocoaError(.featureUnsupported) }
    public func reset(forExtensionWithIdentifier identifier: String) async throws { throw CocoaError(.featureUnsupported) }
    public func openSettings() async throws { throw CocoaError(.featureUnsupported) }
}

// MARK: - Errors

public let ILMessageFilterErrorDomain = ILMessageFilterError.errorDomain

public struct ILMessageFilterError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case system = 1, invalidNetworkURL = 2, networkURLUnauthorized = 3, networkRequestFailed = 4, redundantNetworkDeferral = 5

        /// Lets `catch ILMessageFilterError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? ILMessageFilterError)?.code == code }
    }
    public static var errorDomain: String { "ILMessageFilterErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: ILMessageFilterError, b: ILMessageFilterError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var system: Code { .system }
    public static var invalidNetworkURL: Code { .invalidNetworkURL }
    public static var networkURLUnauthorized: Code { .networkURLUnauthorized }
    public static var networkRequestFailed: Code { .networkRequestFailed }
    public static var redundantNetworkDeferral: Code { .redundantNetworkDeferral }
}
