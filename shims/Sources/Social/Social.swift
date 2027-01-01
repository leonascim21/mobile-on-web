// A browser stand-in for Apple's Social. No social account is set up on this device, as on every iPhone since
// iOS 11, so there is no service to post to. A share sheet of the app's own never opens in a web page.
@_exported import UIKit

public let SLServiceTypeTwitter = "com.apple.social.twitter"
public let SLServiceTypeFacebook = "com.apple.social.facebook"
public let SLServiceTypeSinaWeibo = "com.apple.social.sinaweibo"
public let SLServiceTypeTencentWeibo = "com.apple.social.tencentweibo"
public let SLServiceTypeLinkedIn = "com.apple.social.linkedin"

// MARK: - The system's sheet

public enum SLComposeViewControllerResult: Int, Sendable { case cancelled = 0, done }
public typealias SLComposeViewControllerCompletionHandler = (SLComposeViewControllerResult) -> Void

/// Shown without a service, it says that it was cancelled and closes.
@preconcurrency @MainActor
open class SLComposeViewController: UIViewController {
    open private(set) var serviceType: String!
    open var completionHandler: SLComposeViewControllerCompletionHandler!
    private var hasFinished = false

    open nonisolated class func isAvailable(forServiceType serviceType: String!) -> Bool { false }

    public init!(forServiceType serviceType: String!) {
        self.serviceType = serviceType
        super.init(nibName: nil, bundle: nil)
    }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public required init?(coder: NSCoder) { nil }

    /// Nothing can be added once the sheet is shown.
    private var takesContent: Bool { viewIfLoaded?.window == nil }
    @discardableResult open func setInitialText(_ text: String!) -> Bool { takesContent }
    @discardableResult open func add(_ image: UIImage!) -> Bool { takesContent }
    @discardableResult open func removeAllImages() -> Bool { takesContent }
    @discardableResult open func add(_ url: URL!) -> Bool { takesContent }
    @discardableResult open func removeAllURLs() -> Bool { takesContent }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !hasFinished else { return }
        hasFinished = true
        DispatchQueue.main.async { [self] in
            completionHandler?(.cancelled)
            if viewIfLoaded?.window != nil, !isBeingDismissed { dismiss(animated: true) }
        }
    }
}

// MARK: - The app's own share sheet

public typealias SLComposeSheetConfigurationItemTapHandler = () -> Void

// Not an `NSObject`, whose `init()` can't be nil: apps write `SLComposeSheetConfigurationItem()!`.
open class SLComposeSheetConfigurationItem {
    open var title: String!
    open var value: String!
    open var valuePending = false
    open var tapHandler: SLComposeSheetConfigurationItemTapHandler!
    public init!() {}
}

/// The sheet a share extension shows, with its text. The rows for its settings aren’t drawn.
@preconcurrency @MainActor
open class SLComposeServiceViewController: UIViewController, UITextViewDelegate {
    private let composeView = UITextView()
    private let placeholderLabel = UILabel()
    private var postItem: UIBarButtonItem?

    open var textView: UITextView! { composeView }
    open var contentText: String! { composeView.text ?? "" }
    open var placeholder: String! { didSet { showPlaceholder() } }
    open var charactersRemaining: NSNumber!
    open var autoCompletionViewController: UIViewController!

    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    open func presentationAnimationDidFinish() {}
    open func isContentValid() -> Bool { true }
    open func validateContent() { postItem?.isEnabled = isContentValid() }
    open func didSelectPost() {}
    open func didSelectCancel() { cancel() }
    open func cancel() { if presentingViewController != nil { dismiss(animated: true) } }
    open func loadPreviewView() -> UIView! { nil }
    open func configurationItems() -> [Any]! { [] }
    open func reloadConfigurationItems() {}
    open func pushConfigurationViewController(_ viewController: UIViewController!) {
        if let viewController { navigationController?.pushViewController(viewController, animated: true) }
    }
    open func popConfigurationViewController() { navigationController?.popViewController(animated: true) }

