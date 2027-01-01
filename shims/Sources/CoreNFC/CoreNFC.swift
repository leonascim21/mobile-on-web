// A browser stand-in for Apple's CoreNFC. A web page can't hold a phone to a tag: `readingAvailable` is
// false, as on an iPad, and a session that is started all the same ends with `readerErrorUnsupportedFeature`.
// What is written on a tag is real: messages and records turn into the same bytes, and back.
@_exported import Foundation

/// Does something a moment later. A page has one thread, so anything can be handed over.
func later(_ queue: DispatchQueue = .main, _ work: @escaping () -> Void) {
    nonisolated(unsafe) let work = work
    queue.async { work() }
}

public protocol NFCReaderSessionProtocol: NSObjectProtocol {
    var isReady: Bool { get }
    var alertMessage: String { get set }
    func begin()
    func invalidate()
    func invalidate(errorMessage: String)
}

open class NFCReaderSession: NSObject, NFCReaderSessionProtocol {
    open class var readingAvailable: Bool { false }
    open private(set) weak var delegate: AnyObject?
    public let sessionQueue: DispatchQueue
    open var isReady: Bool { false }
    open var alertMessage = ""
    private var isOver = false

    init(delegate: AnyObject?, queue: DispatchQueue?) {
        self.delegate = delegate
        sessionQueue = queue ?? .main
    }
    open func begin() {
        guard !isOver else { return }
        isOver = true
        later(sessionQueue) { [self] in tell(NFCReaderError(.readerErrorUnsupportedFeature, userInfo: [NSLocalizedDescriptionKey: "Feature not supported"])) }
    }
    /// Its end was told when it began.
    open func invalidate() { isOver = true }
    open func invalidate(errorMessage: String) { invalidate() }

    /// Tells the delegate why the session is over.
    func tell(_ error: any Error) {}
}

// MARK: - Reading messages

@preconcurrency
public protocol NFCNDEFReaderSessionDelegate: NSObjectProtocol {
    func readerSessionDidBecomeActive(_ session: NFCNDEFReaderSession)
    func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage])
    func readerSession(_ session: NFCNDEFReaderSession, didDetect tags: [any NFCNDEFTag])
    func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: any Error)
}

extension NFCNDEFReaderSessionDelegate {
    public func readerSessionDidBecomeActive(_ session: NFCNDEFReaderSession) {}
    public func readerSession(_ session: NFCNDEFReaderSession, didDetect tags: [any NFCNDEFTag]) {}
}

open class NFCNDEFReaderSession: NFCReaderSession {
    public init(delegate: any NFCNDEFReaderSessionDelegate, queue: DispatchQueue?, invalidateAfterFirstRead: Bool) {
        super.init(delegate: delegate, queue: queue)
    }
    override func tell(_ error: any Error) { (delegate as? any NFCNDEFReaderSessionDelegate)?.readerSession(self, didInvalidateWithError: error) }

    @preconcurrency open func connect(to tag: any NFCNDEFTag, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later(sessionQueue) { completionHandler(NFCReaderError(.readerTransceiveErrorSessionInvalidated)) }
    }
    nonisolated(nonsending) open func connect(to tag: any NFCNDEFTag) async throws { throw NFCReaderError(.readerTransceiveErrorSessionInvalidated) }
    open func restartPolling() {}
}

// MARK: - Talking to tags

@preconcurrency
public protocol NFCTagReaderSessionDelegate: NSObjectProtocol {
    func tagReaderSessionDidBecomeActive(_ session: NFCTagReaderSession)
    func tagReaderSession(_ session: NFCTagReaderSession, didDetect tags: [NFCTag])
    func tagReaderSession(_ session: NFCTagReaderSession, didInvalidateWithError error: any Error)
}

open class NFCTagReaderSession: NFCReaderSession {
    public struct PollingOption: OptionSet, Sendable {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let iso14443 = Self(rawValue: 1 << 0)
        public static let iso15693 = Self(rawValue: 1 << 1)
        public static let iso18092 = Self(rawValue: 1 << 2)
        public static let pace = Self(rawValue: 1 << 3)
    }

