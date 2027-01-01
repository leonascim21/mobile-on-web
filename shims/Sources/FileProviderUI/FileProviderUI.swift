// A browser stand-in for Apple's FileProviderUI: the app's own screens inside the Files app, which a web page
// doesn't have. They compile, and nothing opens them.
@_exported import FileProvider
@_exported import UIKit

public let FPUIErrorDomain = "FPUIErrorDomain"
public enum FPUIExtensionErrorCode: UInt, Sendable { case userCancelled = 0, failed }

public struct FPUIActionIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}

open class FPUIActionExtensionContext: NSExtensionContext, @unchecked Sendable {
    open var domainIdentifier: NSFileProviderDomainIdentifier? { nil }
    open func completeRequest() {}
}

@preconcurrency @MainActor
open class FPUIActionExtensionViewController: UIViewController {
    private let ownContext = FPUIActionExtensionContext()
    public override var extensionContext: FPUIActionExtensionContext { ownContext }
    open func prepare(forAction actionIdentifier: String, itemIdentifiers: [NSFileProviderItemIdentifier]) {}
    open func prepare(forError error: any Error) {}
}
