import Foundation

public enum HMHomeHubState: UInt, Sendable { case notAvailable = 0, connected, disconnected }

/// Hears of what others change, never of what the app itself does. Nobody else has a key to this home.
@preconcurrency
public protocol HMHomeDelegate: NSObjectProtocol {
    func homeDidUpdateName(_ home: HMHome)
    func home(_ home: HMHome, didAdd accessory: HMAccessory)
    func home(_ home: HMHome, didUpdate room: HMRoom, for accessory: HMAccessory)
    func home(_ home: HMHome, didRemove accessory: HMAccessory)
    func home(_ home: HMHome, didAdd room: HMRoom)
    func home(_ home: HMHome, didUpdateNameFor room: HMRoom)
    func home(_ home: HMHome, didAdd room: HMRoom, to zone: HMZone)
    func home(_ home: HMHome, didRemove room: HMRoom, from zone: HMZone)
    func home(_ home: HMHome, didRemove room: HMRoom)
    func home(_ home: HMHome, didAdd zone: HMZone)
    func home(_ home: HMHome, didUpdateNameFor zone: HMZone)
    func home(_ home: HMHome, didRemove zone: HMZone)
    func home(_ home: HMHome, didAdd user: HMUser)
    func home(_ home: HMHome, didRemove user: HMUser)
    func homeDidUpdateAccessControl(forCurrentUser home: HMHome)
    func home(_ home: HMHome, didUpdate homeHubState: HMHomeHubState)
    func homeDidUpdateSupportedFeatures(_ home: HMHome)
    func home(_ home: HMHome, didAdd group: HMServiceGroup)
    func home(_ home: HMHome, didUpdateNameFor group: HMServiceGroup)
    func home(_ home: HMHome, didAdd service: HMService, to group: HMServiceGroup)
    func home(_ home: HMHome, didRemove service: HMService, from group: HMServiceGroup)
    func home(_ home: HMHome, didRemove group: HMServiceGroup)
    func home(_ home: HMHome, didAdd actionSet: HMActionSet)
    func home(_ home: HMHome, didUpdateNameFor actionSet: HMActionSet)
    func home(_ home: HMHome, didUpdateActionsFor actionSet: HMActionSet)
    func home(_ home: HMHome, didRemove actionSet: HMActionSet)
    func home(_ home: HMHome, didAdd trigger: HMTrigger)
    func home(_ home: HMHome, didUpdateNameFor trigger: HMTrigger)
    func home(_ home: HMHome, didUpdate trigger: HMTrigger)
    func home(_ home: HMHome, didRemove trigger: HMTrigger)
    func home(_ home: HMHome, didEncounterError error: any Error, for accessory: HMAccessory)
    func home(_ home: HMHome, didUnblockAccessory accessory: HMAccessory)
}

extension HMHomeDelegate {
    public func homeDidUpdateName(_ home: HMHome) {}
    public func home(_ home: HMHome, didAdd accessory: HMAccessory) {}
    public func home(_ home: HMHome, didUpdate room: HMRoom, for accessory: HMAccessory) {}
    public func home(_ home: HMHome, didRemove accessory: HMAccessory) {}
    public func home(_ home: HMHome, didAdd room: HMRoom) {}
    public func home(_ home: HMHome, didUpdateNameFor room: HMRoom) {}
    public func home(_ home: HMHome, didAdd room: HMRoom, to zone: HMZone) {}
    public func home(_ home: HMHome, didRemove room: HMRoom, from zone: HMZone) {}
    public func home(_ home: HMHome, didRemove room: HMRoom) {}
    public func home(_ home: HMHome, didAdd zone: HMZone) {}
    public func home(_ home: HMHome, didUpdateNameFor zone: HMZone) {}
    public func home(_ home: HMHome, didRemove zone: HMZone) {}
    public func home(_ home: HMHome, didAdd user: HMUser) {}
    public func home(_ home: HMHome, didRemove user: HMUser) {}
    public func homeDidUpdateAccessControl(forCurrentUser home: HMHome) {}
    public func home(_ home: HMHome, didUpdate homeHubState: HMHomeHubState) {}
    public func homeDidUpdateSupportedFeatures(_ home: HMHome) {}
    public func home(_ home: HMHome, didAdd group: HMServiceGroup) {}
    public func home(_ home: HMHome, didUpdateNameFor group: HMServiceGroup) {}
    public func home(_ home: HMHome, didAdd service: HMService, to group: HMServiceGroup) {}
    public func home(_ home: HMHome, didRemove service: HMService, from group: HMServiceGroup) {}
    public func home(_ home: HMHome, didRemove group: HMServiceGroup) {}
    public func home(_ home: HMHome, didAdd actionSet: HMActionSet) {}
    public func home(_ home: HMHome, didUpdateNameFor actionSet: HMActionSet) {}
    public func home(_ home: HMHome, didUpdateActionsFor actionSet: HMActionSet) {}
    public func home(_ home: HMHome, didRemove actionSet: HMActionSet) {}
    public func home(_ home: HMHome, didAdd trigger: HMTrigger) {}
    public func home(_ home: HMHome, didUpdateNameFor trigger: HMTrigger) {}
    public func home(_ home: HMHome, didUpdate trigger: HMTrigger) {}
    public func home(_ home: HMHome, didRemove trigger: HMTrigger) {}
    public func home(_ home: HMHome, didEncounterError error: any Error, for accessory: HMAccessory) {}
    public func home(_ home: HMHome, didUnblockAccessory accessory: HMAccessory) {}
}

