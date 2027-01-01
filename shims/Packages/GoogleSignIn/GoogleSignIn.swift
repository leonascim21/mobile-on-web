// A browser stand-in for GoogleSignIn, which is in Objective-C. Nobody can sign in here: it says at once that
// the person cancelled. Apps write for version 7, for 6, and for 5 and older, where a delegate is told.
import UIKit

public let kGIDSignInErrorDomain = "com.google.GIDSignIn"

public struct GIDSignInError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknown = -1, keychain = -2, noSignInHandlersInstalled = -3, hasNoAuthInKeychain = -4, canceled = -5, EMM = -6
        case noCurrentUser = -7, scopesAlreadyGranted = -8, mismatchWithCurrentUser = -9
    }

    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }

    public static var errorDomain: String { kGIDSignInErrorDomain }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
    public static func == (a: GIDSignInError, b: GIDSignInError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var unknown: Code { .unknown }
    public static var keychain: Code { .keychain }
    public static var hasNoAuthInKeychain: Code { .hasNoAuthInKeychain }
    public static var canceled: Code { .canceled }
    public static var EMM: Code { .EMM }
    public static var scopesAlreadyGranted: Code { .scopesAlreadyGranted }
    public static var mismatchWithCurrentUser: Code { .mismatchWithCurrentUser }

    static let cancelled = GIDSignInError(.canceled, userInfo: [NSLocalizedDescriptionKey: "The user canceled the sign-in flow."])
    static let nobody = GIDSignInError(.hasNoAuthInKeychain, userInfo: [NSLocalizedDescriptionKey: "The user has never signed in before, or they have since signed out."])
}

/// Its name in version 5 and older.
public typealias GIDSignInErrorCode = GIDSignInError.Code

/// `catch GIDSignInError.canceled`.
public func ~= (code: GIDSignInError.Code, error: any Error) -> Bool { (error as? GIDSignInError)?.code == code }

open class GIDConfiguration: NSObject, _SelfCopying, @unchecked Sendable {
    public let clientID: String
    public let serverClientID: String?
    public let hostedDomain: String?
    public let openIDRealm: String?

    public convenience init(clientID: String) { self.init(clientID: clientID, serverClientID: nil) }
    public convenience init(clientID: String, serverClientID: String?) { self.init(clientID: clientID, serverClientID: serverClientID, hostedDomain: nil, openIDRealm: nil) }
    public init(clientID: String, serverClientID: String?, hostedDomain: String?, openIDRealm: String?) {
        self.clientID = clientID
        self.serverClientID = serverClientID
        self.hostedDomain = hostedDomain
        self.openIDRealm = openIDRealm
    }
}

open class GIDProfileData: NSObject, @unchecked Sendable {
    override init() {}
    open var email: String { "" }
    open var name: String { "" }
    open var givenName: String? { nil }
    open var familyName: String? { nil }
    open var hasImage: Bool { false }
    open func imageURL(withDimension dimension: UInt) -> URL? { nil }
}

open class GIDToken: NSObject, @unchecked Sendable {
    override init() {}
    open var tokenString: String { "" }
    open var expirationDate: Date? { nil }
}

/// What a person who signed in had in version 6 and older.
open class GIDAuthentication: NSObject, @unchecked Sendable {
    override init() {}
    open var clientID: String! { "" }
    open var accessToken: String! { "" }
    open var accessTokenExpirationDate: Date! { Date() }
    open var refreshToken: String! { "" }
    open var idToken: String! { nil }
    open var idTokenExpirationDate: Date! { nil }
}

/// Nobody is one.
open class GIDGoogleUser: NSObject, @unchecked Sendable {
    override init() {}
    open var userID: String? { nil }
    open var profile: GIDProfileData! { nil }
    open var grantedScopes: [String]? { nil }
    open var serverAuthCode: String! { nil }
    open var configuration: GIDConfiguration { GIDConfiguration(clientID: "") }
    open var accessToken: GIDToken { GIDToken() }
    open var refreshToken: GIDToken { GIDToken() }
    open var idToken: GIDToken? { nil }
    open var authentication: GIDAuthentication! { GIDAuthentication() }
    open func refreshTokensIfNeeded(completion: @escaping (GIDGoogleUser?, (any Error)?) -> Void) { completion(nil, GIDSignInError.nobody) }
    open func refreshTokensIfNeeded() async throws -> GIDGoogleUser { throw GIDSignInError.nobody }
    open func addScopes(_ scopes: [String], presenting presentingViewController: UIViewController, completion: ((GIDSignInResult?, (any Error)?) -> Void)? = nil) { completion?(nil, GIDSignInError.cancelled) }
    open func addScopes(_ scopes: [String], presenting presentingViewController: UIViewController) async throws -> GIDSignInResult { throw GIDSignInError.cancelled }
}

