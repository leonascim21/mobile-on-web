// A browser stand-in for Apple's GroupActivities. A web page is never in a FaceTime call or a Messages
// conversation: this device can't share an activity, no session ever starts, and an app goes on by itself.
@_exported import SwiftUI
@_exported import Combine
@_exported import CoreTransferable
@_exported import UIKit

// MARK: - Activities

public protocol GroupActivity: Decodable, Encodable {
    typealias Sessions = GroupSession<Self>.Sessions
    static var activityIdentifier: String { get }
    var metadata: GroupActivityMetadata { get async }
}

extension GroupActivity {
    public static var activityIdentifier: String { (Bundle.main.bundleIdentifier ?? "app") + "." + String(describing: Self.self) }
    /// Nobody is there to share with.
    public func prepareForActivation() async -> GroupActivityActivationResult { .activationDisabled }
    @discardableResult public func activate() async throws -> Bool { false }
    public static func sessions() -> Sessions { Sessions() }
}

public enum GroupActivityActivationResult: Hashable, Sendable { case activationDisabled, activationPreferred, cancelled }

public struct GroupActivityMetadata: Codable, Equatable, Sendable {
    public struct ActivityType: Hashable, Sendable {
        let name: String
        public static let generic = ActivityType(name: "generic")
        public static let watchTogether = ActivityType(name: "watchTogether")
        public static let listenTogether = ActivityType(name: "listenTogether")
        public static let playTogether = ActivityType(name: "playTogether")
        public static let readTogether = ActivityType(name: "readTogether")
        public static let learnTogether = ActivityType(name: "learnTogether")
        public static let createTogether = ActivityType(name: "createTogether")
        public static let exploreTogether = ActivityType(name: "exploreTogether")
        public static let shopTogether = ActivityType(name: "shopTogether")
        public static let workoutTogether = ActivityType(name: "workoutTogether")
    }
    public struct LifetimePolicy: Hashable, Sendable {
        let name: String
        public static let automatic = LifetimePolicy(name: "automatic")
        public static let endsWhenInitiatorLeaves = LifetimePolicy(name: "endsWhenInitiatorLeaves")
    }

    public var title: String?
    public var subtitle: String?
    public var previewImage: CGImage?
    public var fallbackURL: URL?
    public var type = ActivityType.generic
    public var supportsContinuationOnTV = false
    public var preferredBroadcastOptions: BroadcastOptions = []
    public var sceneAssociationBehavior = SceneAssociationBehavior.default
    public var lifetimePolicy = LifetimePolicy.automatic
    public init() {}

    private enum CodingKeys: String, CodingKey { case title, subtitle, fallbackURL, type, supportsContinuationOnTV, preferredBroadcastOptions, lifetimePolicy }
    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        title = try values.decodeIfPresent(String.self, forKey: .title)
        subtitle = try values.decodeIfPresent(String.self, forKey: .subtitle)
        fallbackURL = try values.decodeIfPresent(URL.self, forKey: .fallbackURL)
        type = ActivityType(name: try values.decode(String.self, forKey: .type))
        supportsContinuationOnTV = try values.decode(Bool.self, forKey: .supportsContinuationOnTV)
        preferredBroadcastOptions = BroadcastOptions(rawValue: try values.decode(Int.self, forKey: .preferredBroadcastOptions))
        lifetimePolicy = LifetimePolicy(name: try values.decode(String.self, forKey: .lifetimePolicy))
    }
    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encodeIfPresent(title, forKey: .title)
        try values.encodeIfPresent(subtitle, forKey: .subtitle)
        try values.encodeIfPresent(fallbackURL, forKey: .fallbackURL)
        try values.encode(type.name, forKey: .type)
        try values.encode(supportsContinuationOnTV, forKey: .supportsContinuationOnTV)
        try values.encode(preferredBroadcastOptions.rawValue, forKey: .preferredBroadcastOptions)
        try values.encode(lifetimePolicy.name, forKey: .lifetimePolicy)
    }
}

public struct BroadcastOptions: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let mirroredVideo = BroadcastOptions(rawValue: 1)
}

public struct SceneAssociationBehavior: Equatable, Sendable {
    enum Kind: Equatable { case automatic, none, content(String) }
    let kind: Kind
    public static let `default` = SceneAssociationBehavior(kind: .automatic)
    public static let none = SceneAssociationBehavior(kind: .none)
    public static func content(_ contentIdentifier: String) -> SceneAssociationBehavior { SceneAssociationBehavior(kind: .content(contentIdentifier)) }
}

