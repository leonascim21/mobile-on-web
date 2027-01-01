// A browser stand-in for Apple's ProximityReader. A web page can't take a payment card, so `isSupported` is
// false, as on an iPhone that is too old, and whatever is asked of a reader ends with `unsupported`.
@_exported import Foundation

public final class PaymentCardReader: Sendable {
    public struct Options: Sendable {
        public var returnReadResultImmediately = false
        public var includeErrorInReadResult = false
        public init() {}
    }
    public struct Token: Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
    }
    public enum Event: Sendable {
        case notReady, updateProgress(Int), readyForTap, cardDetected, removeCard, readCompleted, readRetry, readCancelled, readNotCompleted
        case pinEntryRequested, pinEntryCompleted, userInterfaceDismissed
        public var name: String { String(describing: self) }
    }

    public static let isSupported = false
    public let options: Options
    /// Ends at once, as nothing will happen.
    public let events = AsyncStream<Event> { $0.finish() }
    public init(options: Options = .init()) { self.options = options }

    public var readerIdentifier: String { get async throws { throw PaymentCardReaderError.unsupported } }
    public func prepare(using token: Token) async throws -> PaymentCardReaderSession { throw PaymentCardReaderError.unsupported }
    public func isAccountLinked(using token: Token) async throws -> Bool { throw PaymentCardReaderError.unsupported }
    public func linkAccount(using token: Token) async throws { throw PaymentCardReaderError.unsupported }
    public func relinkAccount(using token: Token) async throws { throw PaymentCardReaderError.unsupported }
}

/// A reader that is ready. There never is one.
public final class PaymentCardReaderSession: Sendable {
    init() {}
    public func cancelRead() async throws -> Bool { false }
}

public enum PaymentCardReaderError: Error, LocalizedError, Sendable {
    case accountAlreadyLinked, accountDeactivated, accountLinkingCancelled, accountLinkingCheckFailed, accountLinkingFailed
    case accountLinkingRequiresiCloudSignIn, accountNotLinked, backgroundRequestNotAllowed, deviceBanned(Date?), emptyReaderToken
    case invalidMerchant, invalidReaderToken(String?), merchantBlocked, modelNotSupported, networkAuthenticationError, networkError
    case notAllowed, notReady, osVersionNotSupported, passcodeDisabled, prepareExpired, prepareFailed(String?), readerBusy, readerMemoryFull
    case requestInterrupted, serviceConnectionError, storeAndForwardNotAllowed, tokenExpired, unsupported, unknown(code: Int)

    public var errorName: String { String(describing: self) }
    public var errorDescription: String? {
        switch self {
        case .unsupported: "This device can’t accept contactless payments."
        default: "The payment card reader isn’t available (\(errorName))."
        }
    }
}