open class HMHome: NSObject, @unchecked Sendable {
    open weak var delegate: (any HMHomeDelegate)?
    public let uniqueIdentifier = UUID()
    open private(set) var name: String
    open private(set) var rooms: [HMRoom] = []
    open private(set) var zones: [HMZone] = []
    open private(set) var serviceGroups: [HMServiceGroup] = []
    open private(set) var actionSets: [HMActionSet] = []
    open private(set) var triggers: [HMTrigger] = []
    public let currentUser = HMUser()
    private lazy var everywhere = HMRoom(name: name, home: self)

    init(name: String) {
        self.name = name
        super.init()
        actionSets = [("Good Morning", HMActionSetTypeWakeUp), ("Good Night", HMActionSetTypeSleep), ("Leave Home", HMActionSetTypeHomeDeparture),
                      ("Arrive Home", HMActionSetTypeHomeArrival)].map { HMActionSet(name: $0, type: $1, home: self) }
    }

    open var isPrimary: Bool { (HMHomeManager.primary ?? HMHomeManager.known.first) === self }
    open var homeHubState: HMHomeHubState { .notAvailable }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.name = try checked(name, among: HMHomeManager.known.filter { $0 !== self }.map(\.name), .homeWithSimilarNameExists)
            everywhere.name = self.name
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }

    // MARK: Accessories

    open var accessories: [HMAccessory] { [] }
    open var supportsAddingNetworkRouter: Bool { false }
    open func servicesWithTypes(_ serviceTypes: [String]) -> [HMService]? { [] }
    @preconcurrency open func addAndSetupAccessories(completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.operationCancelled)
        }
    }
    open func addAndSetupAccessories() async throws { try await finish { addAndSetupAccessories(completionHandler: $0) } }
    open func addAndSetUpAccessories() async throws { try await addAndSetupAccessories() }
    @preconcurrency open func addAndSetupAccessories(with payload: HMAccessorySetupPayload, completionHandler completion: @escaping @Sendable ([HMAccessory]?, (any Error)?) -> Void) {
        answer({ completion(nil, $0) }) { throw HMError(.operationCancelled) }
    }
    open func addAndSetUpAccessories(payload: HMAccessorySetupPayload) async throws -> [HMAccessory] { throw HMError(.operationCancelled) }
    @preconcurrency open func addAccessory(_ accessory: HMAccessory, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryDiscoveryFailed)
        }
    }
    open func addAccessory(_ accessory: HMAccessory) async throws { try await finish { addAccessory(accessory, completionHandler: $0) } }
    @preconcurrency open func assignAccessory(_ accessory: HMAccessory, to room: HMRoom, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.objectNotAssociatedToAnyHome)
        }
    }
    open func assignAccessory(_ accessory: HMAccessory, to room: HMRoom) async throws { try await finish { assignAccessory(accessory, to: room, completionHandler: $0) } }
    @preconcurrency open func removeAccessory(_ accessory: HMAccessory, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.notFound)
        }
    }
    open func removeAccessory(_ accessory: HMAccessory) async throws { try await finish { removeAccessory(accessory, completionHandler: $0) } }
    @preconcurrency open func unblockAccessory(_ accessory: HMAccessory, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.notFound)
        }
    }
    open func unblockAccessory(_ accessory: HMAccessory) async throws { try await finish { unblockAccessory(accessory, completionHandler: $0) } }

    // MARK: Rooms, zones and groups

    /// The room of what isn’t in one.
    open func roomForEntireHome() -> HMRoom { everywhere }
    @preconcurrency open func addRoom(withName roomName: String, completionHandler completion: @escaping @Sendable (HMRoom?, (any Error)?) -> Void) {
        add(roomName, to: \.rooms, name: \.name, completion) { HMRoom(name: $0, home: self) }
    }
    open func addRoom(named roomName: String) async throws -> HMRoom {
        try await withCheckedThrowingContinuation { done in addRoom(withName: roomName) { done.resume(with: result($0, $1)) } }
    }
    @preconcurrency open func removeRoom(_ room: HMRoom, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard rooms.contains(room) else { throw HMError(.notFound) }
            rooms.removeAll { $0 == room }
            zones.forEach { $0.rooms.removeAll { $0 == room } }
        }
    }
    open func removeRoom(_ room: HMRoom) async throws { try await finish { removeRoom(room, completionHandler: $0) } }

    @preconcurrency open func addZone(withName zoneName: String, completionHandler completion: @escaping @Sendable (HMZone?, (any Error)?) -> Void) {
        add(zoneName, to: \.zones, name: \.name, completion) { HMZone(name: $0, home: self) }
    }
    open func addZone(named zoneName: String) async throws -> HMZone {
        try await withCheckedThrowingContinuation { done in addZone(withName: zoneName) { done.resume(with: result($0, $1)) } }
    }
    @preconcurrency open func removeZone(_ zone: HMZone, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard zones.contains(zone) else { throw HMError(.notFound) }
            zones.removeAll { $0 == zone }
        }
    }
    open func removeZone(_ zone: HMZone) async throws { try await finish { removeZone(zone, completionHandler: $0) } }

    @preconcurrency open func addServiceGroup(withName serviceGroupName: String, completionHandler completion: @escaping @Sendable (HMServiceGroup?, (any Error)?) -> Void) {
        add(serviceGroupName, to: \.serviceGroups, name: \.name, completion) { HMServiceGroup(name: $0, home: self) }
    }
    open func addServiceGroup(named serviceGroupName: String) async throws -> HMServiceGroup {
        try await withCheckedThrowingContinuation { done in addServiceGroup(withName: serviceGroupName) { done.resume(with: result($0, $1)) } }
    }
    @preconcurrency open func removeServiceGroup(_ group: HMServiceGroup, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard serviceGroups.contains(group) else { throw HMError(.notFound) }
            serviceGroups.removeAll { $0 == group }
        }
    }
    open func removeServiceGroup(_ group: HMServiceGroup) async throws { try await finish { removeServiceGroup(group, completionHandler: $0) } }

    // MARK: Scenes and automations

    @preconcurrency open func addActionSet(withName actionSetName: String, completionHandler completion: @escaping @Sendable (HMActionSet?, (any Error)?) -> Void) {
        add(actionSetName, to: \.actionSets, name: \.name, completion) { HMActionSet(name: $0, type: HMActionSetTypeUserDefined, home: self) }
    }
    open func addActionSet(named actionSetName: String) async throws -> HMActionSet {
        try await withCheckedThrowingContinuation { done in addActionSet(withName: actionSetName) { done.resume(with: result($0, $1)) } }
    }
    @preconcurrency open func removeActionSet(_ actionSet: HMActionSet, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard actionSets.contains(actionSet) else { throw HMError(.notFound) }
            guard actionSet.actionSetType == HMActionSetTypeUserDefined else { throw HMError(.cannotRemoveBuiltinActionSet) }
            actionSets.removeAll { $0 == actionSet }
            triggers.forEach { $0.actionSets.removeAll { $0 == actionSet } }
        }
    }
    open func removeActionSet(_ actionSet: HMActionSet) async throws { try await finish { removeActionSet(actionSet, completionHandler: $0) } }
    @preconcurrency open func executeActionSet(_ actionSet: HMActionSet, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard self.actionSets.contains(actionSet) else { throw HMError(.notFound) }
            guard !actionSet.actions.isEmpty else { throw HMError(.noActionsInActionSet) }
            actionSet.lastExecutionDate = Date()
        }
    }
    open func executeActionSet(_ actionSet: HMActionSet) async throws { try await finish { executeActionSet(actionSet, completionHandler: $0) } }
    open func builtinActionSet(ofType actionSetType: String) -> HMActionSet? {
        actionSetType == HMActionSetTypeUserDefined ? nil : actionSets.first { $0.actionSetType == actionSetType }
    }

    @preconcurrency open func addTrigger(_ trigger: HMTrigger, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard trigger.home == nil else { throw HMError(.objectAlreadyAssociatedToHome) }
            trigger.name = try checked(trigger.name, among: triggers.map(\.name))
            trigger.home = self
            triggers.append(trigger)
        }
    }
    open func addTrigger(_ trigger: HMTrigger) async throws { try await finish { addTrigger(trigger, completionHandler: $0) } }
    @preconcurrency open func removeTrigger(_ trigger: HMTrigger, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard triggers.contains(trigger) else { throw HMError(.notFound) }
            trigger.home = nil
            triggers.removeAll { $0 == trigger }
        }
    }
    open func removeTrigger(_ trigger: HMTrigger) async throws { try await finish { removeTrigger(trigger, completionHandler: $0) } }

    // MARK: People

    open var users: [HMUser] { [] }
    /// Shows the system's sheet on a phone. There is nobody to invite.
    @preconcurrency open func manageUsers(completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) { answer(completion) { throw HMError(.operationCancelled) } }
    open func manageUsers() async throws { try await finish { manageUsers(completionHandler: $0) } }
    open func homeAccessControl(for user: HMUser) -> HMHomeAccessControl { HMHomeAccessControl() }

    private func add<Part>(_ name: String, to parts: ReferenceWritableKeyPath<HMHome, [Part]>, name nameOf: KeyPath<Part, String>,
                           _ completion: @escaping @Sendable (Part?, (any Error)?) -> Void, _ make: @escaping (String) -> Part) {
        nonisolated(unsafe) var part: Part?
        answer({ completion($0 == nil ? part : nil, $0) }) { [self] in
            part = make(try checked(name, among: self[keyPath: parts].map { $0[keyPath: nameOf] }))
            self[keyPath: parts].append(part!)
        }
    }
}