public struct GroupActivityAssociationKind: Hashable, Sendable {
    let identifier: String
    public static func primary(_ identifier: String) -> GroupActivityAssociationKind { .init(identifier: identifier) }
}

extension View {
    public nonisolated func groupActivityAssociation(_ kind: GroupActivityAssociationKind?) -> some View { self }
}

// MARK: - People

public struct Participant: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var isNearbyWithLocalParticipant: Bool { false }
}

public enum Participants: Sendable {
    case all, only(Set<Participant>)
    public static func only(_ participant: Participant) -> Participants { .only([participant]) }
}

/// Whether the person is in a call or a conversation in which an activity can be shared. Never here.
public final class GroupStateObserver: ObservableObject {
    @Published public private(set) var isEligibleForGroupSession = false
    public init() {}
}

// MARK: - Sessions

/// Waits until its task is cancelled: nothing ever arrives.
private func waitForever() async {
    for await _ in AsyncStream(Void.self, { _ in }) {}
}

/// A shared activity. An app gets one only from `sessions()`, which here never has any.
public final class GroupSession<ActivityType: GroupActivity>: ObservableObject {
    public enum State: Equatable, Sendable {
        case waiting, joined, invalidated(reason: any Error)
        public static func == (a: State, b: State) -> Bool {
            switch (a, b) {
            case (.waiting, .waiting), (.joined, .joined): true
            case (.invalidated(let a), .invalidated(let b)): a as NSError == b as NSError
            default: false
            }
        }
    }

    public struct Event {
        public let originator: Participant
        public private(set) var localizedDescription: String
        public init(originator: Participant, localizedDescription: String) {
            self.originator = originator
            self.localizedDescription = localizedDescription
        }
    }

    public struct Sessions: AsyncSequence, Sendable {
        public typealias Element = GroupSession<ActivityType>
        public struct Iterator: AsyncIteratorProtocol, Sendable {
            public mutating func next() async -> GroupSession<ActivityType>? {
                await waitForever()
                return nil
            }
        }
        public func makeAsyncIterator() -> Iterator { Iterator() }
    }

    public let id = UUID()
    public let isLocallyInitiated = true
    public let localParticipant = Participant(id: UUID())
    @Published public var activity: ActivityType
    @Published public private(set) var state = State.waiting
    @Published public private(set) var activeParticipants: Set<Participant> = []
    public var sceneSessionIdentifier: String? { nil }

    init(activity: ActivityType) { self.activity = activity }

    public func join() {}
    public func leave() {}
    public func end() {}
    public func requestForegroundPresentation() {}
    public func postEvent(_ event: Event) {}
    public func showNotice(_ event: GroupSessionEvent) {}
}

public struct GroupSessionEvent {
    public struct Action {
        public struct QueueChange {
            public struct Item {
                public static func song(_ name: String) -> Item { Item() }
                public static func container(_ name: String) -> Item { Item() }
            }
            public static func added(_ item: Item) -> QueueChange { QueueChange() }
            public static func setUpNext(_ item: Item) -> QueueChange { QueueChange() }
        }
        public static var play: Action { Action() }
        public static var pause: Action { Action() }
        public static var seek: Action { Action() }
        public static var updatedQueue: Action { Action() }
        public static func updatedQueue(_ change: QueueChange) -> Action { Action() }
        public static func skip(item: String) -> Action { Action() }
    }
    public let originator: Participant
    public let action: Action
    public let url: URL?
    public init(originator: Participant, action: Action, url: URL?) {
        self.originator = originator
        self.action = action
        self.url = url
    }
}

// MARK: - Messages and files

public protocol CustomMessageIdentifiable {
    static var messageIdentifier: String { get }
}

private struct SessionEnded: LocalizedError {
    var errorDescription: String? { "The group session isn’t active." }
}

public final class GroupSessionMessenger: Sendable {
    public enum DeliveryMode: Hashable, Sendable { case reliable, unreliable }
    public struct MessageContext: Sendable { public let source: Participant }

    public struct Messages<Message: Decodable & Encodable>: AsyncSequence, Sendable {
        public typealias Element = (Message, MessageContext)
        public struct Iterator: AsyncIteratorProtocol, Sendable {
            public mutating func next() async -> (Message, MessageContext)? {
                await waitForever()
                return nil
            }
        }
        public func makeAsyncIterator() -> Iterator { Iterator() }
    }

