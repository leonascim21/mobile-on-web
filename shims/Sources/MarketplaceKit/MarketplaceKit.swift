// A browser stand-in for Apple's MarketplaceKit. A web page can't install apps: no other app is installed, a
// request says that the feature isn't available, and the app itself counts as one from the App Store.
@_exported import LocalAuthentication
@_exported import SwiftUI
@_exported import UIKit

public typealias AppleItemID = UInt64
public typealias AppleVersionID = UInt64
public let MarketplaceKitURIScheme = "marketplace-kit"

public enum MarketplaceKitError: Error, Codable, Hashable, Sendable {
    case unknown, cancelled, networkError, featureUnavailable, unsupportedPlatform, appNotInstalled, invalidURL, invalidManifest, invalidLicense
    case invalidAlternativeDistributionPackageURL, invalidAlternativeDistributionPackageSignature, missingInstallVerificationToken
    case installationRestricted, installationOfMarketplaceDenied, ratingRestricted, mismatchedInstallType, noSupportedVariant, oauthTokenError
    case minimumPlatformVersionNotSatisfied(String), missingCapabilities([String]), insufficientStorageSpace(Measurement<UnitInformationStorage>)
    case ageRatingExceptionNotNeeded, missingAgeRatingExceptionRequest
}

public enum AppDistributor: Hashable, Sendable {
    case appStore, testFlight, marketplace(String), web, other

    /// The app itself was made for the App Store, so what it offers there is what its demo shows.
    public static var current: AppDistributor { get async throws { .appStore } }
    public static var eligibilityRegion: String? { get async { nil } }
}

public enum TransactionReporting: Sendable {
    public struct TokenType: RawRepresentable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let coreTechnology = TokenType(rawValue: "coreTechnology")
    }
    public static func token(for tokenType: TokenType) async throws -> String { throw MarketplaceKitError.featureUnavailable }
}

// MARK: - The library

@MainActor
public final class AppLibrary: Observable, Sendable {
    public nonisolated static let current = AppLibrary()
    private var known: [AppleItemID: App] = [:]
    nonisolated init() {}

    /// An app of the marketplace, which is never installed here.
    @MainActor
    public final class App: Identifiable, Hashable, Observable, Sendable {
        public struct Installation: Sendable { public var progress: Progress { Progress(totalUnitCount: 0) } }
        public struct Metadata: Sendable {
            public let appleVersionID: AppleVersionID
            public let shortVersion: String
            public let version: String
            public let account: String?
        }
        public nonisolated let id: AppleItemID
        nonisolated init(id: AppleItemID) { self.id = id }
        public var isInstalled: Bool { false }
        public var isInstalling: Bool { false }
        public var isUpdating: Bool { false }
        public var installation: Installation? { nil }
        public var installationError: MarketplaceKitError? { nil }
        public var installedMetadata: Metadata? { nil }
        public func presentAgeExceptionApproveInPersonSheet() async throws { throw MarketplaceKitError.featureUnavailable }
        public func requestDeletion(in scene: UIWindowScene) async throws { throw MarketplaceKitError.appNotInstalled }
        public nonisolated static func == (a: App, b: App) -> Bool { a.id == b.id }
        public nonisolated func hash(into hasher: inout Hasher) { hasher.combine(id) }
    }

    public struct InstallationRequest: Sendable {
        public var alternativeDistributionPackageURL: URL
        public var account: String
        public var installVerificationToken: String
        public var appShareURL: URL?
        public init(alternativeDistributionPackageURL: URL, account: String, installVerificationToken: String) {
            self.alternativeDistributionPackageURL = alternativeDistributionPackageURL
            self.account = account
            self.installVerificationToken = installVerificationToken
        }
    }
    public struct ExceptionRequest: Codable, Sendable {
        public enum Status: String, Codable, Sendable { case approved, declined, pending }
        public let appleItemID: AppleItemID
        public let status: Status
    }

    public var isLoading: Bool { false }
    public var installedApps: Set<App> = []
    public var installingApps: Set<App> = []
    public var maximumAllowedAgeRating: Int { 1000 }
    public func app(forAppleItemID appleItemID: AppleItemID) -> App {
        if let app = known[appleItemID] { return app }
        let app = App(id: appleItemID)
        known[appleItemID] = app
        return app
    }