    public struct Configuration: Sendable {
        public var pollingOption: PollingOption
        public var iso7816SelectIdentifiers: [String]
        public var feliCaSystemCodes: [String]
        public init(pollingOption: PollingOption, iso7816SelectIdentifiers: [String] = [], feliCaSystemCodes: [String] = []) {
            self.pollingOption = pollingOption
            self.iso7816SelectIdentifiers = iso7816SelectIdentifiers
            self.feliCaSystemCodes = feliCaSystemCodes
        }
    }

    public init?(pollingOption: PollingOption, delegate: any NFCTagReaderSessionDelegate, queue: DispatchQueue? = nil) {
        super.init(delegate: delegate, queue: queue)
    }
    public init(configuration: Configuration, delegate: any NFCTagReaderSessionDelegate, queue: DispatchQueue? = nil) {
        super.init(delegate: delegate, queue: queue)
    }
    override func tell(_ error: any Error) { (delegate as? any NFCTagReaderSessionDelegate)?.tagReaderSession(self, didInvalidateWithError: error) }

    open var connectedTag: NFCTag? { nil }
    @preconcurrency open func connect(to tag: NFCTag, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later(sessionQueue) { completionHandler(NFCReaderError(.readerTransceiveErrorSessionInvalidated)) }
    }
    nonisolated(nonsending) open func connect(to tag: NFCTag) async throws { throw NFCReaderError(.readerTransceiveErrorSessionInvalidated) }
    open func restartPolling() {}
    open func restartPolling(configuration: Configuration) {}
}

open class NFCPaymentTagReaderSession: NFCTagReaderSession {
    public init(delegate: any NFCTagReaderSessionDelegate, queue: DispatchQueue? = nil) {
        super.init(configuration: Configuration(pollingOption: .iso14443), delegate: delegate, queue: queue)
    }
}

// MARK: - Reading Wallet passes

open class NFCVASCommandConfiguration: NSObject, NSCopying {
    public enum Mode: Int, Sendable { case urlOnly = 0, normal }
    open var mode: Mode
    open var passTypeIdentifier: String
    open var url: URL?
    public init(vasMode mode: Mode, passTypeIdentifier: String, url: URL?) {
        self.mode = mode
        self.passTypeIdentifier = passTypeIdentifier
        self.url = url
    }
    open func copy(with zone: NSZone? = nil) -> Any { NFCVASCommandConfiguration(vasMode: mode, passTypeIdentifier: passTypeIdentifier, url: url) }
}

open class NFCVASResponse: NSObject {
    public enum ErrorCode: Int, Sendable {
        case success = 0x9000, dataNotFound = 0x6A83, dataNotActivated = 0x6287, wrongParameters = 0x6B00, wrongLCField = 0x6700
        case userIntervention = 0x6984, incorrectData = 0x6A80, unsupportedApplicationVersion = 0x6340
    }
    open var status: ErrorCode { .dataNotFound }
    open var vasData: Data { Data() }
    open var mobileToken: Data { Data() }
    override init() { super.init() }
}

@preconcurrency
public protocol NFCVASReaderSessionDelegate: NSObjectProtocol {
    func readerSessionDidBecomeActive(_ session: NFCVASReaderSession)
    func readerSession(_ session: NFCVASReaderSession, didReceive responses: [NFCVASResponse])
    func readerSession(_ session: NFCVASReaderSession, didInvalidateWithError error: any Error)
}

extension NFCVASReaderSessionDelegate {
    public func readerSessionDidBecomeActive(_ session: NFCVASReaderSession) {}
}

open class NFCVASReaderSession: NFCReaderSession {
    public init(vasCommandConfigurations commandConfigurations: [NFCVASCommandConfiguration], delegate: any NFCVASReaderSessionDelegate, queue: DispatchQueue?) {
        super.init(delegate: delegate, queue: queue)
    }
    override func tell(_ error: any Error) { (delegate as? any NFCVASReaderSessionDelegate)?.readerSession(self, didInvalidateWithError: error) }
}

// MARK: - Being a card

/// An app that acts as a card for a reader. A web page never can.
public final class CardSession: Sendable {
    public enum Error: Swift.Error, Sendable {
        case invalidated, userInvalidated, maxSessionDurationReached, transmissionError, systemNotAvailable, accessNotAccepted
        case systemEligibilityFailed, emulationStopped, radioDisabled
    }
    public enum EmulationUIStatus: Sendable { case success, failure }

    public static var isSupported: Bool { false }
    public static var isEligible: Bool { get async { false } }
    public init() async throws { throw Error.systemEligibilityFailed }
}
