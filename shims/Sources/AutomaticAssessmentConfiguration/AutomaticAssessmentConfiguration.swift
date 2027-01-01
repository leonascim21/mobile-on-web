// A browser stand-in for Apple's AutomaticAssessmentConfiguration. A web page can't lock a device for an exam, so a
// session never begins and says why.
@_exported import Foundation

open class AEAssessmentApplication: NSObject, _SelfCopying {
    public let bundleIdentifier: String
    public let teamIdentifier: String?
    public init(bundleIdentifier: String, teamIdentifier: String?) {
        self.bundleIdentifier = bundleIdentifier
        self.teamIdentifier = teamIdentifier
        super.init()
    }
    public convenience init(bundleIdentifier: String) { self.init(bundleIdentifier: bundleIdentifier, teamIdentifier: nil) }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? AEAssessmentApplication else { return false }
        return bundleIdentifier == other.bundleIdentifier && teamIdentifier == other.teamIdentifier
    }
    open override var hash: Int { bundleIdentifier.hashValue }
}

open class AEAssessmentParticipantConfiguration: NSObject, _FieldCopying {
    open var allowsNetworkAccess = false
    open var isRequired = false
    open var configurationInfo: [String: Any] = [:]
    public override init() { super.init() }
}

open class AEAssessmentConfiguration: NSObject, _FieldCopying {
    public struct AutocorrectMode: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let spelling = AutocorrectMode(rawValue: 1)
        public static let punctuation = AutocorrectMode(rawValue: 2)
    }
    open var autocorrectMode: AutocorrectMode = []
    open var allowsAccessibilityLiveCaptions = false
    open var allowsAccessibilityReader = false
    open var allowsAccessibilitySpeech = false
    open var allowsAccessibilitySpokenContent = false
    open var allowsAccessibilityTypingFeedback = false
    open var allowsAccessibilityVoiceOver = false
    open var allowsActivityContinuation = false
    open var allowsContinuousPathKeyboard = false
    open var allowsDictation = false
    open var allowsEmojiKeyboard = false
    open var allowsKeyboardShortcuts = false
    open var allowsPasswordAutoFill = false
    open var allowsPredictiveKeyboard = false
    open var allowsSpellCheck = false
    public let mainParticipantConfiguration = AEAssessmentParticipantConfiguration()
    open private(set) var configurationsByApplication: [AEAssessmentApplication: AEAssessmentParticipantConfiguration] = [:]
    public override init() { super.init() }
    open func setConfiguration(_ configuration: AEAssessmentParticipantConfiguration, for application: AEAssessmentApplication) {
        configurationsByApplication[application] = configuration
    }
    open func remove(_ application: AEAssessmentApplication) { configurationsByApplication[application] = nil }
}

@preconcurrency
public protocol AEAssessmentSessionDelegate: AnyObject {
    func assessmentSessionDidBegin(_ session: AEAssessmentSession)
    func assessmentSession(_ session: AEAssessmentSession, failedToBeginWithError error: any Error)
    func assessmentSession(_ session: AEAssessmentSession, wasInterruptedWithError error: any Error)
    func assessmentSessionDidEnd(_ session: AEAssessmentSession)
    func assessmentSessionDidUpdate(_ session: AEAssessmentSession)
    func assessmentSession(_ session: AEAssessmentSession, failedToUpdateTo configuration: AEAssessmentConfiguration, error: any Error)
}
extension AEAssessmentSessionDelegate {
    public func assessmentSessionDidBegin(_ session: AEAssessmentSession) {}
    public func assessmentSession(_ session: AEAssessmentSession, failedToBeginWithError error: any Error) {}
    public func assessmentSession(_ session: AEAssessmentSession, wasInterruptedWithError error: any Error) {}
    public func assessmentSessionDidEnd(_ session: AEAssessmentSession) {}
    public func assessmentSessionDidUpdate(_ session: AEAssessmentSession) {}
    public func assessmentSession(_ session: AEAssessmentSession, failedToUpdateTo configuration: AEAssessmentConfiguration, error: any Error) {}
}

open class AEAssessmentSession: NSObject, @unchecked Sendable {
    open class var supportsMultipleParticipants: Bool { false }
    open class var supportsConfigurationUpdates: Bool { false }
    open weak var delegate: (any AEAssessmentSessionDelegate)?
    public let configuration: AEAssessmentConfiguration
    open var isActive: Bool { false }
    public init(configuration: AEAssessmentConfiguration) {
        self.configuration = configuration
        super.init()
    }
    open func begin() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            delegate?.assessmentSession(self, failedToBeginWithError: AEAssessmentError(.unsupportedPlatform))
        }
    }
    open func end() {}
    open func update(to configuration: AEAssessmentConfiguration) {
        nonisolated(unsafe) let configuration = configuration
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            delegate?.assessmentSession(self, failedToUpdateTo: configuration, error: AEAssessmentError(.configurationUpdatesNotSupported))
        }
    }
}

// MARK: - Errors

public let AEAssessmentErrorDomain = AEAssessmentError.errorDomain

public struct AEAssessmentError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = 1, unsupportedPlatform = 2, multipleParticipantsNotSupported = 3, configurationUpdatesNotSupported = 4
        case requiredParticipantsNotAvailable = 5

        /// Lets `catch AEAssessmentError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? AEAssessmentError)?.code == code }
    }
    public static var errorDomain: String { "AEAssessmentErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: AEAssessmentError, b: AEAssessmentError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var unknown: Code { .unknown }
    public static var unsupportedPlatform: Code { .unsupportedPlatform }
    public static var multipleParticipantsNotSupported: Code { .multipleParticipantsNotSupported }
    public static var configurationUpdatesNotSupported: Code { .configurationUpdatesNotSupported }
    public static var requiredParticipantsNotAvailable: Code { .requiredParticipantsNotAvailable }
}
