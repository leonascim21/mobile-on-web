// A browser stand-in for Firebase Remote Config. Fetching fails as without a connection, so an app has its default values.
@_exported import FirebaseCore
import SwiftUI

public let RemoteConfigErrorDomain = "com.google.remoteconfig.ErrorDomain"
public let RemoteConfigThrottledEndTimeInSecondsKey = "error_throttled_end_time_seconds"

public struct RemoteConfigError: Error, Equatable, Sendable {
    public enum Code: Int, Sendable { case unknown = 8001, throttled, internalError }
    public let code: Code
    public init(_ code: Code) { self.code = code }
}

public enum RemoteConfigFetchStatus: Int, Sendable { case noFetchYet, success, failure, throttled }
public enum RemoteConfigFetchAndActivateStatus: Int, Sendable { case successFetchedFromRemote, successUsingPreFetchedData, error }
public enum RemoteConfigSource: Int, Sendable { case remote, `default`, `static` }

public final class RemoteConfigSettings: NSObject {
    public var minimumFetchInterval: TimeInterval = 43200
    public var fetchTimeout: TimeInterval = 60
}

public final class RemoteConfigUpdate: NSObject {
    public let updatedKeys: Set<String> = []
}

public final class ConfigUpdateListenerRegistration: NSObject {
    public func remove() {}
}

public final class RemoteConfigValue: NSObject, _SelfCopying, @unchecked Sendable {
    public let source: RemoteConfigSource
    public let stringValue: String

    fileprivate init(_ value: Any?) {
        source = value == nil ? .static : .default
        switch value {
        case let text as String: stringValue = text
        case let data as Data: stringValue = String(decoding: data, as: UTF8.self)
        case let flag as Bool: stringValue = flag ? "true" : "false"
        case let some?:
            let json = JSONSerialization.isValidJSONObject(some) ? try? JSONSerialization.data(withJSONObject: some) : nil
            stringValue = json.map { String(decoding: $0, as: UTF8.self) } ?? "\(some)"
        case nil: stringValue = ""
        }
    }

    public var numberValue: NSNumber { NSNumber(value: Double(stringValue) ?? (boolValue ? 1 : 0)) }
    public var dataValue: Data { Data(stringValue.utf8) }
    public var boolValue: Bool { ["1", "true", "t", "yes", "y", "on"].contains(stringValue.lowercased()) }
    public var jsonValue: Any? { try? JSONSerialization.jsonObject(with: dataValue) }
    public func decoded<Value: Decodable>(asType: Value.Type = Value.self) throws -> Value { try decode(stringValue) }
}

private func decode<Value: Decodable>(_ text: String) throws -> Value {
    if Value.self == String.self { return text as! Value }
    return try JSONDecoder().decode(Value.self, from: Data(text.utf8))
}

public final class RemoteConfig: NSObject, @unchecked Sendable {
    private static let one = RemoteConfig()
    public class func remoteConfig() -> RemoteConfig { one }
    public class func remoteConfig(app: FirebaseApp) -> RemoteConfig { one }

    private var defaults: [String: Any] = [:]
    public private(set) var lastFetchStatus = RemoteConfigFetchStatus.noFetchYet
    public var lastFetchTime: Date? { nil }
    public var configSettings = RemoteConfigSettings()

    private func fail() -> RemoteConfigError {
        lastFetchStatus = .failure
        return RemoteConfigError(.internalError)
    }

    public func ensureInitialized(completionHandler: @escaping ((any Error)?) -> Void) { completionHandler(nil) }
    public func ensureInitialized() async throws {}
    public func fetch(completionHandler: ((RemoteConfigFetchStatus, (any Error)?) -> Void)? = nil) {
        let error = fail()
        completionHandler?(.failure, error)
    }
    public func fetch(withExpirationDuration expirationDuration: TimeInterval, completionHandler: ((RemoteConfigFetchStatus, (any Error)?) -> Void)? = nil) {
        fetch(completionHandler: completionHandler)
    }
    @discardableResult public func fetch() async throws -> RemoteConfigFetchStatus { throw fail() }
    @discardableResult public func fetch(withExpirationDuration expirationDuration: TimeInterval) async throws -> RemoteConfigFetchStatus { throw fail() }
    public func fetchAndActivate(completionHandler: ((RemoteConfigFetchAndActivateStatus, (any Error)?) -> Void)? = nil) {
        let error = fail()
        completionHandler?(.error, error)
    }
    @discardableResult public func fetchAndActivate() async throws -> RemoteConfigFetchAndActivateStatus { throw fail() }
    public func activate(completion: ((Bool, (any Error)?) -> Void)? = nil) { completion?(false, nil) }
    @discardableResult public func activate() async throws -> Bool { false }

    public subscript(key: String) -> RemoteConfigValue { configValue(forKey: key) }
    public func configValue(forKey key: String?) -> RemoteConfigValue { RemoteConfigValue(key.flatMap { defaults[$0] }) }
    public func configValue(forKey key: String?, source: RemoteConfigSource) -> RemoteConfigValue {
        source == .default ? configValue(forKey: key) : RemoteConfigValue(nil)
    }
    public func defaultValue(forKey key: String?) -> RemoteConfigValue? { key.flatMap { defaults[$0] }.map { RemoteConfigValue($0) } }
    public func allKeys(from source: RemoteConfigSource) -> [String] { source == .default ? defaults.keys.sorted() : [] }
    public func keys(withPrefix prefix: String?) -> Set<String> { Set(defaults.keys.filter { $0.hasPrefix(prefix ?? "") }) }

    public func setDefaults(_ defaults: [String: Any]?) { self.defaults = defaults ?? [:] }
    public func setDefaults(fromPlist fileName: String?) {
        guard let fileName, let url = Bundle.main.url(forResource: fileName, withExtension: "plist"), let data = try? Data(contentsOf: url),
              let values = try? PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any] else { return }
        defaults = values
    }
    public func setDefaults<Value: Encodable>(from value: Value) throws {
        defaults = try JSONSerialization.jsonObject(with: JSONEncoder().encode(value)) as? [String: Any] ?? [:]
    }
    public func decoded<Value: Decodable>(asType: Value.Type = Value.self) throws -> Value {
        try JSONDecoder().decode(Value.self, from: JSONSerialization.data(withJSONObject: defaults))
    }

    @discardableResult
    public func addOnConfigUpdateListener(remoteConfigUpdateCompletion listener: @escaping (RemoteConfigUpdate?, (any Error)?) -> Void) -> ConfigUpdateListenerRegistration {
        ConfigUpdateListenerRegistration()
    }
}

@propertyWrapper
public struct RemoteConfigProperty<T: Decodable>: DynamicProperty {
    public let key: String
    private let fallback: T
    public init(key: String, fallback: T) {
        self.key = key
        self.fallback = fallback
    }
    public var wrappedValue: T {
        let value = RemoteConfig.remoteConfig()[key]
        return value.source == .static ? fallback : (try? value.decoded()) ?? fallback
    }
}
