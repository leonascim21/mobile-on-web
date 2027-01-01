// A browser stand-in for Firebase's core. Firebase is made for apps on a phone and talks to its servers, which a demo
// doesn't. An app can be configured as always, and nothing is sent.
@_exported import Foundation

public enum FirebaseLoggerLevel: Int, Sendable {
    case error = 3, warning, notice, info, debug
    public static let min = FirebaseLoggerLevel.error
    public static let max = FirebaseLoggerLevel.debug
}

public final class FirebaseConfiguration: NSObject, @unchecked Sendable {
    public static let shared = FirebaseConfiguration()
    private var level = FirebaseLoggerLevel.notice
    public func setLoggerLevel(_ loggerLevel: FirebaseLoggerLevel) { level = loggerLevel }
    public func loggerLevel() -> FirebaseLoggerLevel { level }
}

public final class FirebaseOptions: NSObject, _FieldCopying, @unchecked Sendable {
    public var apiKey: String?
    public var bundleID: String
    public var clientID: String?
    public var gcmSenderID: String
    public var projectID: String?
    public var googleAppID: String
    public var databaseURL: String?
    public var storageBucket: String?
    public var appGroupID: String?

    public init(googleAppID: String, gcmSenderID: String) {
        self.googleAppID = googleAppID
        self.gcmSenderID = gcmSenderID
        bundleID = Bundle.main.bundleIdentifier ?? ""
    }

    public convenience init?(contentsOfFile plistPath: String) {
        guard let data = FileManager.default.contents(atPath: plistPath),
              let values = try? PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any] else { return nil }
        self.init(values)
    }

    private convenience init(_ values: [String: Any]) {
        func text(_ key: String) -> String? { values[key] as? String }
        self.init(googleAppID: text("GOOGLE_APP_ID") ?? "", gcmSenderID: text("GCM_SENDER_ID") ?? "")
        apiKey = text("API_KEY")
        clientID = text("CLIENT_ID")
        projectID = text("PROJECT_ID")
        databaseURL = text("DATABASE_URL")
        storageBucket = text("STORAGE_BUCKET")
    }

    public class func defaultOptions() -> FirebaseOptions? {
        Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist").flatMap { FirebaseOptions(contentsOfFile: $0) }
    }
}

public final class FirebaseApp: NSObject, @unchecked Sendable {
    private nonisolated(unsafe) static var apps: [String: FirebaseApp] = [:]
    private static let defaultName = "__FIRAPP_DEFAULT"

    public let name: String
    public let options: FirebaseOptions
    public var isDataCollectionDefaultEnabled = true

    private init(name: String, options: FirebaseOptions) {
        self.name = name
        self.options = options
    }

    // An app that isn't configured can't go on with Firebase on a phone. Here the file with the settings can be missing.
    public class func configure() { configure(options: FirebaseOptions.defaultOptions() ?? FirebaseOptions(googleAppID: "", gcmSenderID: "")) }
    public class func configure(options: FirebaseOptions) { configure(name: defaultName, options: options) }
    public class func configure(name: String, options: FirebaseOptions) { apps[name] = FirebaseApp(name: name, options: options) }
    public class func app() -> FirebaseApp? { apps[defaultName] }
    public class func app(name: String) -> FirebaseApp? { apps[name] }
    public class var allApps: [String: FirebaseApp]? { apps.isEmpty ? nil : apps }

    public func delete(_ completion: @escaping (Bool) -> Void) {
        completion(Self.apps.removeValue(forKey: name) != nil)
    }
    public func delete() async -> Bool { Self.apps.removeValue(forKey: name) != nil }
}
