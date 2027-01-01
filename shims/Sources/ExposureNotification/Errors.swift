import Foundation

public let ENErrorDomain = ENError.errorDomain

public struct ENError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 1, badParameter, notEntitled, notAuthorized, unsupported, invalidated, bluetoothOff
        case insufficientStorage, notEnabled, apiMisuse, `internal`, insufficientMemory, rateLimited, restricted, badFormat
        case dataInaccessible, travelStatusNotAvailable

        /// Lets `catch ENError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? ENError)?.code == code }
    }
    public static var errorDomain: String { "ENErrorDomain" }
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
    public static var badParameter: Code { .badParameter }
    public static var notEntitled: Code { .notEntitled }
    public static var notAuthorized: Code { .notAuthorized }
    public static var unsupported: Code { .unsupported }
    public static var invalidated: Code { .invalidated }
    public static var bluetoothOff: Code { .bluetoothOff }
    public static var insufficientStorage: Code { .insufficientStorage }
    public static var notEnabled: Code { .notEnabled }
    public static var apiMisuse: Code { .apiMisuse }
    public static var `internal`: Code { .internal }
    public static var insufficientMemory: Code { .insufficientMemory }
    public static var rateLimited: Code { .rateLimited }
    public static var restricted: Code { .restricted }
    public static var badFormat: Code { .badFormat }
    public static var dataInaccessible: Code { .dataInaccessible }
    public static var travelStatusNotAvailable: Code { .travelStatusNotAvailable }
}
