import Foundation

/// Something a call should do. The provider's delegate does it, and then calls `fulfill()` or `fail()`.
open class CXAction: NSObject, NSCopying, NSSecureCoding {
    open private(set) var uuid = UUID()
    open private(set) var isComplete = false
    open private(set) var timeoutDate = Date(timeIntervalSinceNow: Switchboard.waitsFor)
    var hasFailed = false
    /// Whether the system handed it to a delegate. Others, which an app makes for itself, change nothing.
    var isPerformed = false

    public override init() { super.init() }
    open class var supportsSecureCoding: Bool { true }
    /// Actions aren't archived here.
    public required init?(coder aDecoder: NSCoder) { nil }
    open func encode(with coder: NSCoder) {}
    open func copy(with zone: NSZone? = nil) -> Any { self }

    open func fulfill() { finish() }
    open func fail() {
        guard !isComplete else { return }
        hasFailed = true
        finish()
    }
    private func finish() {
        guard !isComplete else { return }
        isComplete = true
        if isPerformed { Switchboard.finished(self) }
    }
}

open class CXCallAction: CXAction {
    open private(set) var callUUID: UUID
    public init(call callUUID: UUID) {
        self.callUUID = callUUID
        super.init()
    }
    public required init?(coder aDecoder: NSCoder) { nil }
}

open class CXStartCallAction: CXCallAction {
    open var handle: CXHandle
    open var contactIdentifier: String?
    open var isVideo = false
    public init(call callUUID: UUID, handle: CXHandle) {
        self.handle = handle
        super.init(call: callUUID)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
    open func fulfill(withDateStarted dateStarted: Date) { fulfill() }
}

open class CXAnswerCallAction: CXCallAction {
    open func fulfill(withDateConnected dateConnected: Date) { fulfill() }
}

open class CXEndCallAction: CXCallAction {
    open func fulfill(withDateEnded dateEnded: Date) { fulfill() }
}

open class CXSetHeldCallAction: CXCallAction {
    open var isOnHold: Bool
    public init(call callUUID: UUID, onHold: Bool) {
        isOnHold = onHold
        super.init(call: callUUID)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
}

open class CXSetMutedCallAction: CXCallAction {
    open var isMuted: Bool
    public init(call callUUID: UUID, muted: Bool) {
        isMuted = muted
        super.init(call: callUUID)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
}

open class CXSetGroupCallAction: CXCallAction {
    open var callUUIDToGroupWith: UUID?
    public init(call callUUID: UUID, callUUIDToGroupWith: UUID?) {
        self.callUUIDToGroupWith = callUUIDToGroupWith
        super.init(call: callUUID)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
}

open class CXPlayDTMFCallAction: CXCallAction {
    public enum ActionType: Int, Sendable { case singleTone = 1, softPause, hardPause }
    open var digits: String
    open var type: ActionType
    public init(call callUUID: UUID, digits: String, type: ActionType) {
        self.digits = digits
        self.type = type
        super.init(call: callUUID)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
}

public enum CXTranslationEngine: Int, Sendable { case `default` = 0, custom }

open class CXSetTranslatingCallAction: CXCallAction, @unchecked Sendable {
    open private(set) var isTranslating: Bool
    open private(set) var localLanguage: String
    open private(set) var remoteLanguage: String
    public init(call uuid: UUID, isTranslating: Bool, localLanguage: String, remoteLanguage: String) {
        self.isTranslating = isTranslating
        self.localLanguage = localLanguage
        self.remoteLanguage = remoteLanguage
        super.init(call: uuid)
    }
    public required init?(coder aDecoder: NSCoder) { nil }
    open func fulfill(using translationEngine: CXTranslationEngine) { fulfill() }
}

/// Actions that belong together.
open class CXTransaction: NSObject, NSCopying, NSSecureCoding {
    open private(set) var uuid = UUID()
    open private(set) var actions: [CXAction]
    open var isComplete: Bool { actions.allSatisfy(\.isComplete) }

    public init(actions: [CXAction]) { self.actions = actions }
    public convenience init(action: CXAction) { self.init(actions: [action]) }
    public override convenience init() { self.init(actions: []) }
    open func addAction(_ action: CXAction) { actions.append(action) }

    open class var supportsSecureCoding: Bool { true }
    /// Actions aren't archived here.
    public required init?(coder: NSCoder) { nil }
    open func encode(with coder: NSCoder) {}
    open func copy(with zone: NSZone? = nil) -> Any { self }
}
