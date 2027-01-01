// A browser stand-in for Apple's HomeKit. A web page can't reach lamps and locks, so the visitor has a home
// without accessories. Access is given without a question, and rooms, zones, scenes and automations can be
// made, renamed and removed until the page is closed. Adding an accessory is as if the visitor had tapped Cancel.
@_exported import Foundation

/// Answers a moment later, with what the work throws. A page has one thread, so anything can be handed over.
func answer(_ completion: @escaping @Sendable ((any Error)?) -> Void, _ work: @escaping () throws -> Void) {
    nonisolated(unsafe) let work = work
    DispatchQueue.main.async {
        do {
            try work()
            completion(nil)
        } catch {
            completion(error)
        }
    }
}

/// Waits for such an answer.
nonisolated(nonsending) func finish(_ start: (@escaping @Sendable ((any Error)?) -> Void) -> Void) async throws {
    try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
        start { error in if let error { done.resume(throwing: error) } else { done.resume() } }
    }
}

/// The name as HomeKit takes it: not empty, and not one that something of the kind already has.
func checked(_ name: String, among others: [String], _ taken: HMError.Code = .objectWithSimilarNameExistsInHome) throws -> String {
    let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !name.isEmpty else { throw HMError(.stringShorterThanMinimum) }
    guard name.count <= 64 else { throw HMError(.stringLongerThanMaximum) }
    guard !others.contains(where: { $0.caseInsensitiveCompare(name) == .orderedSame }) else { throw HMError(taken) }
    return name
}

public struct HMHomeManagerAuthorizationStatus: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let determined = Self(rawValue: 1 << 0)
    public static let restricted = Self(rawValue: 1 << 1)
    public static let authorized = Self(rawValue: 1 << 2)
}

@preconcurrency
public protocol HMHomeManagerDelegate: NSObjectProtocol {
    func homeManagerDidUpdateHomes(_ manager: HMHomeManager)
    func homeManagerDidUpdatePrimaryHome(_ manager: HMHomeManager)
    func homeManager(_ manager: HMHomeManager, didAdd home: HMHome)
    func homeManager(_ manager: HMHomeManager, didRemove home: HMHome)
    func homeManager(_ manager: HMHomeManager, didUpdate status: HMHomeManagerAuthorizationStatus)
    func homeManager(_ manager: HMHomeManager, didReceiveAddAccessoryRequest request: HMAddAccessoryRequest)
}

extension HMHomeManagerDelegate {
    public func homeManagerDidUpdateHomes(_ manager: HMHomeManager) {}
    public func homeManagerDidUpdatePrimaryHome(_ manager: HMHomeManager) {}
    public func homeManager(_ manager: HMHomeManager, didAdd home: HMHome) {}
    public func homeManager(_ manager: HMHomeManager, didRemove home: HMHome) {}
    public func homeManager(_ manager: HMHomeManager, didUpdate status: HMHomeManagerAuthorizationStatus) {}
    public func homeManager(_ manager: HMHomeManager, didReceiveAddAccessoryRequest request: HMAddAccessoryRequest) {}
}

/// The homes of the visitor.
open class HMHomeManager: NSObject, @unchecked Sendable {
    // All managers of an app have the same homes. A page has one thread.
    nonisolated(unsafe) static var known: [HMHome] = [HMHome(name: "My Home")]
    nonisolated(unsafe) static weak var primary: HMHome?
    private var isReady = false

    open weak var delegate: (any HMHomeManagerDelegate)?
    /// Empty at first, as on a phone: the delegate hears when they are there.
    open var homes: [HMHome] { isReady ? Self.known : [] }
    open var primaryHome: HMHome? { homes.first { $0.isPrimary } }
    open private(set) var authorizationStatus: HMHomeManagerAuthorizationStatus = []

    public override init() {
        super.init()
        DispatchQueue.main.async { [self] in
            isReady = true
            authorizationStatus = [.determined, .authorized]
            delegate?.homeManager(self, didUpdate: authorizationStatus)
            delegate?.homeManagerDidUpdateHomes(self)
        }
    }