    public nonisolated var catalogRegion: String? { get async { nil } }
    public nonisolated var searchTerritory: String? { get async { nil } }
    public nonisolated func setSearchTerritory(_ territory: String?) async {}
    public nonisolated func didAuthenticate(account: String) async {}
    public nonisolated func currentAgeExceptionRequests() async throws -> [ExceptionRequest] { [] }

    public nonisolated func requestAppInstallation(_ request: InstallationRequest) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestAppInstallation(for url: URL, account: String, installVerificationToken: String) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestAppInstallationFromBrowser(for url: URL, referrer: URL) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestInlineAppInstallation(_ request: InstallationRequest, subjectToken: String?) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestAppUpdate(_ request: InstallationRequest) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestAppUpdate(for url: URL, account: String, installVerificationToken: String) async throws { throw MarketplaceKitError.featureUnavailable }
    public nonisolated func requestLicenseRenewal(appleItemIDs: [UInt64]) async throws { throw MarketplaceKitError.featureUnavailable }
}

public struct RequestAppDeletionAction: Sendable {
    public func callAsFunction(_ app: AppLibrary.App) async throws { throw MarketplaceKitError.appNotInstalled }
}
private struct RequestAppDeletionKey: EnvironmentKey { static let defaultValue = RequestAppDeletionAction() }
extension EnvironmentValues {
    public var requestAppDeletion: RequestAppDeletionAction {
        get { self[RequestAppDeletionKey.self] }
        set { self[RequestAppDeletionKey.self] = newValue }
    }
}

// MARK: - The install button

public struct InstallMetadata: Sendable {
    public let account: String
    public let appleItemID: AppleItemID
    public let alternativeDistributionPackage: URL
    public let isUpdate: Bool
    public var appShareURL: URL?
    public var requestAgeException: Bool
    public init(account: String, appleItemID: AppleItemID, alternativeDistributionPackage: URL, isUpdate: Bool) {
        self.init(account: account, appleItemID: appleItemID, alternativeDistributionPackage: alternativeDistributionPackage, isUpdate: isUpdate, appShareURL: nil)
    }
    public init(account: String, appleItemID: AppleItemID, alternativeDistributionPackage: URL, isUpdate: Bool, appShareURL: URL?, requestAgeException: Bool = false) {
        self.account = account
        self.appleItemID = appleItemID
        self.alternativeDistributionPackage = alternativeDistributionPackage
        self.isUpdate = isUpdate
        self.appShareURL = appShareURL
        self.requestAgeException = requestAgeException
    }
}

public enum InstallConfirmationResult: Sendable {
    case confirmed(installVerificationToken: String, authenticationContext: LAContext?)
    case cancel
}
public struct InstallConfiguration {
    public let install: InstallMetadata
    public let confirmInstall: @Sendable () async -> InstallConfirmationResult
    public init(install: InstallMetadata, confirmInstall: @escaping @Sendable () async -> InstallConfirmationResult) {
        self.install = install
        self.confirmInstall = confirmInstall
    }
}
public enum BatchInstallConfirmationResult: Sendable {
    case confirmed(installVerificationTokens: [AppleItemID: String], authenticationContext: LAContext?)
    case cancel
}
public struct BatchInstallConfiguration {
    public let installs: [InstallMetadata]
    public let confirmInstall: @Sendable () async -> BatchInstallConfirmationResult
    public init(installs: [InstallMetadata], confirmInstall: @escaping @Sendable () async -> BatchInstallConfirmationResult) {
        self.installs = installs
        self.confirmInstall = confirmInstall
    }
}

/// Drawn as the app wants it. A tap does nothing: there is nothing that could install or open an app.
@preconcurrency @MainActor
public class ActionButton: UIControl {
    public enum Action { case install(InstallConfiguration), batchInstall(BatchInstallConfiguration), launch(AppleItemID), delete(AppleItemID) }
    public enum ButtonImagePlacement: Int, Sendable { case leading = 0, trailing, top, bottom }

    public let action: Action
    private let stack = UIStackView()
    private let title = UILabel()
    private let image = UIImageView()