open class GIDSignInResult: NSObject, @unchecked Sendable {
    override init() {}
    open var user: GIDGoogleUser { GIDGoogleUser() }
    open var serverAuthCode: String? { nil }
}

public protocol GIDSignInDelegate: NSObjectProtocol {
    @MainActor @preconcurrency func sign(_ signIn: GIDSignIn!, didSignInFor user: GIDGoogleUser!, withError error: (any Error)!)
    @MainActor @preconcurrency func sign(_ signIn: GIDSignIn!, didDisconnectWith user: GIDGoogleUser!, withError error: (any Error)!)
}

extension GIDSignInDelegate {
    public func sign(_ signIn: GIDSignIn!, didDisconnectWith user: GIDGoogleUser!, withError error: (any Error)!) {}
}

/// Version 4 asked it to show the page to sign in on, which never comes.
public protocol GIDSignInUIDelegate: NSObjectProtocol {
    @MainActor @preconcurrency func sign(inWillDispatch signIn: GIDSignIn!, error: (any Error)!)
    @MainActor @preconcurrency func sign(_ signIn: GIDSignIn!, present viewController: UIViewController!)
    @MainActor @preconcurrency func sign(_ signIn: GIDSignIn!, dismiss viewController: UIViewController!)
}

extension GIDSignInUIDelegate {
    public func sign(inWillDispatch signIn: GIDSignIn!, error: (any Error)!) {}
    public func sign(_ signIn: GIDSignIn!, present viewController: UIViewController!) {}
    public func sign(_ signIn: GIDSignIn!, dismiss viewController: UIViewController!) {}
}

open class GIDSignIn: NSObject, @unchecked Sendable {
    private static let one = GIDSignIn()
    override init() {}
    open class var sharedInstance: GIDSignIn { one }
    /// `GIDSignIn.sharedInstance()`, as it is in version 5 and older.
    public func callAsFunction() -> GIDSignIn! { self }

    open var currentUser: GIDGoogleUser! { nil }
    open var configuration: GIDConfiguration?
    @discardableResult open func handle(_ url: URL) -> Bool { false }
    open func hasPreviousSignIn() -> Bool { false }
    open func signOut() {}

    // MARK: Version 7

    open func restorePreviousSignIn(completion: ((GIDGoogleUser?, (any Error)?) -> Void)? = nil) { later { completion?(nil, GIDSignInError.nobody) } }
    @discardableResult open func restorePreviousSignIn() async throws -> GIDGoogleUser { throw GIDSignInError.nobody }
    open func disconnect(completion: (((any Error)?) -> Void)? = nil) { later { completion?(GIDSignInError.nobody) } }
    open func disconnect() async throws { throw GIDSignInError.nobody }

    open func signIn(withPresenting presentingViewController: UIViewController, completion: ((GIDSignInResult?, (any Error)?) -> Void)? = nil) { later { completion?(nil, GIDSignInError.cancelled) } }
    open func signIn(withPresenting presentingViewController: UIViewController, hint: String?, completion: ((GIDSignInResult?, (any Error)?) -> Void)? = nil) { signIn(withPresenting: presentingViewController, completion: completion) }
    open func signIn(withPresenting presentingViewController: UIViewController, hint: String?, additionalScopes: [String]?, completion: ((GIDSignInResult?, (any Error)?) -> Void)? = nil) { signIn(withPresenting: presentingViewController, completion: completion) }
    @discardableResult open func signIn(withPresenting presentingViewController: UIViewController) async throws -> GIDSignInResult { throw GIDSignInError.cancelled }
    @discardableResult open func signIn(withPresenting presentingViewController: UIViewController, hint: String?) async throws -> GIDSignInResult { throw GIDSignInError.cancelled }
    @discardableResult open func signIn(withPresenting presentingViewController: UIViewController, hint: String?, additionalScopes: [String]?) async throws -> GIDSignInResult { throw GIDSignInError.cancelled }

