// A browser stand-in for Apple's Messages. The app inside Messages is an extension and not part of a demo, and a page
// can't put anything into a conversation. Stickers and their browser show the app's images.
@_exported import UIKit

// MARK: - Messages

open class MSSession: NSObject, @unchecked Sendable {
    public override init() { super.init() }
}

open class MSMessageLayout: NSObject, NSCopying, @unchecked Sendable {
    override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class MSMessageTemplateLayout: MSMessageLayout, @unchecked Sendable {
    open var caption: String?
    open var subcaption: String?
    open var trailingCaption: String?
    open var trailingSubcaption: String?
    open var image: UIImage?
    open var mediaFileURL: URL?
    open var imageTitle: String?
    open var imageSubtitle: String?
    public override init() { super.init() }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = MSMessageTemplateLayout()
        (copy.caption, copy.subcaption, copy.trailingCaption, copy.trailingSubcaption) = (caption, subcaption, trailingCaption, trailingSubcaption)
        (copy.image, copy.mediaFileURL, copy.imageTitle, copy.imageSubtitle) = (image, mediaFileURL, imageTitle, imageSubtitle)
        return copy
    }
}

open class MSMessageLiveLayout: MSMessageLayout, @unchecked Sendable {
    public let alternateLayout: MSMessageTemplateLayout
    public init(alternateLayout: MSMessageTemplateLayout) {
        self.alternateLayout = alternateLayout
        super.init()
    }
}

open class MSMessage: NSObject, NSCopying, @unchecked Sendable {
    public let session: MSSession?
    public let senderParticipantIdentifier = UUID()
    open var layout: MSMessageLayout?
    open var url: URL?
    open var shouldExpire = false
    open var accessibilityLabel: String?
    open var summaryText: String?
    open var error: (any Error)?
    open var isPending: Bool { true }
    public override init() {
        session = nil
        super.init()
    }
    public init(session: MSSession) {
        self.session = session
        super.init()
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = session.map(MSMessage.init(session:)) ?? MSMessage()
        (copy.layout, copy.url, copy.shouldExpire) = (layout?.copy() as? MSMessageLayout, url, shouldExpire)
        (copy.accessibilityLabel, copy.summaryText, copy.error) = (accessibilityLabel, summaryText, error)
        return copy
    }
}

open class MSConversation: NSObject, @unchecked Sendable {
    public let localParticipantIdentifier = UUID()
    override init() { super.init() }
    open var remoteParticipantIdentifiers: [UUID] { [] }
    open var selectedMessage: MSMessage? { nil }

    private func refuse(_ completionHandler: (@Sendable ((any Error)?) -> Void)?) {
        guard let completionHandler else { return }
        DispatchQueue.main.async { completionHandler(failure(.sendWhileNotVisible)) }
    }
    @preconcurrency open func insert(_ message: MSMessage, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func insert(_ sticker: MSSticker, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func insertText(_ text: String, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func insertAttachment(_ URL: URL, withAlternateFilename filename: String?, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        refuse(completionHandler)
    }
    @preconcurrency open func send(_ message: MSMessage, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func send(_ sticker: MSSticker, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func sendText(_ text: String, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { refuse(completionHandler) }
    @preconcurrency open func sendAttachment(_ URL: URL, withAlternateFilename filename: String?, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        refuse(completionHandler)
    }

    open func insert(_ message: MSMessage) async throws { throw failure(.sendWhileNotVisible) }
    open func insert(_ sticker: MSSticker) async throws { throw failure(.sendWhileNotVisible) }
    open func insertText(_ text: String) async throws { throw failure(.sendWhileNotVisible) }
    open func insertAttachment(_ URL: URL, withAlternateFilename filename: String?) async throws { throw failure(.sendWhileNotVisible) }
    open func send(_ message: MSMessage) async throws { throw failure(.sendWhileNotVisible) }
    open func send(_ sticker: MSSticker) async throws { throw failure(.sendWhileNotVisible) }
    open func sendText(_ text: String) async throws { throw failure(.sendWhileNotVisible) }
    open func sendAttachment(_ URL: URL, withAlternateFilename filename: String?) async throws { throw failure(.sendWhileNotVisible) }
}

// MARK: - The app inside Messages

public enum MSMessagesAppPresentationStyle: UInt, Sendable { case compact = 0, expanded, transcript }
public enum MSMessagesAppPresentationContext: UInt, Sendable { case messages = 0, media }

@preconcurrency @MainActor
public protocol MSMessagesAppTranscriptPresentation {
    func contentSizeThatFits(_ size: CGSize) -> CGSize
}

@preconcurrency @MainActor
open class MSMessagesAppViewController: UIViewController, MSMessagesAppTranscriptPresentation {
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }

    open var activeConversation: MSConversation? { nil }
    open private(set) var presentationStyle: MSMessagesAppPresentationStyle = .expanded
    open var presentationContext: MSMessagesAppPresentationContext { .messages }
    open func requestPresentationStyle(_ presentationStyle: MSMessagesAppPresentationStyle) {
        willTransition(to: presentationStyle)
        self.presentationStyle = presentationStyle
        didTransition(to: presentationStyle)
    }
    open func dismiss() { dismiss(animated: true) }
    open func contentSizeThatFits(_ size: CGSize) -> CGSize { size }

    open func willBecomeActive(with conversation: MSConversation) {}
    open func didBecomeActive(with conversation: MSConversation) {}
    open func willResignActive(with conversation: MSConversation) {}
    open func didResignActive(with conversation: MSConversation) {}
    open func willSelect(_ message: MSMessage, conversation: MSConversation) {}
    open func didSelect(_ message: MSMessage, conversation: MSConversation) {}
    open func didReceive(_ message: MSMessage, conversation: MSConversation) {}
    open func didStartSending(_ message: MSMessage, conversation: MSConversation) {}
    open func didCancelSending(_ message: MSMessage, conversation: MSConversation) {}
    open func willTransition(to presentationStyle: MSMessagesAppPresentationStyle) {}
    open func didTransition(to presentationStyle: MSMessagesAppPresentationStyle) {}
}

// MARK: - Errors

public let MSMessagesErrorDomain = "com.apple.messages.messagesErrorDomain"
public let MSStickersErrorDomain = "com.apple.messages.stickersErrorDomain"

public enum MSMessageErrorCode: Int, Sendable {
    case unknown = -1
    case fileNotFound = 1, fileUnreadable, improperFileType, improperFileURL
    case stickerFileImproperFileAttributes, stickerFileImproperFileSize, stickerFileImproperFileFormat
    case urlExceedsMaxSize, sendWithoutRecentInteraction, sendWhileNotVisible, apiUnavailableInPresentationContext
}
func failure(_ code: MSMessageErrorCode, _ domain: String = MSMessagesErrorDomain) -> NSError { NSError(domain: domain, code: code.rawValue) }
