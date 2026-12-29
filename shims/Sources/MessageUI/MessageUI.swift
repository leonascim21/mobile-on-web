// A browser stand-in for Apple's MessageUI. A web page has no mail account and can't send messages, as
// an iPhone simulator can't: `canSendMail()` and `canSendText()` are false. A composer that is shown all
// the same says that sending failed and closes.
@_exported import UIKit

public enum MFMailComposeResult: Int, Sendable { case cancelled = 0, saved, sent, failed }

public struct MFMailComposeError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case saveFailed = 0, sendFailed

        /// Lets `catch MFMailComposeError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? MFMailComposeError)?.code == code }
    }
    public static var errorDomain: String { "MFMailComposeErrorDomain" }
    public static var saveFailed: Code { .saveFailed }
    public static var sendFailed: Code { .sendFailed }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
}

public let MFMailComposeErrorDomain = MFMailComposeError.errorDomain

@preconcurrency @MainActor
public protocol MFMailComposeViewControllerDelegate: AnyObject {
    func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: (any Error)?)
}

extension MFMailComposeViewControllerDelegate {
    public func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: (any Error)?) {}
}

@preconcurrency @MainActor
open class MFMailComposeViewController: UINavigationController {
    open weak var mailComposeDelegate: (any MFMailComposeViewControllerDelegate)?
    private var isFinished = false

    open class func canSendMail() -> Bool { false }

    public override init(nibName: String? = nil, bundle: Bundle? = nil) {
        super.init(nibName: nibName, bundle: bundle)
        setViewControllers([EmptyComposer()], animated: false)
    }
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    // What is written here is never shown: the composer closes before anyone could read it.
    open func setSubject(_ subject: String) {}
    open func setToRecipients(_ toRecipients: [String]?) {}
    open func setCcRecipients(_ ccRecipients: [String]?) {}
    open func setBccRecipients(_ bccRecipients: [String]?) {}
    open func setMessageBody(_ body: String, isHTML: Bool) {}
    open func addAttachmentData(_ attachment: Data, mimeType: String, fileName filename: String) {}
    open func setPreferredSendingEmailAddress(_ emailAddress: String) {}
    open func insertCollaborationItemProvider(_ itemProvider: NSItemProvider, completionHandler: @escaping (Bool) -> Void) { completionHandler(false) }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !isFinished else { return }
        isFinished = true
        DispatchQueue.main.async { [self] in
            let error = MFMailComposeError(.sendFailed, userInfo: [NSLocalizedDescriptionKey: "Mail can’t be sent from a web page."])
            mailComposeDelegate?.mailComposeController(self, didFinishWith: .failed, error: error)
            closeIfOpen()
        }
    }
}

public enum MessageComposeResult: Int, Sendable { case cancelled = 0, sent, failed }

public let MFMessageComposeViewControllerAttachmentURL = "MFMessageComposeViewControllerAttachmentURL"
public let MFMessageComposeViewControllerAttachmentAlternateFilename = "MFMessageComposeViewControllerAttachmentAlternateFilename"
public let MFMessageComposeViewControllerTextMessageAvailabilityKey = "MFMessageComposeViewControllerTextMessageAvailabilityKey"

extension NSNotification.Name {
    /// Never posted: a page can't start to send messages.
    public static let MFMessageComposeViewControllerTextMessageAvailabilityDidChange =
        NSNotification.Name("MFMessageComposeViewControllerTextMessageAvailabilityDidChangeNotification")
}

@preconcurrency @MainActor
public protocol MFMessageComposeViewControllerDelegate: AnyObject {
    func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult)
}

@preconcurrency @MainActor
open class MFMessageComposeViewController: UINavigationController {
    open weak var messageComposeDelegate: (any MFMessageComposeViewControllerDelegate)?
    open var recipients: [String]?
    open var body: String?
    open var subject: String?
    open var attachments: [[AnyHashable: Any]]? { nil }
    private var isFinished = false

    open class func canSendText() -> Bool { false }
    open class func canSendSubject() -> Bool { false }
    open class func canSendAttachments() -> Bool { false }
    open class func isSupportedAttachmentUTI(_ uti: String) -> Bool { false }

    public override init(nibName: String? = nil, bundle: Bundle? = nil) {
        super.init(nibName: nibName, bundle: bundle)
        setViewControllers([EmptyComposer()], animated: false)
    }
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    open func disableUserAttachments() {}
    /// False, as for a file that can't be attached.
    @discardableResult
    open func addAttachmentURL(_ attachmentURL: URL, withAlternateFilename alternateFilename: String?) -> Bool { false }
    @discardableResult
    open func addAttachmentData(_ attachmentData: Data, typeIdentifier uti: String, filename: String) -> Bool { false }
    open func insertCollaborationItemProvider(_ itemProvider: NSItemProvider) -> Bool { false }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !isFinished else { return }
        isFinished = true
        DispatchQueue.main.async { [self] in
            messageComposeDelegate?.messageComposeViewController(self, didFinishWith: .failed)
            closeIfOpen()
        }
    }
}

private final class EmptyComposer: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
    }
}

extension UIViewController {
    /// Closes a composer whose delegate didn't.
    fileprivate func closeIfOpen() {
        if viewIfLoaded?.window != nil, !isBeingDismissed { dismiss(animated: true) }
    }
}
