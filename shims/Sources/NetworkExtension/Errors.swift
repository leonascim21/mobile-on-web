import Foundation

public let NEVPNErrorDomain = NEVPNError.errorDomain
public let NETunnelProviderErrorDomain = NETunnelProviderError.errorDomain
public let NEAppProxyErrorDomain = NEAppProxyFlowError.errorDomain
public let NEAppPushErrorDomain = NEAppPushManagerError.errorDomain
public let NEVPNConnectionErrorDomain = "NEVPNConnectionErrorDomain"
public let NEHotspotConfigurationErrorDomain = "NEHotspotConfigurationErrorDomain"
public let NEFilterErrorDomain = "NEFilterErrorDomain"
public let NEDNSSettingsErrorDomain = "NEDNSSettingsErrorDomain"
public let NEDNSProxyErrorDomain = "NEDNSProxyErrorDomain"
public let NERelayErrorDomain = "NERelayErrorDomain"

// The codes of the domains above that Apple didn’t turn into error types: they arrive as an NSError.
public enum NEVPNConnectionError: Int, Sendable {
    case overslept = 1, noNetworkAvailable, unrecoverableNetworkChange, configurationFailed, serverAddressResolutionFailed, serverNotResponding
    case serverDead, authenticationFailed, clientCertificateInvalid, clientCertificateNotYetValid, clientCertificateExpired, pluginFailed
    case configurationNotFound, pluginDisabled, negotiationFailed, serverDisconnected, serverCertificateInvalid, serverCertificateNotYetValid
    case serverCertificateExpired
}
public enum NEHotspotConfigurationError: Int, Sendable {
    case invalid = 0, invalidSSID, invalidWPAPassphrase, invalidWEPPassphrase, invalidEAPSettings, invalidHS20Settings, invalidHS20DomainName
    case userDenied, `internal`, pending, systemConfiguration, unknown, joinOnceNotSupported, alreadyAssociated, applicationIsNotInForeground
    case invalidSSIDPrefix, userUnauthorized, systemDenied
}
public enum NEFilterManagerError: Int, Sendable {
    case configurationInvalid = 1, configurationDisabled, configurationStale, configurationCannotBeRemoved, configurationPermissionDenied
    case configurationInternalError
}
public enum NEDNSSettingsManagerError: Int, Sendable { case configurationInvalid = 1, configurationDisabled, configurationStale, configurationCannotBeRemoved }
public enum NEDNSProxyManagerError: Int, Sendable { case configurationInvalid = 1, configurationDisabled, configurationStale, configurationCannotBeRemoved }
public enum NERelayManagerError: Int, Sendable { case configurationInvalid = 1, configurationDisabled, configurationStale, configurationCannotBeRemoved }

public struct NEVPNError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case configurationInvalid = 1, configurationDisabled, connectionFailed, configurationStale
        case configurationReadWriteFailed, configurationUnknown

        /// Lets `catch NEVPNError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NEVPNError)?.code == code }
    }
    public static var errorDomain: String { "NEVPNErrorDomain" }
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

    public static var configurationInvalid: Code { .configurationInvalid }
    public static var configurationDisabled: Code { .configurationDisabled }
    public static var connectionFailed: Code { .connectionFailed }
    public static var configurationStale: Code { .configurationStale }
    public static var configurationReadWriteFailed: Code { .configurationReadWriteFailed }
    public static var configurationUnknown: Code { .configurationUnknown }
}

public struct NETunnelProviderError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case networkSettingsInvalid = 1, networkSettingsCanceled, networkSettingsFailed

        /// Lets `catch NETunnelProviderError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NETunnelProviderError)?.code == code }
    }
    public static var errorDomain: String { "NETunnelProviderErrorDomain" }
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

    public static var networkSettingsInvalid: Code { .networkSettingsInvalid }
    public static var networkSettingsCanceled: Code { .networkSettingsCanceled }
    public static var networkSettingsFailed: Code { .networkSettingsFailed }
}

public struct NEAppProxyFlowError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case notConnected = 1, peerReset, hostUnreachable, invalidArgument, aborted, refused, timedOut, `internal`
        case datagramTooLarge, readAlreadyPending

        /// Lets `catch NEAppProxyFlowError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NEAppProxyFlowError)?.code == code }
    }
    public static var errorDomain: String { "NEAppProxyFlowErrorDomain" }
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

    public static var notConnected: Code { .notConnected }
    public static var peerReset: Code { .peerReset }
    public static var hostUnreachable: Code { .hostUnreachable }
    public static var invalidArgument: Code { .invalidArgument }
    public static var aborted: Code { .aborted }
    public static var refused: Code { .refused }
    public static var timedOut: Code { .timedOut }
    public static var `internal`: Code { .internal }
    public static var datagramTooLarge: Code { .datagramTooLarge }
    public static var readAlreadyPending: Code { .readAlreadyPending }
}

public struct NEAppPushManagerError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case configurationInvalid = 1, configurationNotLoaded, internalError, inactiveSession

        /// Lets `catch NEAppPushManagerError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NEAppPushManagerError)?.code == code }
    }
    public static var errorDomain: String { "NEAppPushErrorDomain" }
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

    public static var configurationInvalid: Code { .configurationInvalid }
    public static var configurationNotLoaded: Code { .configurationNotLoaded }
    public static var internalError: Code { .internalError }
    public static var inactiveSession: Code { .inactiveSession }
}
