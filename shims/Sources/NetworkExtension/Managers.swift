import Foundation

// The other things an app can set up. What it saves is kept until the page is closed, and changes nothing.

/// A filter for what the device loads. No extension filters anything here.
open class NEFilterManager: NSObject {
    open var isEnabled = false
    open var localizedDescription: String?
    open var providerConfiguration: NEFilterProviderConfiguration?

    // A page has one thread.
    nonisolated(unsafe) private static let only = NEFilterManager()
    open class func shared() -> NEFilterManager { only }
    public override init() { super.init() }

    /// What the app set when it last saved, and nothing after it was removed.
    private var saved: (Bool, String?, NEFilterProviderConfiguration?)?
    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved { (isEnabled, localizedDescription, providerConfiguration) = saved }
            completionHandler(nil)
        }
    }
    @preconcurrency open func saveToPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            guard providerConfiguration != nil else { return completionHandler(NSError(domain: NEFilterErrorDomain, code: NEFilterManagerError.configurationInvalid.rawValue)) }
            saved = (isEnabled, localizedDescription, providerConfiguration)
            NotificationCenter.default.post(name: .NEFilterConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    @preconcurrency open func removeFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            saved = (false, nil, nil)
            NotificationCenter.default.post(name: .NEFilterConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }
}

/// The DNS server of the whole device. The visitor would have to choose it in Settings, so it stays off.
open class NEDNSSettingsManager: NSObject {
    open var isEnabled: Bool { false }
    open var dnsSettings: NEDNSSettings?
    open var localizedDescription: String?
    open var onDemandRules: [NEOnDemandRule]?

    // A page has one thread.
    nonisolated(unsafe) private static let only = NEDNSSettingsManager()
    open class func shared() -> NEDNSSettingsManager { only }
    public override init() { super.init() }

    /// What the app set when it last saved, and nothing after it was removed.
    private var saved: (NEDNSSettings?, String?, [NEOnDemandRule]?)?
    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved { (dnsSettings, localizedDescription, onDemandRules) = saved }
            completionHandler(nil)
        }
    }
    @preconcurrency open func saveToPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            guard dnsSettings != nil else { return completionHandler(NSError(domain: NEDNSSettingsErrorDomain, code: NEDNSSettingsManagerError.configurationInvalid.rawValue)) }
            saved = (dnsSettings, localizedDescription, onDemandRules)
            NotificationCenter.default.post(name: .NEDNSSettingsConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    @preconcurrency open func removeFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            saved = (nil, nil, nil)
            NotificationCenter.default.post(name: .NEDNSSettingsConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }
}

open class NEDNSProxyManager: NSObject {
    open var isEnabled = false
    open var providerProtocol: NEDNSProxyProviderProtocol?
    open var localizedDescription: String?

    // A page has one thread.
    nonisolated(unsafe) private static let only = NEDNSProxyManager()
    open class func shared() -> NEDNSProxyManager { only }
    public override init() { super.init() }

    /// What the app set when it last saved, and nothing after it was removed.
    private var saved: (Bool, NEDNSProxyProviderProtocol?, String?)?
    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved { (isEnabled, providerProtocol, localizedDescription) = saved }
            completionHandler(nil)
        }
    }
    @preconcurrency open func saveToPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            guard providerProtocol != nil else { return completionHandler(NSError(domain: NEDNSProxyErrorDomain, code: NEDNSProxyManagerError.configurationInvalid.rawValue)) }
            saved = (isEnabled, providerProtocol, localizedDescription)
            NotificationCenter.default.post(name: .NEDNSProxyConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    @preconcurrency open func removeFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            saved = (false, nil, nil)
            NotificationCenter.default.post(name: .NEDNSProxyConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }
}

open class NERelayManager: NSObject {
    open var isEnabled = false
    open var relays: [NERelay]?
    open var localizedDescription: String?
    open var matchDomains: [String]?
    open var excludedDomains: [String]?
    open var matchFQDNs: [String]?
    open var excludedFQDNs: [String]?
    open var onDemandRules: [NEOnDemandRule]?
    open var isDNSFailoverAllowed = false
    open var isUIToggleEnabled = false

