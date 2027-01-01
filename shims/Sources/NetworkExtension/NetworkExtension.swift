// A browser stand-in for Apple's NetworkExtension. A web page can't change how a device reaches the
// network. An app can still set up its VPN: configurations are saved until the page is closed, and
// switching one on goes through `connecting` to `connected`, as if the visitor had allowed it. Nothing
// goes through that VPN. Joining a Wi-Fi network is as if the visitor had tapped Cancel.
@_exported import Foundation
@_exported import Network

/// Does something a moment later, as a phone does. A page has one thread, so anything can be handed over.
func later(after seconds: Double = 0, _ work: @escaping () -> Void) {
    nonisolated(unsafe) let work = work
    if seconds > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { work() } } else { DispatchQueue.main.async { work() } }
}

/// Waits for something that answers with an error or none.
nonisolated(nonsending) func finish(_ start: (@escaping @Sendable ((any Error)?) -> Void) -> Void) async throws {
    try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
        start { error in if let error { done.resume(throwing: error) } else { done.resume() } }
    }
}

extension NSNotification.Name {
    public static let NEVPNStatusDidChange = NSNotification.Name("com.apple.networkextension.statuschanged")
    public static let NEVPNConfigurationChange = NSNotification.Name("com.apple.networkextension.changed-configuration")
    public static let NEFilterConfigurationDidChange = NSNotification.Name("com.apple.networkextension.filter-changed-configuration")
    public static let NEDNSProxyConfigurationDidChange = NSNotification.Name("com.apple.networkextension.dns-proxy-changed-configuration")
    public static let NEDNSSettingsConfigurationDidChange = NSNotification.Name("com.apple.networkextension.dns-settings-changed-configuration")
    public static let NERelayConfigurationDidChange = NSNotification.Name("com.apple.networkextension.relay-changed-configuration")
}

public enum NEVPNStatus: Int, Sendable { case invalid = 0, disconnected, connecting, connected, reasserting, disconnecting }

public let NEVPNConnectionStartOptionUsername = "NEVPNConnectionStartOptionUsername"
public let NEVPNConnectionStartOptionPassword = "NEVPNConnectionStartOptionPassword"

/// A VPN configuration.
open class NEVPNManager: NSObject {
    open var protocolConfiguration: NEVPNProtocol?
    open var localizedDescription: String?
    open var isEnabled = false
    open var isOnDemandEnabled = false
    open var onDemandRules: [NEOnDemandRule]?
    open private(set) lazy var connection: NEVPNConnection = makeConnection()
    /// The name it had at first.
    open var `protocol`: NEVPNProtocol? {
        get { protocolConfiguration }
        set { protocolConfiguration = newValue }
    }

    // A page has one thread.
    nonisolated(unsafe) private static let personal = NEVPNManager()
    /// What is saved, the oldest first.
    nonisolated(unsafe) static var all: [NEVPNManager] = []
    open class func shared() -> NEVPNManager { personal }
    public override init() { super.init() }

    func makeConnection() -> NEVPNConnection { NEVPNConnection(manager: self) }

    /// What the app set when it last saved.
    private struct Saved {
        var protocolConfiguration: NEVPNProtocol?
        var localizedDescription: String?
        var isEnabled = false, isOnDemandEnabled = false
        var onDemandRules: [NEOnDemandRule]?
    }
    private var saved: Saved?, isRemoved = false
    var isSaved: Bool { saved != nil }
    var isSwitchedOn: Bool { saved?.isEnabled == true }

    @preconcurrency open func loadFromPreferences(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { [self] in
            if let saved = saved ?? (isRemoved ? Saved() : nil) {
                protocolConfiguration = saved.protocolConfiguration
                localizedDescription = saved.localizedDescription
                isEnabled = saved.isEnabled
                isOnDemandEnabled = saved.isOnDemandEnabled
                onDemandRules = saved.onDemandRules
            }
            completionHandler(nil)
        }
    }

    @preconcurrency open func saveToPreferences(completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { [self] in
            guard protocolConfiguration != nil else { return completionHandler?(NEVPNError(.configurationInvalid)) ?? () }
            saved = Saved(protocolConfiguration: protocolConfiguration, localizedDescription: localizedDescription, isEnabled: isEnabled,
                          isOnDemandEnabled: isOnDemandEnabled, onDemandRules: onDemandRules)
            if !Self.all.contains(where: { $0 === self }) { Self.all.append(self) }
            if isEnabled {
                // Only one can be switched on.
                for other in Self.all where other !== self && other.isSwitchedOn {
                    other.isEnabled = false
                    other.saved?.isEnabled = false
                    other.connection.stop()
                }
            } else {
                connection.stop()
            }
            connection.exists(true)
            NotificationCenter.default.post(name: .NEVPNConfigurationChange, object: self)
            completionHandler?(nil)
        }
    }

