// A browser stand-in for Apple's CallKit. A web page can't show the system's call screens, so a call only
// goes through the app: what it asks a `CXCallController` for reaches its provider's delegate, and the
// observers see each call begin, connect and end. Nobody is there to tap Answer on the lock screen, so an
// incoming call that is left to ring is answered after a few seconds, as if the visitor had picked up.
import AVFAudio
@_exported import Foundation

/// Does something a moment later, as a phone does. A page has one thread, so anything can be handed over.
func later(_ queue: DispatchQueue = .main, after seconds: Double = 0, _ work: @escaping () -> Void) {
    nonisolated(unsafe) let work = work
    if seconds > 0 { queue.asyncAfter(deadline: .now() + seconds) { work() } } else { queue.async { work() } }
}

open class CXHandle: NSObject, NSCopying, NSSecureCoding {
    public enum HandleType: Int, Sendable { case generic = 1, phoneNumber, emailAddress }

    open private(set) var type: HandleType
    open private(set) var value: String
    public init(type: HandleType, value: String) {
        self.type = type
        self.value = value
    }

    open class var supportsSecureCoding: Bool { true }
    public required init?(coder: NSCoder) {
        guard let type = HandleType(rawValue: coder.decodeInteger(forKey: "type")), let value = coder.decodeObject(forKey: "value") as? String else { return nil }
        self.type = type
        self.value = value
    }
    open func encode(with coder: NSCoder) {
        coder.encode(type.rawValue, forKey: "type")
        coder.encode(value, forKey: "value")
    }
    open func copy(with zone: NSZone? = nil) -> Any { self }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? CXHandle else { return false }
        return other.type == type && other.value == value
    }
    open override var hash: Int { value.hashValue }
}

/// What a provider says about a call.
open class CXCallUpdate: NSObject, NSCopying {
    open var remoteHandle: CXHandle?
    open var localizedCallerName: String?
    open var supportsHolding = false
    open var supportsGrouping = false
    open var supportsUngrouping = false
    open var supportsDTMF = false
    open var hasVideo = false

    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CXCallUpdate()
        copy.remoteHandle = remoteHandle
        copy.localizedCallerName = localizedCallerName
        copy.supportsHolding = supportsHolding
        copy.supportsGrouping = supportsGrouping
        copy.supportsUngrouping = supportsUngrouping
        copy.supportsDTMF = supportsDTMF
        copy.hasVideo = hasVideo
        return copy
    }
}

public enum CXCallEndedReason: Int, Sendable { case failed = 1, remoteEnded, unanswered, answeredElsewhere, declinedElsewhere }

// MARK: - Watching calls

/// A call as the system sees it.
open class CXCall: NSObject {
    open internal(set) var uuid: UUID
    open internal(set) var isOutgoing: Bool
    open internal(set) var isOnHold = false
    open internal(set) var hasConnected = false
    open internal(set) var hasEnded = false

    init(uuid: UUID, isOutgoing: Bool) {
        self.uuid = uuid
        self.isOutgoing = isOutgoing
    }
    /// The call as it is at this moment, which is what an app gets to see.
    var now: CXCall {
        let copy = CXCall(uuid: uuid, isOutgoing: isOutgoing)
        copy.isOnHold = isOnHold
        copy.hasConnected = hasConnected
        copy.hasEnded = hasEnded
        return copy
    }
    open override func isEqual(_ object: Any?) -> Bool { (object as? CXCall)?.uuid == uuid }
    open override var hash: Int { uuid.hashValue }
    open override var description: String {
        "<CXCall \(uuid.uuidString) isOutgoing=\(isOutgoing) isOnHold=\(isOnHold) hasConnected=\(hasConnected) hasEnded=\(hasEnded)>"
    }
}

@preconcurrency
public protocol CXCallObserverDelegate: AnyObject {
    func callObserver(_ callObserver: CXCallObserver, callChanged call: CXCall)
}

open class CXCallObserver: NSObject {
    fileprivate weak var delegate: (any CXCallObserverDelegate)?
    fileprivate var queue = DispatchQueue.main

    public override init() {
        super.init()
        Switchboard.observers.append(Weak(object: self))
    }
    open var calls: [CXCall] { Switchboard.lines.map(\.call.now) }
    open func setDelegate(_ delegate: (any CXCallObserverDelegate)?, queue: DispatchQueue?) {
        self.delegate = delegate
        self.queue = queue ?? .main
    }
}

// MARK: - Asking for something

open class CXCallController: NSObject {
    private let queue: DispatchQueue
    open private(set) var callObserver = CXCallObserver()

    public init(queue: DispatchQueue) { self.queue = queue }
    public override convenience init() { self.init(queue: .main) }

    @preconcurrency open func request(_ transaction: CXTransaction, completion: @escaping @Sendable ((any Error)?) -> Void) {
        later(queue) {
            if let problem = Switchboard.problem(with: transaction) { return completion(CXErrorCodeRequestTransactionError(problem)) }
            completion(nil)
            Switchboard.perform(transaction)
        }
    }
    @preconcurrency open func requestTransaction(with action: CXAction, completion: @escaping @Sendable ((any Error)?) -> Void) {
        request(CXTransaction(action: action), completion: completion)
    }
    @preconcurrency open func requestTransaction(with actions: [CXAction], completion: @escaping @Sendable ((any Error)?) -> Void) {
        request(CXTransaction(actions: actions), completion: completion)
    }