open class HMUser: NSObject, @unchecked Sendable {
    open var name: String { "Demo User" }
    public let uniqueIdentifier = UUID()
    override init() { super.init() }
}

open class HMAccessControl: NSObject, @unchecked Sendable {}
open class HMHomeAccessControl: HMAccessControl, @unchecked Sendable {
    open var isAdministrator: Bool { true }
    override init() { super.init() }
}

open class HMRoom: NSObject, @unchecked Sendable {
    open internal(set) var name: String
    public let uniqueIdentifier = UUID()
    open var accessories: [HMAccessory] { [] }
    private weak var home: HMHome?
    init(name: String, home: HMHome) {
        self.name = name
        self.home = home
    }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard let home, home.rooms.contains(self) else { throw HMError(.roomForHomeCannotBeUpdated) }
            self.name = try checked(name, among: home.rooms.filter { $0 !== self }.map(\.name))
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
}

/// Rooms that belong together, such as a floor.
open class HMZone: NSObject, @unchecked Sendable {
    open private(set) var name: String
    open internal(set) var rooms: [HMRoom] = []
    public let uniqueIdentifier = UUID()
    private weak var home: HMHome?
    init(name: String, home: HMHome) {
        self.name = name
        self.home = home
    }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.name = try checked(name, among: (home?.zones ?? []).filter { $0 !== self }.map(\.name))
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func addRoom(_ room: HMRoom, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard home?.roomForEntireHome() != room else { throw HMError(.roomForHomeCannotBeInZone) }
            guard !rooms.contains(room) else { throw HMError(.alreadyExists) }
            rooms.append(room)
        }
    }
    open func addRoom(_ room: HMRoom) async throws { try await finish { addRoom(room, completionHandler: $0) } }
    @preconcurrency open func removeRoom(_ room: HMRoom, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard rooms.contains(room) else { throw HMError(.notFound) }
            rooms.removeAll { $0 == room }
        }
    }
    open func removeRoom(_ room: HMRoom) async throws { try await finish { removeRoom(room, completionHandler: $0) } }
}

/// Services that are switched together.
open class HMServiceGroup: NSObject, @unchecked Sendable {
    open private(set) var name: String
    open private(set) var services: [HMService] = []
    public let uniqueIdentifier = UUID()
    private weak var home: HMHome?
    init(name: String, home: HMHome) {
        self.name = name
        self.home = home
    }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.name = try checked(name, among: (home?.serviceGroups ?? []).filter { $0 !== self }.map(\.name))
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func addService(_ service: HMService, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard !services.contains(service) else { throw HMError(.alreadyExists) }
            services.append(service)
        }
    }
    open func addService(_ service: HMService) async throws { try await finish { addService(service, completionHandler: $0) } }
    @preconcurrency open func removeService(_ service: HMService, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard services.contains(service) else { throw HMError(.notFound) }
            services.removeAll { $0 == service }
        }
    }
    open func removeService(_ service: HMService) async throws { try await finish { removeService(service, completionHandler: $0) } }
}
