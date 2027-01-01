import AVFAudio
import Foundation

open class CXProviderConfiguration: NSObject, NSCopying {
    open private(set) var localizedName: String?
    open var ringtoneSound: String?
    open var iconTemplateImageData: Data?
    open var maximumCallGroups = 2
    open var maximumCallsPerCallGroup = 5
    open var includesCallsInRecents = true
    open var supportsVideo = false
    open var supportsAudioTranslation = false
    public final var supportedHandleTypes: Set<CXHandle.HandleType> = []

    public override init() { super.init() }
    public convenience init(localizedName: String) {
        self.init()
        self.localizedName = localizedName
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CXProviderConfiguration()
        copy.localizedName = localizedName
        copy.ringtoneSound = ringtoneSound
        copy.iconTemplateImageData = iconTemplateImageData
        copy.maximumCallGroups = maximumCallGroups
        copy.maximumCallsPerCallGroup = maximumCallsPerCallGroup
        copy.includesCallsInRecents = includesCallsInRecents
        copy.supportsVideo = supportsVideo
        copy.supportsAudioTranslation = supportsAudioTranslation
        copy.supportedHandleTypes = supportedHandleTypes
        return copy
    }
}

@preconcurrency
public protocol CXProviderDelegate: AnyObject {
    func providerDidReset(_ provider: CXProvider)
    func providerDidBegin(_ provider: CXProvider)
    func provider(_ provider: CXProvider, execute transaction: CXTransaction) -> Bool
    func provider(_ provider: CXProvider, perform action: CXStartCallAction)
    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction)
    func provider(_ provider: CXProvider, perform action: CXEndCallAction)
    func provider(_ provider: CXProvider, perform action: CXSetHeldCallAction)
    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction)
    func provider(_ provider: CXProvider, perform action: CXSetGroupCallAction)
    func provider(_ provider: CXProvider, perform action: CXPlayDTMFCallAction)
    func provider(_ provider: CXProvider, perform action: CXSetTranslatingCallAction)
    func provider(_ provider: CXProvider, timedOutPerforming action: CXAction)
    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession)
    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession)
}

/// What an app doesn't know how to do fails.
extension CXProviderDelegate {
    public func providerDidBegin(_ provider: CXProvider) {}
    public func provider(_ provider: CXProvider, execute transaction: CXTransaction) -> Bool { false }
    public func provider(_ provider: CXProvider, perform action: CXStartCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXEndCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXSetHeldCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXSetGroupCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXPlayDTMFCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, perform action: CXSetTranslatingCallAction) { action.fail() }
    public func provider(_ provider: CXProvider, timedOutPerforming action: CXAction) {}
    public func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {}
    public func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {}
}

/// Tells the system about the app's calls, and the app what should happen to them.
open class CXProvider: NSObject {
    private(set) weak var delegate: (any CXProviderDelegate)?
    private(set) var queue = DispatchQueue.main
    private var isValid = true
    private var pending: [CXTransaction] = []
    private var settings: CXProviderConfiguration
    open var configuration: CXProviderConfiguration {
        get { settings }
        set { settings = newValue.copy(with: nil) as! CXProviderConfiguration }
    }

    public init(configuration: CXProviderConfiguration) {
        settings = configuration.copy(with: nil) as! CXProviderConfiguration
        super.init()
        Switchboard.providers.removeAll { $0.object == nil }
        Switchboard.providers.append(Weak(object: self))
    }

    open func setDelegate(_ delegate: (any CXProviderDelegate)?, queue: DispatchQueue?) {
        self.delegate = delegate
        self.queue = queue ?? .main
        later(self.queue) { [weak self] in
            guard let self, self.delegate === delegate else { return }
            delegate?.providerDidBegin(self)
        }
    }

    // MARK: What the app reports

