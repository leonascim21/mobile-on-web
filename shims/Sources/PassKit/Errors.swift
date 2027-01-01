// The errors of PassKit, with Apple's domains and codes.
import Foundation

public let PKPassKitErrorDomain = "PKPassKitErrorDomain"
public struct PKPassKitError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownError = -1, invalidDataError = 1, unsupportedVersionError = 2, invalidSignature = 3, notEntitledError = 4

        /// Lets `catch PKPassKitError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? PKPassKitError)?.code == code }
    }
    public static var errorDomain: String { PKPassKitErrorDomain }
    public static var unknownError: Code { .unknownError }
    public static var invalidDataError: Code { .invalidDataError }
    public static var unsupportedVersionError: Code { .unsupportedVersionError }
    public static var invalidSignature: Code { .invalidSignature }
    public static var notEntitledError: Code { .notEntitledError }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
}

public let PKPaymentErrorDomain = "PKPaymentErrorDomain"
public struct PKPaymentError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownError = -1, shippingContactInvalidError = 1, billingContactInvalidError = 2, shippingAddressUnserviceableError = 3, couponCodeInvalidError = 4, couponCodeExpiredError = 5

        /// Lets `catch PKPaymentError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? PKPaymentError)?.code == code }
    }
    public static var errorDomain: String { PKPaymentErrorDomain }
    public static var unknownError: Code { .unknownError }
    public static var shippingContactInvalidError: Code { .shippingContactInvalidError }
    public static var billingContactInvalidError: Code { .billingContactInvalidError }
    public static var shippingAddressUnserviceableError: Code { .shippingAddressUnserviceableError }
    public static var couponCodeInvalidError: Code { .couponCodeInvalidError }
    public static var couponCodeExpiredError: Code { .couponCodeExpiredError }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
}

public let PKDisbursementErrorDomain = "PKDisbursementErrorDomain"
public struct PKDisbursementError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownError = -1, recipientContactInvalidError = 1, unsupportedCardError = 2

        /// Lets `catch PKDisbursementError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? PKDisbursementError)?.code == code }
    }
    public static var errorDomain: String { PKDisbursementErrorDomain }
    public static var unknownError: Code { .unknownError }
    public static var recipientContactInvalidError: Code { .recipientContactInvalidError }
    public static var unsupportedCardError: Code { .unsupportedCardError }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
}

public let PKAddSecureElementPassErrorDomain = "PKAddSecureElementPassErrorDomain"
public struct PKAddSecureElementPassError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case genericError = 0, userCanceledError = 1, unavailableError = 2, invalidConfigurationError = 3, deviceNotSupportedError = 4, deviceNotReadyError = 5, osVersionNotSupportedError = 6

        /// Lets `catch PKAddSecureElementPassError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? PKAddSecureElementPassError)?.code == code }
    }
    public static var errorDomain: String { PKAddSecureElementPassErrorDomain }
    public static var genericError: Code { .genericError }
    public static var userCanceledError: Code { .userCanceledError }
    public static var unavailableError: Code { .unavailableError }
    public static var invalidConfigurationError: Code { .invalidConfigurationError }
    public static var deviceNotSupportedError: Code { .deviceNotSupportedError }
    public static var deviceNotReadyError: Code { .deviceNotReadyError }
    public static var osVersionNotSupportedError: Code { .osVersionNotSupportedError }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
}

public enum PKAddPaymentPassError: Int, Error, Sendable { case unsupported = 0, userCancelled, systemCancelled }
