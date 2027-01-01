// A browser stand-in for Apple's AdServices. No ad led to a web page, so there is never an attribution token.
@_exported import Foundation

open class AAAttribution: NSObject {
    open class func attributionToken() throws -> String { throw AAAttributionError(.platformNotSupported) }
}

public let AAAttributionErrorDomain = AAAttributionError.errorDomain

public struct AAAttributionError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case networkError = 1, internalError = 2, platformNotSupported = 3

        /// Lets `catch AAAttributionError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? AAAttributionError)?.code == code }
    }
    public static var errorDomain: String { "AAAttributionErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: AAAttributionError, b: AAAttributionError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var networkError: Code { .networkError }
    public static var internalError: Code { .internalError }
    public static var platformNotSupported: Code { .platformNotSupported }
}