    public let deliveryMode: DeliveryMode
    public init<Activity: GroupActivity>(session: GroupSession<Activity>) { deliveryMode = .reliable }
    public init<Activity: GroupActivity>(session: GroupSession<Activity>, deliveryMode: DeliveryMode) { self.deliveryMode = deliveryMode }

    public func messages<Message: Decodable & Encodable>(of type: Message.Type) -> Messages<Message> { Messages() }
    public func messages(of type: Data.Type) -> Messages<Data> { Messages() }

    public func send<Message: Decodable & Encodable>(_ value: Message, to participants: Participants = .all) async throws { throw SessionEnded() }
    public func send(_ value: Data, to participants: Participants = .all) async throws { throw SessionEnded() }
    public func send<Message: Decodable & Encodable>(_ value: Message, to participants: Participants = .all, completion: @escaping ((any Error)?) -> Void) { fail(completion) }
    public func send(_ value: Data, to participants: Participants = .all, completion: @escaping ((any Error)?) -> Void) { fail(completion) }
    private func fail(_ completion: @escaping ((any Error)?) -> Void) {
        nonisolated(unsafe) let completion = completion
        DispatchQueue.main.async { completion(SessionEnded()) }
    }
}

public final class GroupSessionJournal: Sendable {
    public struct Attachment: Identifiable, Sendable {
        public let id: UUID
        public func load<AttachmentType: Transferable>(_ attachmentType: AttachmentType.Type) async throws -> AttachmentType { throw SessionEnded() }
        public func loadMetadata<MetadataType: Decodable & Encodable>(of: MetadataType.Type) async throws -> MetadataType { throw SessionEnded() }
    }
    public struct Attachments: AsyncSequence, Sendable {
        public typealias Element = [Attachment]
        public struct Iterator: AsyncIteratorProtocol, Sendable {
            public mutating func next() async -> [Attachment]? {
                await waitForever()
                return nil
            }
        }
        public func makeAsyncIterator() -> Iterator { Iterator() }
    }

    public init<Activity: GroupActivity>(session: GroupSession<Activity>) {}
    public var attachments: Attachments { Attachments() }
    @discardableResult
    public func add<ItemType: Transferable>(_ item: ItemType) async throws -> Attachment { throw SessionEnded() }
    @discardableResult
    public func add<ItemType: Transferable, MetadataType: Decodable & Encodable>(_ item: ItemType, metadata: MetadataType) async throws -> Attachment { throw SessionEnded() }
    public func remove(attachment: Attachment) async throws { throw SessionEnded() }
}

// MARK: - Sharing

public enum GroupActivitySharingResult: Hashable, Sendable { case cancelled, success }

/// The sheet that invites people to an activity. There is nobody to invite: it closes as if cancelled.
@preconcurrency @MainActor
open class GroupActivitySharingController: UIViewController {
    private var hasFinished = false
    private var waiting: [CheckedContinuation<GroupActivitySharingResult, Never>] = []

    public init<ActivityType: GroupActivity>(_ activity: ActivityType) throws { super.init(nibName: nil, bundle: nil) }
    public init<ActivityType: GroupActivity>(preparationHandler: @escaping () async throws -> ActivityType) { super.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    /// How the sheet was closed, once it is.
    public var result: GroupActivitySharingResult {
        get async {
            if hasFinished { return .cancelled }
            return await withCheckedContinuation { waiting.append($0) }
        }
    }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !hasFinished else { return }
        DispatchQueue.main.async { [self] in
            hasFinished = true
            waiting.forEach { $0.resume(returning: .cancelled) }
            waiting = []
            if viewIfLoaded?.window != nil, !isBeingDismissed { dismiss(animated: true) }
        }
    }
}

/// Lets a shared item start an activity. Outside a call nothing asks for one.
public struct GroupActivityTransferRepresentation<Item: Transferable>: TransferRepresentation, Sendable {
    public init<ActivityType: GroupActivity>(exporting: @escaping @Sendable (Item) async throws -> ActivityType) {}
    public var _exporters: [_TransferExporter<Item>] { [] }
}

extension NSItemProvider {
    public func registerGroupActivity<ActivityType: GroupActivity>(_ activity: ActivityType) {}
}
