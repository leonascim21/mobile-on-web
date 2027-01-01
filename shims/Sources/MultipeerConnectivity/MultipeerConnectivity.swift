// A browser stand-in for Apple's MultipeerConnectivity. A web page can't look for devices nearby, so it
// is as if the phone were alone in the room: advertising and browsing start, nobody is found, nobody
// calls, and a session has no peers. What is sent to someone all the same fails with `notConnected`.
@_exported import Foundation

public let kMCSessionMinimumNumberOfPeers = 2
public let kMCSessionMaximumNumberOfPeers = 8

public enum MCSessionState: Int, Sendable { case notConnected = 0, connecting, connected }
public enum MCSessionSendDataMode: Int, Sendable { case reliable = 0, unreliable }
public enum MCEncryptionPreference: Int, Sendable { case optional = 0, required, none }

/// A device. Two are only equal if one is a copy of the other, whatever their names.
open class MCPeerID: NSObject, NSCopying, NSSecureCoding, @unchecked Sendable {
    public let displayName: String
    private let id: String

    public init(displayName myDisplayName: String) {
        displayName = myDisplayName
        id = UUID().uuidString
    }

    // Apps keep their own between launches.
    open class var supportsSecureCoding: Bool { true }
    public required init?(coder: NSCoder) {
        guard let name = coder.decodeObject(forKey: "name") as? String, let id = coder.decodeObject(forKey: "id") as? String else { return nil }
        displayName = name
        self.id = id
    }
    open func encode(with coder: NSCoder) {
        coder.encode(displayName, forKey: "name")
        coder.encode(id, forKey: "id")
    }
    open func copy(with zone: NSZone? = nil) -> Any { self }
    open override func isEqual(_ object: Any?) -> Bool { (object as? MCPeerID)?.id == id }
    open override var hash: Int { id.hashValue }
    open override var description: String { "<MCPeerID DisplayName = \(displayName)>" }
}

// MARK: - Sessions

@preconcurrency
public protocol MCSessionDelegate: AnyObject {
    func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState)
    func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID)
    func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID)
    func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress)
    func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: (any Error)?)
    func session(_ session: MCSession, didReceiveCertificate certificate: [Any]?, fromPeer peerID: MCPeerID, certificateHandler: @escaping (Bool) -> Void)
}

extension MCSessionDelegate {
    public func session(_ session: MCSession, didReceiveCertificate certificate: [Any]?, fromPeer peerID: MCPeerID, certificateHandler: @escaping (Bool) -> Void) { certificateHandler(true) }
}

open class MCSession: NSObject {
    open weak var delegate: (any MCSessionDelegate)?
    public let myPeerID: MCPeerID
    open private(set) var securityIdentity: [Any]?
    public let encryptionPreference: MCEncryptionPreference
    open var connectedPeers: [MCPeerID] { [] }

    public init(peer myPeerID: MCPeerID, securityIdentity identity: [Any]?, encryptionPreference: MCEncryptionPreference) {
        self.myPeerID = myPeerID
        securityIdentity = identity
        self.encryptionPreference = encryptionPreference
    }
    public convenience init(peer myPeerID: MCPeerID) { self.init(peer: myPeerID, securityIdentity: nil, encryptionPreference: .required) }

    open func send(_ data: Data, toPeers peerIDs: [MCPeerID], with mode: MCSessionSendDataMode) throws {
        throw MCError(peerIDs.isEmpty ? .invalidParameter : .notConnected)
    }
    @discardableResult
    open func sendResource(at resourceURL: URL, withName resourceName: String, toPeer peerID: MCPeerID, withCompletionHandler completionHandler: (((any Error)?) -> Void)? = nil) -> Progress? {
        nonisolated(unsafe) let completionHandler = completionHandler
        DispatchQueue.main.async { completionHandler?(MCError(.notConnected)) }
        return nil
    }
    open func startStream(withName streamName: String, toPeer peerID: MCPeerID) throws -> OutputStream { throw MCError(.notConnected) }
    open func disconnect() {}

    @preconcurrency open func nearbyConnectionData(forPeer peerID: MCPeerID, withCompletionHandler completionHandler: @escaping @Sendable (Data?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, MCError(.unavailable)) }
    }
    nonisolated(nonsending) open func nearbyConnectionData(forPeer peerID: MCPeerID) async throws -> Data { throw MCError(.unavailable) }
    open func connectPeer(_ peerID: MCPeerID, withNearbyConnectionData data: Data) {}
    open func cancelConnectPeer(_ peerID: MCPeerID) {}
}

// MARK: - Finding each other

@preconcurrency
public protocol MCNearbyServiceAdvertiserDelegate: AnyObject {
    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID, withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void)
    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: any Error)
}

extension MCNearbyServiceAdvertiserDelegate {
    public func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: any Error) {}
}

open class MCNearbyServiceAdvertiser: NSObject {
    open weak var delegate: (any MCNearbyServiceAdvertiserDelegate)?
    public let myPeerID: MCPeerID
    public let discoveryInfo: [String: String]?
    public let serviceType: String
    public init(peer myPeerID: MCPeerID, discoveryInfo info: [String: String]?, serviceType: String) {
        self.myPeerID = myPeerID
        discoveryInfo = info
        self.serviceType = serviceType
    }
    open func startAdvertisingPeer() {}
    open func stopAdvertisingPeer() {}
}

@preconcurrency
public protocol MCNearbyServiceBrowserDelegate: AnyObject {
    func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?)
    func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID)
    func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: any Error)
}

extension MCNearbyServiceBrowserDelegate {
    public func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: any Error) {}
}

open class MCNearbyServiceBrowser: NSObject {
    open weak var delegate: (any MCNearbyServiceBrowserDelegate)?
    public let myPeerID: MCPeerID
    public let serviceType: String
    public init(peer myPeerID: MCPeerID, serviceType: String) {
        self.myPeerID = myPeerID
        self.serviceType = serviceType
    }
    open func startBrowsingForPeers() {}
    open func stopBrowsingForPeers() {}

    /// Nobody answers. The session hears so when the time is up.
    open func invitePeer(_ peerID: MCPeerID, to session: MCSession, withContext context: Data?, timeout: TimeInterval) {
        nonisolated(unsafe) weak let session = session
        DispatchQueue.main.asyncAfter(deadline: .now() + (timeout > 0 ? timeout : 30)) {
            guard let session else { return }
            session.delegate?.session(session, peer: peerID, didChange: .notConnected)
        }
    }
}
