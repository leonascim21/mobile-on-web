// A browser stand-in for Apple's ManagedSettings: it remembers settings, and has no apps to block.
import Foundation

/// On a phone a token is opaque. Here it holds the sample app's name, so `Label(token)` can show it.
public struct Token<Value>: Codable, Hashable, Sendable {
    public let demoName: String
    public let demoSymbol: String
    public init(demoName: String, demoSymbol: String) {
        self.demoName = demoName
        self.demoSymbol = demoSymbol
    }
}

public struct Application: Codable, Hashable, Sendable {
    public var bundleIdentifier: String?
    public var localizedDisplayName: String?
    public var token: ApplicationToken?
    public init(bundleIdentifier: String) { self.bundleIdentifier = bundleIdentifier }
    public init(token: ApplicationToken) { self.token = token; localizedDisplayName = token.demoName }
}

public struct ActivityCategory: Codable, Hashable, Sendable {
    public var localizedDisplayName: String?
    public var token: ActivityCategoryToken?
    public init(token: ActivityCategoryToken) { self.token = token; localizedDisplayName = token.demoName }
}

public struct WebDomain: Codable, Hashable, Sendable {
    public var domain: String?
    public var token: WebDomainToken?
    public init(domain: String) { self.domain = domain }
    public init(token: WebDomainToken) { self.token = token; domain = token.demoName }
}

public typealias ApplicationToken = Token<Application>
public typealias ActivityCategoryToken = Token<ActivityCategory>
public typealias WebDomainToken = Token<WebDomain>

public struct ShieldSettings: Sendable {
    public enum ActivityCategoryPolicy<Exception>: Hashable, Sendable {
        case none
        case all(except: Set<Token<Exception>> = [])
        case specific(_ categories: Set<ActivityCategoryToken>, except: Set<Token<Exception>> = [])
    }
    public var applications: Set<ApplicationToken>?
    public var applicationCategories: ActivityCategoryPolicy<Application>?
    public var webDomains: Set<WebDomainToken>?
    public var webDomainCategories: ActivityCategoryPolicy<WebDomain>?
    public init() {}
}

public final class ManagedSettingsStore: @unchecked Sendable {
    public struct Name: RawRepresentable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public init(_ rawValue: String) { self.rawValue = rawValue }
        public static let `default` = Name("default")
    }
    public var shield = ShieldSettings()
    public init() {}
    public init(named name: Name) {}
    public func clearAllSettings() { shield = ShieldSettings() }
}
