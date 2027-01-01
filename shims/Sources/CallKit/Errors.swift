import Foundation

public let CXErrorDomain = CXError.errorDomain
public let CXErrorDomainIncomingCall = CXErrorCodeIncomingCallError.errorDomain
public let CXErrorDomainRequestTransaction = CXErrorCodeRequestTransactionError.errorDomain
public let CXErrorDomainCallDirectoryManager = CXErrorCodeCallDirectoryManagerError.errorDomain
public let CXErrorDomainNotificationServiceExtension = CXErrorCodeNotificationServiceExtensionError.errorDomain

public struct CXError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownError = 0, unentitled, invalidArgument, missingVoIPBackgroundMode

        /// Lets `catch CXError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CXError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CallKit.error" }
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

    public static var unknownError: Code { .unknownError }
    public static var unentitled: Code { .unentitled }
    public static var invalidArgument: Code { .invalidArgument }
    public static var missingVoIPBackgroundMode: Code { .missingVoIPBackgroundMode }
}

/// Why an incoming call wasn’t shown.
public struct CXErrorCodeIncomingCallError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 0, unentitled, callUUIDAlreadyExists, filteredByDoNotDisturb, filteredByBlockList
        case filteredDuringRestrictedSharingMode, callIsProtected, filteredBySensitiveParticipants

        /// Lets `catch CXErrorCodeIncomingCallError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CXErrorCodeIncomingCallError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CallKit.error.incomingcall" }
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

    public static var unknown: Code { .unknown }
    public static var unentitled: Code { .unentitled }
    public static var callUUIDAlreadyExists: Code { .callUUIDAlreadyExists }
    public static var filteredByDoNotDisturb: Code { .filteredByDoNotDisturb }
    public static var filteredByBlockList: Code { .filteredByBlockList }
    public static var filteredDuringRestrictedSharingMode: Code { .filteredDuringRestrictedSharingMode }
    public static var callIsProtected: Code { .callIsProtected }
    public static var filteredBySensitiveParticipants: Code { .filteredBySensitiveParticipants }
}

/// Why a call controller’s request was refused.
public struct CXErrorCodeRequestTransactionError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 0, unentitled, unknownCallProvider, emptyTransaction, unknownCallUUID, callUUIDAlreadyExists
        case invalidAction, maximumCallGroupsReached, callIsProtected

        /// Lets `catch CXErrorCodeRequestTransactionError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CXErrorCodeRequestTransactionError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CallKit.error.requesttransaction" }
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

    public static var unknown: Code { .unknown }
    public static var unentitled: Code { .unentitled }
    public static var unknownCallProvider: Code { .unknownCallProvider }
    public static var emptyTransaction: Code { .emptyTransaction }
    public static var unknownCallUUID: Code { .unknownCallUUID }
    public static var callUUIDAlreadyExists: Code { .callUUIDAlreadyExists }
    public static var invalidAction: Code { .invalidAction }
    public static var maximumCallGroupsReached: Code { .maximumCallGroupsReached }
    public static var callIsProtected: Code { .callIsProtected }
}

public struct CXErrorCodeCallDirectoryManagerError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 0, noExtensionFound, loadingInterrupted, entriesOutOfOrder, duplicateEntries, maximumEntriesExceeded
        case extensionDisabled, currentlyLoading, unexpectedIncrementalRemoval

        /// Lets `catch CXErrorCodeCallDirectoryManagerError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CXErrorCodeCallDirectoryManagerError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CallKit.error.calldirectorymanager" }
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

    public static var unknown: Code { .unknown }
    public static var noExtensionFound: Code { .noExtensionFound }
    public static var loadingInterrupted: Code { .loadingInterrupted }
    public static var entriesOutOfOrder: Code { .entriesOutOfOrder }
    public static var duplicateEntries: Code { .duplicateEntries }
    public static var maximumEntriesExceeded: Code { .maximumEntriesExceeded }
    public static var extensionDisabled: Code { .extensionDisabled }
    public static var currentlyLoading: Code { .currentlyLoading }
    public static var unexpectedIncrementalRemoval: Code { .unexpectedIncrementalRemoval }
}

public struct CXErrorCodeNotificationServiceExtensionError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 0, invalidClientProcess, missingNotificationFilteringEntitlement

        /// Lets `catch CXErrorCodeNotificationServiceExtensionError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CXErrorCodeNotificationServiceExtensionError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CallKit.error.notificationserviceextension" }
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

    public static var unknown: Code { .unknown }
    public static var invalidClientProcess: Code { .invalidClientProcess }
    public static var missingNotificationFilteringEntitlement: Code { .missingNotificationFilteringEntitlement }
}
