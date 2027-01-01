import Foundation

public typealias CXCallDirectoryPhoneNumber = Int64
public let CXCallDirectoryPhoneNumberMax: CXCallDirectoryPhoneNumber = .max

/// Extensions that block and name callers. A demo has none, so they are never switched on.
open class CXCallDirectoryManager: NSObject {
    public enum EnabledStatus: Int, Sendable { case unknown = 0, disabled, enabled }

    // A page has one thread.
    nonisolated(unsafe) private static let shared = CXCallDirectoryManager()
    open class var sharedInstance: CXCallDirectoryManager { shared }

    @preconcurrency open func getEnabledStatusForExtension(withIdentifier identifier: String, completionHandler completion: @escaping @Sendable (EnabledStatus, (any Error)?) -> Void) {
        later { completion(.disabled, nil) }
    }
    nonisolated(nonsending) open func enabledStatusForExtension(withIdentifier identifier: String) async throws -> EnabledStatus { .disabled }
    @preconcurrency open func reloadExtension(withIdentifier identifier: String, completionHandler completion: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { completion?(CXErrorCodeCallDirectoryManagerError(.extensionDisabled)) }
    }
    nonisolated(nonsending) open func reloadExtension(withIdentifier identifier: String) async throws {
        throw CXErrorCodeCallDirectoryManagerError(.extensionDisabled)
    }
    /// There are no settings to open.
    @preconcurrency open func openSettings(completionHandler completion: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { completion?(CXErrorCodeCallDirectoryManagerError(.unknown)) }
    }
    nonisolated(nonsending) open func openSettings() async throws { throw CXErrorCodeCallDirectoryManagerError(.unknown) }
}

@preconcurrency
public protocol CXCallDirectoryExtensionContextDelegate: AnyObject {
    func requestFailed(for extensionContext: CXCallDirectoryExtensionContext, withError error: any Error)
}

/// What such an extension fills in. Nothing reads it here.
open class CXCallDirectoryExtensionContext: NSObject, @unchecked Sendable {
    open weak var delegate: (any CXCallDirectoryExtensionContextDelegate)?
    open var isIncremental: Bool { false }
    open func addBlockingEntry(withNextSequentialPhoneNumber phoneNumber: CXCallDirectoryPhoneNumber) {}
    open func removeBlockingEntry(withPhoneNumber phoneNumber: CXCallDirectoryPhoneNumber) {}
    open func removeAllBlockingEntries() {}
    open func addIdentificationEntry(withNextSequentialPhoneNumber phoneNumber: CXCallDirectoryPhoneNumber, label: String) {}
    open func removeIdentificationEntry(withPhoneNumber phoneNumber: CXCallDirectoryPhoneNumber) {}
    open func removeAllIdentificationEntries() {}
    @preconcurrency open func completeRequest(completionHandler completion: (@Sendable (Bool) -> Void)? = nil) { later { completion?(false) } }
    @discardableResult open func completeRequest() async -> Bool { false }
}

open class CXCallDirectoryProvider: NSObject {
    open func beginRequest(with context: CXCallDirectoryExtensionContext) {}
}