    @preconcurrency open func addHome(withName homeName: String, completionHandler completion: @escaping @Sendable (HMHome?, (any Error)?) -> Void) {
        nonisolated(unsafe) var home: HMHome?
        answer({ completion($0 == nil ? home : nil, $0) }) {
            home = HMHome(name: try checked(homeName, among: Self.known.map(\.name), .homeWithSimilarNameExists))
            Self.known.append(home!)
        }
    }
    open func addHome(named homeName: String) async throws -> HMHome {
        try await withCheckedThrowingContinuation { done in addHome(withName: homeName) { done.resume(with: result($0, $1)) } }
    }
    @preconcurrency open func removeHome(_ home: HMHome, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            guard Self.known.contains(home) else { throw HMError(.notFound) }
            Self.known.removeAll { $0 == home }
            if Self.primary == home { Self.primary = nil }
        }
    }
    open func removeHome(_ home: HMHome) async throws { try await finish { removeHome(home, completionHandler: $0) } }
    @preconcurrency open func updatePrimaryHome(_ home: HMHome, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            guard Self.known.contains(home) else { throw HMError(.notFound) }
            Self.primary = home
        }
    }
    open func updatePrimaryHome(_ home: HMHome) async throws { try await finish { updatePrimaryHome(home, completionHandler: $0) } }
    @preconcurrency open func findVendorAccessory(hapPublicKey: Data, completionHandler completion: @escaping @Sendable (HMAccessory?, (any Error)?) -> Void) {
        answer({ completion(nil, $0) }) {}
    }
    open func findVendorAccessory(hapPublicKey: Data) async throws -> HMAccessory? { nil }
}

func result<Value>(_ value: Value?, _ error: (any Error)?) -> Result<Value, any Error> {
    value.map { .success($0) } ?? .failure(error ?? HMError(.genericError))
}

// MARK: - Adding accessories

/// Shows the system's sheet on a phone. Here it is as if the visitor had closed it.
open class HMAccessorySetupManager: NSObject, @unchecked Sendable {
    open class var isSupported: Bool { true }
    public override init() { super.init() }
    @preconcurrency open func performAccessorySetup(using request: HMAccessorySetupRequest, completionHandler completion: @escaping @Sendable (HMAccessorySetupResult?, (any Error)?) -> Void) {
        answer({ completion(nil, $0) }) { throw HMError(.operationCancelled) }
    }
    open func performAccessorySetup(using request: HMAccessorySetupRequest) async throws -> HMAccessorySetupResult { throw HMError(.operationCancelled) }
}

open class HMAccessorySetupRequest: NSObject, NSCopying, @unchecked Sendable {
    open var homeUniqueIdentifier: UUID?
    open var suggestedRoomUniqueIdentifier: UUID?
    open var suggestedAccessoryName: String?
    open var payload: HMAccessorySetupPayload?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = HMAccessorySetupRequest()
        copy.homeUniqueIdentifier = homeUniqueIdentifier
        copy.suggestedRoomUniqueIdentifier = suggestedRoomUniqueIdentifier
        copy.suggestedAccessoryName = suggestedAccessoryName
        copy.payload = payload
        return copy
    }
}

open class HMAccessorySetupResult: NSObject, NSCopying, @unchecked Sendable {
    open var homeUniqueIdentifier: UUID { UUID() }
    open var accessoryUniqueIdentifiers: [UUID] { [] }
    override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class HMAccessoryOwnershipToken: NSObject, @unchecked Sendable {
    public init?(data: Data) { if data.isEmpty { return nil } }
}

open class HMAccessorySetupPayload: NSObject, @unchecked Sendable {
    public init?(url setupPayloadURL: URL?) {}
    public init?(url setupPayloadURL: URL, ownershipToken: HMAccessoryOwnershipToken?) {}
}

/// Another app that asks this one to add an accessory. None does.
open class HMAddAccessoryRequest: NSObject {
    open private(set) var home: HMHome
    open var accessoryName: String { "" }
    open var accessoryCategory: HMAccessoryCategory { HMAccessoryCategory() }
    open var requiresSetupPayloadURL: Bool { false }
    init(home: HMHome) { self.home = home }
    open func makePayload(ownershipToken: HMAccessoryOwnershipToken) -> HMAccessorySetupPayload? { nil }
    open func makePayload(url setupPayloadURL: URL, ownershipToken: HMAccessoryOwnershipToken) -> HMAccessorySetupPayload? { nil }
}

@preconcurrency
public protocol HMAccessoryBrowserDelegate: NSObjectProtocol {
    func accessoryBrowser(_ browser: HMAccessoryBrowser, didFindNewAccessory accessory: HMAccessory)
    func accessoryBrowser(_ browser: HMAccessoryBrowser, didRemoveNewAccessory accessory: HMAccessory)
}

extension HMAccessoryBrowserDelegate {
    public func accessoryBrowser(_ browser: HMAccessoryBrowser, didFindNewAccessory accessory: HMAccessory) {}
    public func accessoryBrowser(_ browser: HMAccessoryBrowser, didRemoveNewAccessory accessory: HMAccessory) {}
}

/// Looks for new accessories nearby, and finds none.
open class HMAccessoryBrowser: NSObject, @unchecked Sendable {
    open weak var delegate: (any HMAccessoryBrowserDelegate)?
    open var discoveredAccessories: [HMAccessory] { [] }
    public override init() { super.init() }
    open func startSearchingForNewAccessories() {}
    open func stopSearchingForNewAccessories() {}
}