    @preconcurrency open func reportNewIncomingCall(with UUID: UUID, update: CXCallUpdate, completion: @escaping @Sendable ((any Error)?) -> Void) {
        later(queue) { [self] in
            guard isValid else { return completion(CXErrorCodeIncomingCallError(.unknown)) }
            guard Switchboard.line(UUID) == nil else { return completion(CXErrorCodeIncomingCallError(.callUUIDAlreadyExists)) }
            let line = Line(call: CXCall(uuid: UUID, isOutgoing: false), provider: self)
            Switchboard.lines.append(line)
            Switchboard.changed(line)
            completion(nil)
            later(after: Switchboard.ringsFor) {
                // Another call that is going on isn't interrupted.
                guard !line.call.hasConnected, !line.call.hasEnded, Switchboard.lines.count == 1, line.provider?.pendingTransactions.isEmpty == true else { return }
                Switchboard.perform(CXTransaction(action: CXAnswerCallAction(call: UUID)))
            }
        }
    }
    nonisolated(nonsending) open func reportNewIncomingCall(with UUID: UUID, update: CXCallUpdate) async throws {
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
            reportNewIncomingCall(with: UUID, update: update) { error in if let error { done.resume(throwing: error) } else { done.resume() } }
        }
    }

    open func reportCall(with UUID: UUID, updated update: CXCallUpdate) {}
    open func reportCall(with UUID: UUID, endedAt dateEnded: Date?, reason endedReason: CXCallEndedReason) {
        Switchboard.line(UUID).map(Switchboard.end)
    }
    open func reportOutgoingCall(with UUID: UUID, startedConnectingAt dateStartedConnecting: Date?) {}
    open func reportOutgoingCall(with UUID: UUID, connectedAt dateConnected: Date?) {
        Switchboard.line(UUID).map(Switchboard.connect)
    }

    /// Only an app's notification extension can do this, and a demo has none.
    @preconcurrency open class func reportNewIncomingVoIPPushPayload(_ dictionaryPayload: [AnyHashable: Any], completion: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { completion?(CXErrorCodeNotificationServiceExtensionError(.invalidClientProcess)) }
    }
    open class func reportNewIncomingVoIPPushPayload(_ dictionaryPayload: [AnyHashable: Any]) async throws {
        throw CXErrorCodeNotificationServiceExtensionError(.invalidClientProcess)
    }

    /// Ends the calls. The delegate hears nothing more.
    open func invalidate() {
        isValid = false
        pending.flatMap(\.actions).filter { !$0.isComplete }.forEach { $0.fail() }
        pending = []
        delegate = nil
        Switchboard.lines.filter { $0.provider === self }.forEach(Switchboard.end)
        Switchboard.providers.removeAll { $0.object === self }
    }

    // MARK: What the app has to do

    open var pendingTransactions: [CXTransaction] {
        pending.removeAll(where: \.isComplete)
        return pending
    }
    open func pendingCallActions(of callActionClass: AnyClass, withCall callUUID: UUID) -> [CXCallAction] {
        pendingTransactions.flatMap(\.actions).compactMap { $0 as? CXCallAction }
            .filter { !$0.isComplete && $0.callUUID == callUUID && $0.isKind(of: callActionClass) }
    }

    func perform(_ transaction: CXTransaction) {
        pending = pendingTransactions + [transaction]
        transaction.actions.forEach { $0.isPerformed = true }
        later(queue) { [self] in
            guard let delegate else { return transaction.actions.forEach { $0.fail() } }
            if !delegate.provider(self, execute: transaction) { transaction.actions.filter { !$0.isComplete }.forEach { hand($0, to: delegate) } }
            later(queue, after: Switchboard.waitsFor) { [weak self] in
                for action in transaction.actions where !action.isComplete {
                    if let self { self.delegate?.provider(self, timedOutPerforming: action) }
                    action.fail()
                }
            }
        }
    }

    private func hand(_ action: CXAction, to delegate: any CXProviderDelegate) {
        switch action {
        case let action as CXStartCallAction: delegate.provider(self, perform: action)
        case let action as CXAnswerCallAction: delegate.provider(self, perform: action)
        case let action as CXEndCallAction: delegate.provider(self, perform: action)
        case let action as CXSetHeldCallAction: delegate.provider(self, perform: action)
        case let action as CXSetMutedCallAction: delegate.provider(self, perform: action)
        case let action as CXSetGroupCallAction: delegate.provider(self, perform: action)
        case let action as CXPlayDTMFCallAction: delegate.provider(self, perform: action)
        case let action as CXSetTranslatingCallAction: delegate.provider(self, perform: action)
        default: action.fail()
        }
    }
}