    nonisolated(nonsending) open func request(_ transaction: CXTransaction) async throws {
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
            request(transaction) { error in if let error { done.resume(throwing: error) } else { done.resume() } }
        }
    }
    nonisolated(nonsending) open func requestTransaction(with action: CXAction) async throws { try await request(CXTransaction(action: action)) }
    nonisolated(nonsending) open func requestTransaction(with actions: [CXAction]) async throws { try await request(CXTransaction(actions: actions)) }
}

// MARK: - The calls of the page

struct Weak<Object: AnyObject> { weak var object: Object? }

/// A call and what belongs to it.
final class Line {
    let call: CXCall
    weak var provider: CXProvider?
    /// The calls that were put together have the same one.
    var group = UUID()
    init(call: CXCall, provider: CXProvider) {
        self.call = call
        self.provider = provider
    }
}

/// What the system does on a phone: it knows the providers, the calls and who watches them.
enum Switchboard {
    // A page has one thread.
    nonisolated(unsafe) static var providers: [Weak<CXProvider>] = []
    nonisolated(unsafe) static var observers: [Weak<CXCallObserver>] = []
    nonisolated(unsafe) static var lines: [Line] = []
    nonisolated(unsafe) private static weak var speaking: CXProvider?

    static let ringsFor = 5.0, waitsFor = 60.0

    /// The provider that was made last, as an app that makes several uses that one.
    static var provider: CXProvider? { providers.last { $0.object != nil }?.object }
    static func line(_ uuid: UUID) -> Line? { lines.first { $0.call.uuid == uuid } }

    static func problem(with transaction: CXTransaction) -> CXErrorCodeRequestTransactionError.Code? {
        guard !transaction.actions.isEmpty else { return .emptyTransaction }
        guard let provider else { return .unknownCallProvider }
        var known = Set(lines.map(\.call.uuid)), groups = Set(lines.map(\.group)).count
        for action in transaction.actions {
            guard let action = action as? CXCallAction else { return .invalidAction }
            if action is CXStartCallAction {
                guard known.insert(action.callUUID).inserted else { return .callUUIDAlreadyExists }
                groups += 1
                if groups > provider.configuration.maximumCallGroups { return .maximumCallGroupsReached }
            } else if !known.contains(action.callUUID) {
                return .unknownCallUUID
            } else if action is CXEndCallAction {
                known.remove(action.callUUID)
                groups -= 1
            }
        }
        return nil
    }

    /// Hands the actions of a transaction to the delegate of the provider.
    static func perform(_ transaction: CXTransaction) {
        guard let provider else { return }
        for action in transaction.actions {
            guard let start = action as? CXStartCallAction else { continue }
            let line = Line(call: CXCall(uuid: start.callUUID, isOutgoing: true), provider: provider)
            lines.append(line)
            changed(line)
        }
        (line(of: transaction)?.provider ?? provider).perform(transaction)
    }
    private static func line(of transaction: CXTransaction) -> Line? {
        transaction.actions.lazy.compactMap { ($0 as? CXCallAction).flatMap { line($0.callUUID) } }.first
    }

    static func changed(_ line: Line) {
        observers.removeAll { $0.object == nil }
        let now = line.call.now
        for observer in observers.compactMap(\.object) where observer.delegate != nil {
            later(observer.queue) { observer.delegate?.callObserver(observer, callChanged: now) }
        }
    }

    static func connect(_ line: Line) {
        guard !line.call.hasConnected, !line.call.hasEnded else { return }
        line.call.hasConnected = true
        changed(line)
    }

    static func end(_ line: Line) {
        guard !line.call.hasEnded else { return }
        line.call.hasEnded = true
        lines.removeAll { $0 === line }
        changed(line)
        guard lines.isEmpty, let provider = speaking else { return }
        speaking = nil
        later(provider.queue) { provider.delegate?.provider(provider, didDeactivate: .sharedInstance()) }
    }

    /// The sound belongs to the app from its first call to the end of the last.
    static func speak(_ provider: CXProvider) {
        guard speaking == nil else { return }
        speaking = provider
        later(provider.queue) { provider.delegate?.provider(provider, didActivate: .sharedInstance()) }
    }

    /// What an action changes once the app has done it, or couldn't.
    static func finished(_ action: CXAction) {
        guard let action = action as? CXCallAction, let line = line(action.callUUID) else { return }
        switch action {
        case is CXStartCallAction:
            if action.hasFailed { end(line) } else if let provider = line.provider { speak(provider) }
        case is CXAnswerCallAction:
            guard !action.hasFailed else { return end(line) }
            connect(line)
            if let provider = line.provider { speak(provider) }
        case is CXEndCallAction:
            end(line)
        case let action as CXSetHeldCallAction where !action.hasFailed:
            line.call.isOnHold = action.isOnHold
            changed(line)
        case let action as CXSetGroupCallAction where !action.hasFailed:
            line.group = action.callUUIDToGroupWith.flatMap { Switchboard.line($0) }?.group ?? UUID()
        default: break
        }
    }
}
