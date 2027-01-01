import Foundation

public let DCErrorDomain = DCError.errorDomain

public struct DCError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownSystemFailure = 0, featureUnsupported, invalidInput, invalidKey, serverUnavailable

        /// Lets `catch DCError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? DCError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.devicecheck.error" }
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

    public static var unknownSystemFailure: Code { .unknownSystemFailure }
    public static var featureUnsupported: Code { .featureUnsupported }
    public static var invalidInput: Code { .invalidInput }
    public static var invalidKey: Code { .invalidKey }
    public static var serverUnavailable: Code { .serverUnavailable }
}