    public var label = "" { didSet { draw() } }
    public var imageName: String? { didSet { draw() } }
    public var imagePlacement = ButtonImagePlacement.leading { didSet { draw() } }
    public var fontSize: CGFloat = 15 { didSet { draw() } }
    public var cornerRadius: CGFloat = 0 { didSet { layer.cornerRadius = cornerRadius } }
    public var borderColor = UIColor.clear { didSet { layer.borderColor = borderColor.cgColor } }
    public var borderWidth: CGFloat = 0 { didSet { layer.borderWidth = borderWidth } }
    public var size: CGSize = .zero { didSet { invalidateIntrinsicContentSize() } }
    public override var tintColor: UIColor! { didSet { draw() } }
    public override var isEnabled: Bool { didSet { alpha = isEnabled ? 1 : 0.5 } }

    public init(action: Action) {
        self.action = action
        super.init(frame: .zero)
        label = switch action {
        case .install, .batchInstall: "Get"
        case .launch: "Open"
        case .delete: "Delete"
        }
        stack.alignment = .center
        stack.spacing = 4
        stack.isUserInteractionEnabled = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: centerXAnchor), stack.centerYAnchor.constraint(equalTo: centerYAnchor)])
        draw()
    }
    public required init?(coder: NSCoder) { nil }

    private func draw() {
        title.text = label
        title.font = .systemFont(ofSize: fontSize, weight: .semibold)
        title.textColor = tintColor
        image.image = imageName.flatMap { UIImage(systemName: $0) ?? UIImage(named: $0) }
        image.tintColor = tintColor
        image.isHidden = image.image == nil
        stack.axis = imagePlacement == .leading || imagePlacement == .trailing ? .horizontal : .vertical
        [title, image].forEach { $0.removeFromSuperview() }
        (imagePlacement == .leading || imagePlacement == .top ? [image, title] : [title, image]).forEach(stack.addArrangedSubview)
        invalidateIntrinsicContentSize()
    }
    public override var intrinsicContentSize: CGSize {
        size == .zero ? CGSize(width: title.intrinsicContentSize.width + 24, height: title.intrinsicContentSize.height + 12) : size
    }
}

// MARK: - The extension of a marketplace, which a page never starts

public struct AppVersion: Hashable, Sendable {
    public let appleItemID: AppleItemID
    public let appleVersionID: UInt64
    public init(appleItemID: AppleItemID, appleVersionID: UInt64) {
        self.appleItemID = appleItemID
        self.appleVersionID = appleVersionID
    }
}
public struct AutomaticUpdate: Sendable {
    public let appleItemID: AppleItemID
    public let alternativeDistributionPackage: URL
    public let account: String
    public let installVerificationToken: String
    public var appShareURL: URL?
    public init(appleItemID: AppleItemID, alternativeDistributionPackage: URL, account: String, installVerificationToken: String) {
        self.appleItemID = appleItemID
        self.alternativeDistributionPackage = alternativeDistributionPackage
        self.account = account
        self.installVerificationToken = installVerificationToken
    }
}
public struct InstallRequirements: Codable, Sendable {
    public var minimumSystemVersion: String?
    public var requiredDeviceCapabilities: Set<String>?
    public var expectedInstallSize: UInt64?
    public var ageRatingRank: Int?
    public init() {}
    public func satisfiedByDevice() -> Bool { false }
}

public protocol MarketplaceExtension: Sendable {
    func additionalHeaders(for request: URLRequest, account: String) -> [String: String]?
    func availableAppVersions(forAppleItemIDs ids: [AppleItemID]) -> [AppVersion]?
    func requestFailed(with response: HTTPURLResponse) -> Bool
    func automaticUpdates(for installedAppVersions: [AppVersion]) async throws -> [AutomaticUpdate]
}
public protocol MarketplaceAppExtension: Sendable {
    func additionalHeaders(for request: URLRequest, account: String) async -> [String: String]
    func availableAppVersions(forAppleItemIDs ids: [AppleItemID]) async -> [AppVersion]
    func requestFailed(response: HTTPURLResponse) async -> Bool
    func automaticUpdates(for installedAppVersions: [AppVersion]) async throws -> [AutomaticUpdate]
}

public enum MarketplaceDisplayOption: Codable, Hashable, Sendable {
    case productPage(appleItemID: AppleItemID, appleVersionID: AppleVersionID?)
    case searchResults(query: String)
    case authentication(account: String)
}
@preconcurrency
public protocol MarketplaceSceneDelegate {
    func scene(_ scene: UIWindowScene, askedToDisplay option: MarketplaceDisplayOption)
}