    // A page has one thread.
    nonisolated(unsafe) private static let only = NERelayManager()
    open class func shared() -> NERelayManager { only }
    nonisolated(unsafe) private static var all: [NERelayManager] = []
    public override init() { super.init() }

    /// What the app set when it last saved, and nothing after it was removed.
    private var saved: (Bool, [NERelay]?, String?, [String]?, [String]?, [String]?, [String]?, [NEOnDemandRule]?, Bool, Bool)?
    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved { (isEnabled, relays, localizedDescription, matchDomains, excludedDomains, matchFQDNs, excludedFQDNs, onDemandRules, isDNSFailoverAllowed, isUIToggleEnabled) = saved }
            completionHandler(nil)
        }
    }
    @preconcurrency open func saveToPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            guard relays?.isEmpty == false else { return completionHandler(NSError(domain: NERelayErrorDomain, code: NERelayManagerError.configurationInvalid.rawValue)) }
            saved = (isEnabled, relays, localizedDescription, matchDomains, excludedDomains, matchFQDNs, excludedFQDNs, onDemandRules, isDNSFailoverAllowed, isUIToggleEnabled)
            if !Self.all.contains(where: { $0 === self }) { Self.all.append(self) }
            NotificationCenter.default.post(name: .NERelayConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    @preconcurrency open func removeFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            saved = (false, nil, nil, nil, nil, nil, nil, nil, false, false)
            Self.all.removeAll { $0 === self }
            NotificationCenter.default.post(name: .NERelayConfigurationDidChange, object: self)
            completionHandler(nil)
        }
    }
    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }

    @preconcurrency open class func loadAllManagersFromPreferences(completionHandler: @escaping @Sendable ([NERelayManager], (any Error)?) -> Void) { later { completionHandler(all, nil) } }
    nonisolated(nonsending) open class func loadAllManagersFromPreferences() async throws -> [NERelayManager] { all }
}

@preconcurrency
public protocol NEAppPushDelegate: NSObjectProtocol {
    func appPushManager(_ manager: NEAppPushManager, didReceiveIncomingCallWithUserInfo userInfo: [AnyHashable: Any])
}

/// Calls that arrive over a local network. None does.
open class NEAppPushManager: NSObject {
    open weak var delegate: (any NEAppPushDelegate)?
    open var isActive: Bool { false }
    open var matchSSIDs: [String] = []
    open var matchPrivateLTENetworks: [NEPrivateLTENetwork] = []
    open var matchEthernet = false
    open var providerConfiguration: [String: Any] = [:]
    open var providerBundleIdentifier: String?
    open var localizedDescription: String?
    open var isEnabled = false

    // A page has one thread.
    nonisolated(unsafe) private static var all: [NEAppPushManager] = []
    public override init() { super.init() }

    /// What the app set when it last saved, and nothing after it was removed.
    private var saved: ([String], [NEPrivateLTENetwork], Bool, [String: Any], String?, String?, Bool)?
    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved { (matchSSIDs, matchPrivateLTENetworks, matchEthernet, providerConfiguration, providerBundleIdentifier, localizedDescription, isEnabled) = saved }
            completionHandler(nil)
        }
    }
    @preconcurrency open func saveToPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            guard providerBundleIdentifier != nil else { return completionHandler(NEAppPushManagerError(.configurationInvalid)) }
            saved = (matchSSIDs, matchPrivateLTENetworks, matchEthernet, providerConfiguration, providerBundleIdentifier, localizedDescription, isEnabled)
            if !Self.all.contains(where: { $0 === self }) { Self.all.append(self) }
            completionHandler(nil)
        }
    }
    @preconcurrency open func removeFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            saved = ([], [], false, [:], nil, nil, false)
            Self.all.removeAll { $0 === self }
            completionHandler(nil)
        }
    }
    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }

    @preconcurrency open class func loadAllFromPreferences(completionHandler: @escaping @Sendable ([NEAppPushManager]?, (any Error)?) -> Void) { later { completionHandler(all, nil) } }
    nonisolated(nonsending) open class func loadAllFromPreferences() async throws -> [NEAppPushManager] { all }
}