    @preconcurrency open func removeFromPreferences(completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { [self] in
            guard isSaved else { return completionHandler?(NEVPNError(.configurationInvalid)) ?? () }
            saved = nil
            isRemoved = true
            Self.all.removeAll { $0 === self }
            connection.exists(false)
            NotificationCenter.default.post(name: .NEVPNConfigurationChange, object: self)
            completionHandler?(nil)
        }
    }

    nonisolated(nonsending) open func loadFromPreferences() async throws { try await finish { loadFromPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func saveToPreferences() async throws { try await finish { saveToPreferences(completionHandler: $0) } }
    nonisolated(nonsending) open func removeFromPreferences() async throws { try await finish { removeFromPreferences(completionHandler: $0) } }
}

/// A configuration whose VPN an extension of the app handles.
open class NETunnelProviderManager: NEVPNManager {
    open var routingMethod: NETunnelProviderRoutingMethod { .destinationIP }
    open func copyAppRules() -> [NEAppRule]? { nil }
    override func makeConnection() -> NEVPNConnection { NETunnelProviderSession(manager: self) }

    @preconcurrency open class func loadAllFromPreferences(completionHandler: @escaping @Sendable ([NETunnelProviderManager]?, (any Error)?) -> Void) {
        later { completionHandler(saved(), nil) }
    }
    nonisolated(nonsending) open class func loadAllFromPreferences() async throws -> [NETunnelProviderManager] { saved() }
    private static func saved() -> [NETunnelProviderManager] {
        all.compactMap { $0 is NEAppProxyProviderManager ? nil : $0 as? NETunnelProviderManager }
    }
}

open class NEAppProxyProviderManager: NETunnelProviderManager {
    @preconcurrency open class func loadAllFromPreferences(completionHandler: @escaping @Sendable ([NEAppProxyProviderManager]?, (any Error)?) -> Void) {
        later { completionHandler(all.compactMap { $0 as? NEAppProxyProviderManager }, nil) }
    }
    nonisolated(nonsending) open class func loadAllFromPreferences() async throws -> [NEAppProxyProviderManager] {
        all.compactMap { $0 as? NEAppProxyProviderManager }
    }
}

/// The switch of a VPN.
open class NEVPNConnection: NSObject {
    private weak var owner: NEVPNManager?
    open var manager: NEVPNManager { owner ?? .shared() }
    open private(set) var status = NEVPNStatus.invalid
    open private(set) var connectedDate: Date?
    /// Counts the starts and stops: what an earlier one still had to do is dropped.
    private var turn = 0
    private var isWanted = false

    init(manager: NEVPNManager?) { owner = manager }
    public override convenience init() { self.init(manager: nil) }

    open func startVPNTunnel() throws { try start() }
    /// The options are `NSObject`s on a phone. Here a text is none, so an app hands over whatever it likes.
    open func startVPNTunnel(options: [String: Any]? = nil) throws { try start() }
    open func stopVPNTunnel() { stop() }
    /// Nothing goes wrong here.
    @preconcurrency open func fetchLastDisconnectError(completionHandler handler: @escaping @Sendable ((any Error)?) -> Void) { later { handler(nil) } }
    nonisolated(nonsending) open func fetchLastDisconnectError() async throws {}

    func check() throws {
        guard let owner, owner.isSaved else { throw NEVPNError(.configurationInvalid) }
        guard owner.isSwitchedOn else { throw NEVPNError(.configurationDisabled) }
    }
    func start() throws {
        try check()
        guard !isWanted else { return }
        isWanted = true
        turn += 1
        change(to: .connecting, turn: turn, after: 0)
        change(to: .connected, turn: turn, after: 1)
    }
    func stop() {
        guard isWanted else { return }
        isWanted = false
        turn += 1
        change(to: .disconnecting, turn: turn, after: 0)
        change(to: .disconnected, turn: turn, after: 0.3)
    }
    /// Whether there is a saved configuration to connect with.
    func exists(_ exists: Bool) {
        guard exists == (status == .invalid) else { return }
        turn += 1
        isWanted = false
        set(exists ? .disconnected : .invalid)
    }

    private func change(to status: NEVPNStatus, turn: Int, after seconds: Double) {
        later(after: seconds) { [self] in
            guard turn == self.turn, status != self.status else { return }
            set(status)
        }
    }
    private func set(_ status: NEVPNStatus) {
        self.status = status
        connectedDate = status == .connected || status == .disconnecting ? connectedDate ?? Date() : nil
        NotificationCenter.default.post(name: .NEVPNStatusDidChange, object: self)
    }
}

open class NETunnelProviderSession: NEVPNConnection {
    open func startTunnel(options: [String: Any]? = nil) throws { try startVPNTunnel(options: nil) }
    open func stopTunnel() { stopVPNTunnel() }
    /// The extension isn't there to answer.
    open func sendProviderMessage(_ messageData: Data, responseHandler: ((Data?) -> Void)? = nil) throws {
        try check()
        later { responseHandler?(nil) }
    }
}