    open override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        composeView.delegate = self
        composeView.font = .systemFont(ofSize: 17)
        placeholderLabel.font = composeView.font
        placeholderLabel.textColor = .placeholderText
        view.addSubview(composeView)
        view.addSubview(placeholderLabel)
        let post = UIBarButtonItem(title: "Post", primaryAction: UIAction { [weak self] _ in self?.didSelectPost() })
        navigationItem.rightBarButtonItem = post
        navigationItem.leftBarButtonItem = UIBarButtonItem(title: "Cancel", primaryAction: UIAction { [weak self] _ in self?.didSelectCancel() })
        postItem = post
        showPlaceholder()
    }
    open override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        composeView.frame = view.bounds.inset(by: view.safeAreaInsets).insetBy(dx: 16, dy: 16)
        showPlaceholder()
    }
    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        validateContent()
        presentationAnimationDidFinish()
    }

    open func textViewDidChange(_ textView: UITextView) {
        showPlaceholder()
        validateContent()
    }
    private func showPlaceholder() {
        placeholderLabel.text = placeholder
        placeholderLabel.isHidden = !(composeView.text ?? "").isEmpty
        placeholderLabel.sizeToFit()
        placeholderLabel.frame.origin = CGPoint(x: composeView.frame.minX + 5, y: composeView.frame.minY + 8)
    }
}

// MARK: - Requests

public enum SLRequestMethod: Int, Sendable { case GET = 0, POST, DELETE, PUT }
public typealias SLRequestHandler = (Data?, HTTPURLResponse?, (any Error)?) -> Void

/// A request to a social service, sent like any other of the app: without an account, it isn't signed.
open class SLRequest: NSObject {
    public let requestMethod: SLRequestMethod
    private let address: URL?
    private let values: [AnyHashable: Any]
    private var parts: [(data: Data, name: String, type: String, filename: String?)] = []

    open var url: URL! { address }
    open var parameters: [AnyHashable: Any]! { values }

    public init!(forServiceType serviceType: String!, requestMethod: SLRequestMethod, url: URL!, parameters: [AnyHashable: Any]!) {
        self.requestMethod = requestMethod
        address = url
        values = parameters ?? [:]
        super.init()
    }

    open func addMultipartData(_ data: Data!, withName name: String!, type: String!, filename: String!) {
        parts.append((data ?? Data(), name ?? "", type ?? "application/octet-stream", filename))
    }

    open func preparedURLRequest() -> URLRequest! {
        guard let address else { return nil }
        var request = URLRequest(url: address)
        request.httpMethod = switch requestMethod {
        case .GET: "GET"
        case .POST: "POST"
        case .DELETE: "DELETE"
        case .PUT: "PUT"
        }
        let pairs = values.map { (String(describing: $0.key), String(describing: $0.value)) }.sorted { $0.0 < $1.0 }
        if !parts.isEmpty {
            let boundary = "Boundary-" + UUID().uuidString
            var body = Data()
            for (name, value) in pairs {
                body += Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".utf8)
            }
            for part in parts {
                let file = part.filename.map { "; filename=\"\($0)\"" } ?? ""
                body += Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(part.name)\"\(file)\r\nContent-Type: \(part.type)\r\n\r\n".utf8)
                body += part.data + Data("\r\n".utf8)
            }
            body += Data("--\(boundary)--\r\n".utf8)
            request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        } else if !pairs.isEmpty {
            var components = URLComponents(url: address, resolvingAgainstBaseURL: false)
            let items = pairs.map { URLQueryItem(name: $0.0, value: $0.1) }
            if requestMethod == .GET || requestMethod == .DELETE {
                let own = components?.queryItems ?? []
                components?.queryItems = own + items
                request.url = components?.url ?? address
            } else {
                components?.queryItems = items
                request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
                request.httpBody = Data((components?.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
            }
        }
        return request
    }

    open func perform(handler: SLRequestHandler!) {
        nonisolated(unsafe) let handler = handler
        guard let request = preparedURLRequest() else {
            DispatchQueue.main.async { handler?(nil, nil, URLError(.badURL)) }
            return
        }
        URLSession.shared.dataTask(with: request) { data, response, error in
            handler?(data, response as? HTTPURLResponse, error)
        }.resume()
    }
}