    // MARK: Version 6

    open func signIn(with configuration: GIDConfiguration, presenting presentingViewController: UIViewController, callback: ((GIDGoogleUser?, (any Error)?) -> Void)? = nil) { later { callback?(nil, GIDSignInError.cancelled) } }
    open func signIn(with configuration: GIDConfiguration, presenting presentingViewController: UIViewController, hint: String?, callback: ((GIDGoogleUser?, (any Error)?) -> Void)? = nil) { signIn(with: configuration, presenting: presentingViewController, callback: callback) }
    open func signIn(with configuration: GIDConfiguration, presenting presentingViewController: UIViewController, hint: String?, additionalScopes: [String]?, callback: ((GIDGoogleUser?, (any Error)?) -> Void)? = nil) { signIn(with: configuration, presenting: presentingViewController, callback: callback) }
    open func addScopes(_ scopes: [String], presenting presentingViewController: UIViewController, callback: ((GIDGoogleUser?, (any Error)?) -> Void)? = nil) { later { callback?(nil, GIDSignInError.nobody) } }

    // MARK: Version 5 and older

    open weak var delegate: (any GIDSignInDelegate)!
    open weak var uiDelegate: (any GIDSignInUIDelegate)!
    open weak var presentingViewController: UIViewController!
    open var clientID: String!
    open var serverClientID: String!
    open var scopes: [Any]! = []
    open var language: String!
    open var loginHint: String!
    open var hostedDomain: String!
    open var openIDRealm: String!
    open var shouldFetchBasicProfile = true
    open func hasAuthInKeychain() -> Bool { false }
    open func signIn() { tell(.cancelled) }
    open func signInSilently() { tell(.nobody) }

    private func tell(_ error: GIDSignInError) { later { MainActor.assumeIsolated { self.delegate?.sign(self, didSignInFor: nil, withError: error) } } }
    private func later(_ act: @escaping () -> Void) {
        nonisolated(unsafe) let act = act
        DispatchQueue.main.async { act() }
    }
}

public enum GIDSignInButtonStyle: Int, Sendable { case standard = 0, wide, iconOnly }
public enum GIDSignInButtonColorScheme: Int, Sendable { case dark = 0, light }

/// A plain button with the words, without the mark.
@preconcurrency @MainActor
open class GIDSignInButton: UIControl {
    open var style = GIDSignInButtonStyle.standard { didSet { refresh() } }
    open var colorScheme = GIDSignInButtonColorScheme.light { didSet { refresh() } }
    private let label = UILabel()

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        label.font = .systemFont(ofSize: 14, weight: .semibold)
        label.textAlignment = .center
        addSubview(label)
        layer.cornerRadius = 2
        layer.shadowOffset = CGSize(width: 0, height: 1)
        layer.shadowRadius = 1
        layer.shadowOpacity = 0.3
        isAccessibilityElement = true
        accessibilityTraits = .button
        accessibilityLabel = "Sign in with Google"
        // In version 5 and older it signs in by itself and tells the delegate.
        addTarget(nil, action: { _ in if GIDSignIn.sharedInstance.delegate != nil { GIDSignIn.sharedInstance.signIn() } }, for: .touchUpInside)
        if bounds.isEmpty { bounds.size = intrinsicContentSize }
        refresh()
    }

    private func refresh() {
        label.text = style == .iconOnly ? "G" : style == .wide ? "Sign in with Google" : "Sign in"
        label.textColor = colorScheme == .dark ? .white : UIColor(white: 0.35, alpha: 1)
        backgroundColor = colorScheme == .dark ? UIColor(red: 0.26, green: 0.52, blue: 0.96, alpha: 1) : .white
        invalidateIntrinsicContentSize()
    }

    open override var isHighlighted: Bool { didSet { alpha = isHighlighted ? 0.7 : 1 } }
    open override var intrinsicContentSize: CGSize { sizeThatFits(.zero) }
    open override func sizeThatFits(_ size: CGSize) -> CGSize { CGSize(width: style == .iconOnly ? 48 : style == .wide ? 312 : 230, height: 48) }
    open override func layoutSubviews() {
        super.layoutSubviews()
        label.frame = bounds
    }
}
