// A browser stand-in for Apple's FileProvider. A web page has no Files app to show the app's files in: a domain
// the app adds is only remembered, nothing asks for its items, and the app itself goes on as usual.
@_exported import Foundation
@_exported import UniformTypeIdentifiers

// MARK: - Names

public struct NSFileProviderItemIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let rootContainer = NSFileProviderItemIdentifier("NSFileProviderRootContainerItemIdentifier")
    public static let workingSet = NSFileProviderItemIdentifier("NSFileProviderWorkingSetContainerItemIdentifier")
    public static let trashContainer = NSFileProviderItemIdentifier("NSFileProviderTrashContainerItemIdentifier")
}

public struct NSFileProviderDomainIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}
public struct NSFileProviderExtensionActionIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}
public struct NSFileProviderItemDecorationIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}
public struct NSFileProviderSyncAnchor: RawRepresentable, Hashable, Sendable {
    public let rawValue: Data
    public init(rawValue: Data) { self.rawValue = rawValue }
    public init(_ rawValue: Data) { self.rawValue = rawValue }
}
public struct NSFileProviderPage: RawRepresentable, Hashable, Sendable {
    public let rawValue: Data
    public init(rawValue: Data) { self.rawValue = rawValue }
    public init(_ rawValue: Data) { self.rawValue = rawValue }
    public static let initialPageSortedByName = NSData(data: Data("NSFileProviderInitialPageSortedByName".utf8))
    public static let initialPageSortedByDate = NSData(data: Data("NSFileProviderInitialPageSortedByDate".utf8))
}

// MARK: - Items

public typealias NSFileProviderItem = NSFileProviderItemProtocol
public let NSFileProviderFavoriteRankUnranked = UInt64.max

public struct NSFileProviderItemCapabilities: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let allowsReading = NSFileProviderItemCapabilities(rawValue: 1 << 0)
    public static let allowsWriting = NSFileProviderItemCapabilities(rawValue: 1 << 1)
    public static let allowsReparenting = NSFileProviderItemCapabilities(rawValue: 1 << 2)
    public static let allowsRenaming = NSFileProviderItemCapabilities(rawValue: 1 << 3)
    public static let allowsTrashing = NSFileProviderItemCapabilities(rawValue: 1 << 4)
    public static let allowsDeleting = NSFileProviderItemCapabilities(rawValue: 1 << 5)
    public static let allowsEvicting = NSFileProviderItemCapabilities(rawValue: 1 << 6)
    public static var allowsAddingSubItems: NSFileProviderItemCapabilities { .allowsWriting }
    public static var allowsContentEnumerating: NSFileProviderItemCapabilities { .allowsReading }
    public static let allowsAll: NSFileProviderItemCapabilities = [.allowsReading, .allowsWriting, .allowsReparenting, .allowsRenaming, .allowsTrashing, .allowsDeleting]
}
public struct NSFileProviderFileSystemFlags: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let userExecutable = NSFileProviderFileSystemFlags(rawValue: 1 << 0)
    public static let userReadable = NSFileProviderFileSystemFlags(rawValue: 1 << 1)
    public static let userWritable = NSFileProviderFileSystemFlags(rawValue: 1 << 2)
    public static let hidden = NSFileProviderFileSystemFlags(rawValue: 1 << 3)
    public static let pathExtensionHidden = NSFileProviderFileSystemFlags(rawValue: 1 << 4)
}
public struct NSFileProviderItemFields: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let contents = NSFileProviderItemFields(rawValue: 1 << 0)
    public static let filename = NSFileProviderItemFields(rawValue: 1 << 1)
    public static let parentItemIdentifier = NSFileProviderItemFields(rawValue: 1 << 2)
    public static let lastUsedDate = NSFileProviderItemFields(rawValue: 1 << 3)
    public static let tagData = NSFileProviderItemFields(rawValue: 1 << 4)
    public static let favoriteRank = NSFileProviderItemFields(rawValue: 1 << 5)
    public static let creationDate = NSFileProviderItemFields(rawValue: 1 << 6)
    public static let contentModificationDate = NSFileProviderItemFields(rawValue: 1 << 7)
    public static let fileSystemFlags = NSFileProviderItemFields(rawValue: 1 << 8)
    public static let extendedAttributes = NSFileProviderItemFields(rawValue: 1 << 9)
    public static let typeAndCreator = NSFileProviderItemFields(rawValue: 1 << 10)
}
public struct NSFileProviderCreateItemOptions: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let mayAlreadyExist = NSFileProviderCreateItemOptions(rawValue: 1 << 0)
    public static let deletionConflicted = NSFileProviderCreateItemOptions(rawValue: 1 << 1)
}
public struct NSFileProviderModifyItemOptions: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let mayAlreadyExist = NSFileProviderModifyItemOptions(rawValue: 1 << 0)
    public static let failOnConflict = NSFileProviderModifyItemOptions(rawValue: 1 << 1)
    public static let isImmediateUploadRequestByPresentingApplication = NSFileProviderModifyItemOptions(rawValue: 1 << 2)
}
public struct NSFileProviderDeleteItemOptions: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let recursive = NSFileProviderDeleteItemOptions(rawValue: 1 << 0)
}

public enum NSFileProviderContentPolicy: Int, Sendable { case inherited = 0, downloadLazily, downloadLazilyAndEvictOnRemoteUpdate, downloadEagerlyAndKeepDownloaded }

public struct NSFileProviderTypeAndCreator: Hashable, Sendable {
    public var type: UInt32
    public var creator: UInt32
    public init() { self.init(type: 0, creator: 0) }
    public init(type: UInt32, creator: UInt32) {
        self.type = type
        self.creator = creator
    }
}

open class NSFileProviderItemVersion: NSObject {
    open class var beforeFirstSyncComponent: Data { Data("beforeFirstSync".utf8) }
    public let contentVersion: Data
    public let metadataVersion: Data
    public init(contentVersion: Data, metadataVersion: Data) {
        self.contentVersion = contentVersion
        self.metadataVersion = metadataVersion
        super.init()
    }
    public override convenience init() { self.init(contentVersion: Data(), metadataVersion: Data()) }
}

public protocol NSFileProviderItemProtocol: _NSFileProviderItemValues {
    var itemIdentifier: NSFileProviderItemIdentifier { get }
    var parentItemIdentifier: NSFileProviderItemIdentifier { get }
    var filename: String { get }
}

// An item may leave these out, so an app reads them with a `?`, as in `item.contentType?.identifier`. Swift has such
// members only for Objective-C, so here they stand twice: as the app writes them, and below as it reads them.
public protocol _NSFileProviderItemValues: AnyObject {
    @_disfavoredOverload var contentType: UTType { get }
    @_disfavoredOverload var typeIdentifier: String { get }
    @_disfavoredOverload var capabilities: NSFileProviderItemCapabilities { get }
    @_disfavoredOverload var fileSystemFlags: NSFileProviderFileSystemFlags { get }
    @_disfavoredOverload var documentSize: NSNumber? { get }
    @_disfavoredOverload var childItemCount: NSNumber? { get }
    @_disfavoredOverload var creationDate: Date? { get }
    @_disfavoredOverload var contentModificationDate: Date? { get }
    @_disfavoredOverload var lastUsedDate: Date? { get }
    @_disfavoredOverload var extendedAttributes: [String: Data] { get }
    @_disfavoredOverload var tagData: Data? { get }
    @_disfavoredOverload var favoriteRank: NSNumber? { get }
    @_disfavoredOverload var isTrashed: Bool { get }
    @_disfavoredOverload var isUploaded: Bool { get }
    @_disfavoredOverload var isUploading: Bool { get }
    @_disfavoredOverload var uploadingError: (any Error)? { get }
    @_disfavoredOverload var isDownloaded: Bool { get }
    @_disfavoredOverload var isDownloading: Bool { get }
    @_disfavoredOverload var downloadingError: (any Error)? { get }
    @_disfavoredOverload var isMostRecentVersionDownloaded: Bool { get }
    @_disfavoredOverload var isShared: Bool { get }
    @_disfavoredOverload var isSharedByCurrentUser: Bool { get }
    @_disfavoredOverload var ownerNameComponents: PersonNameComponents? { get }
    @_disfavoredOverload var mostRecentEditorNameComponents: PersonNameComponents? { get }
    @_disfavoredOverload var versionIdentifier: Data? { get }
    @_disfavoredOverload var itemVersion: NSFileProviderItemVersion { get }
    @_disfavoredOverload var userInfo: [AnyHashable: Any]? { get }
    @_disfavoredOverload var symlinkTargetPath: String? { get }
    @_disfavoredOverload var typeAndCreator: NSFileProviderTypeAndCreator { get }
    @_disfavoredOverload var contentPolicy: NSFileProviderContentPolicy { get }
}

extension _NSFileProviderItemValues {
    @_disfavoredOverload public var contentType: UTType { UTType(typeIdentifier) ?? .item }
    @_disfavoredOverload public var typeIdentifier: String { "public.item" }
    @_disfavoredOverload public var capabilities: NSFileProviderItemCapabilities { .allowsAll }
    @_disfavoredOverload public var fileSystemFlags: NSFileProviderFileSystemFlags { [.userReadable, .userWritable] }
    @_disfavoredOverload public var documentSize: NSNumber? { nil }
    @_disfavoredOverload public var childItemCount: NSNumber? { nil }
    @_disfavoredOverload public var creationDate: Date? { nil }
    @_disfavoredOverload public var contentModificationDate: Date? { nil }
    @_disfavoredOverload public var lastUsedDate: Date? { nil }
    @_disfavoredOverload public var extendedAttributes: [String: Data] { [:] }
    @_disfavoredOverload public var tagData: Data? { nil }
    @_disfavoredOverload public var favoriteRank: NSNumber? { nil }
    @_disfavoredOverload public var isTrashed: Bool { false }
    @_disfavoredOverload public var isUploaded: Bool { true }
    @_disfavoredOverload public var isUploading: Bool { false }
    @_disfavoredOverload public var uploadingError: (any Error)? { nil }
    @_disfavoredOverload public var isDownloaded: Bool { true }
    @_disfavoredOverload public var isDownloading: Bool { false }
    @_disfavoredOverload public var downloadingError: (any Error)? { nil }
    @_disfavoredOverload public var isMostRecentVersionDownloaded: Bool { true }
    @_disfavoredOverload public var isShared: Bool { false }
    @_disfavoredOverload public var isSharedByCurrentUser: Bool { false }
    @_disfavoredOverload public var ownerNameComponents: PersonNameComponents? { nil }
    @_disfavoredOverload public var mostRecentEditorNameComponents: PersonNameComponents? { nil }
    @_disfavoredOverload public var versionIdentifier: Data? { nil }
    @_disfavoredOverload public var itemVersion: NSFileProviderItemVersion { NSFileProviderItemVersion() }
    @_disfavoredOverload public var userInfo: [AnyHashable: Any]? { nil }
    @_disfavoredOverload public var symlinkTargetPath: String? { nil }
    @_disfavoredOverload public var typeAndCreator: NSFileProviderTypeAndCreator { NSFileProviderTypeAndCreator() }
    @_disfavoredOverload public var contentPolicy: NSFileProviderContentPolicy { .inherited }
}

extension NSFileProviderItemProtocol {
    private var values: any _NSFileProviderItemValues { self }
    public var contentType: UTType? { values.contentType }
    public var typeIdentifier: String? { values.typeIdentifier }
    public var capabilities: NSFileProviderItemCapabilities? { values.capabilities }
    public var fileSystemFlags: NSFileProviderFileSystemFlags? { values.fileSystemFlags }
    public var documentSize: NSNumber?? { values.documentSize }
    public var childItemCount: NSNumber?? { values.childItemCount }
    public var creationDate: Date?? { values.creationDate }
    public var contentModificationDate: Date?? { values.contentModificationDate }
    public var lastUsedDate: Date?? { values.lastUsedDate }
    public var extendedAttributes: [String: Data]? { values.extendedAttributes }
    public var tagData: Data?? { values.tagData }
    public var favoriteRank: NSNumber?? { values.favoriteRank }
    public var isTrashed: Bool? { values.isTrashed }
    public var isUploaded: Bool? { values.isUploaded }
    public var isUploading: Bool? { values.isUploading }
    public var uploadingError: (any Error)?? { values.uploadingError }
    public var isDownloaded: Bool? { values.isDownloaded }
    public var isDownloading: Bool? { values.isDownloading }
    public var downloadingError: (any Error)?? { values.downloadingError }
    public var isMostRecentVersionDownloaded: Bool? { values.isMostRecentVersionDownloaded }
    public var isShared: Bool? { values.isShared }
    public var isSharedByCurrentUser: Bool? { values.isSharedByCurrentUser }
    public var ownerNameComponents: PersonNameComponents?? { values.ownerNameComponents }
    public var mostRecentEditorNameComponents: PersonNameComponents?? { values.mostRecentEditorNameComponents }
    public var versionIdentifier: Data?? { values.versionIdentifier }
    public var itemVersion: NSFileProviderItemVersion? { values.itemVersion }
    public var userInfo: [AnyHashable: Any]?? { values.userInfo }
    public var symlinkTargetPath: String?? { values.symlinkTargetPath }
    public var typeAndCreator: NSFileProviderTypeAndCreator? { values.typeAndCreator }
    public var contentPolicy: NSFileProviderContentPolicy? { values.contentPolicy }
}

public protocol NSFileProviderItemDecorating: NSFileProviderItemProtocol {
    var decorations: [NSFileProviderItemDecorationIdentifier]? { get }
}

// MARK: - Errors

public let NSFileProviderErrorDomain = "NSFileProviderErrorDomain"
public let NSFileProviderErrorItemKey = "NSFileProviderErrorItem"
public let NSFileProviderErrorCollidingItemKey = "NSFileProviderErrorCollidingItem"
public let NSFileProviderErrorNonExistentItemIdentifierKey = "NSFileProviderErrorNonExistentItemIdentifier"

public struct NSFileProviderError: CustomNSError, LocalizedError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case notAuthenticated = -1000,
             filenameCollision = -1001,
             syncAnchorExpired = -1002,
             insufficientQuota = -1003,
             serverUnreachable = -1004,
             noSuchItem = -1005,
             deletionRejected = -1006,
             directoryNotEmpty = -1007,
             providerNotFound = -2001,
             applicationExtensionNotFound = -2014,
             cannotSynchronize = -2005,
             nonEvictableChildren = -2006,
             unsyncedEdits = -2007,
             nonEvictable = -2008,
             excludedFromSync = -2010,
             domainDisabled = -2011,
             providerDomainTemporarilyUnavailable = -2012,
             providerDomainNotFound = -2013,
             localVersionConflictingWithServer = -2015
        public static var pageExpired: Code { .syncAnchorExpired }

        /// Lets `catch NSFileProviderError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NSFileProviderError)?.code == code }
    }
    public static var errorDomain: String { NSFileProviderErrorDomain }
    public static var notAuthenticated: Code { .notAuthenticated }
    public static var filenameCollision: Code { .filenameCollision }
    public static var syncAnchorExpired: Code { .syncAnchorExpired }
    public static var insufficientQuota: Code { .insufficientQuota }
    public static var serverUnreachable: Code { .serverUnreachable }
    public static var noSuchItem: Code { .noSuchItem }
    public static var deletionRejected: Code { .deletionRejected }
    public static var directoryNotEmpty: Code { .directoryNotEmpty }
    public static var providerNotFound: Code { .providerNotFound }
    public static var applicationExtensionNotFound: Code { .applicationExtensionNotFound }
    public static var cannotSynchronize: Code { .cannotSynchronize }
    public static var nonEvictableChildren: Code { .nonEvictableChildren }
    public static var unsyncedEdits: Code { .unsyncedEdits }
    public static var nonEvictable: Code { .nonEvictable }
    public static var excludedFromSync: Code { .excludedFromSync }
    public static var domainDisabled: Code { .domainDisabled }
    public static var providerDomainTemporarilyUnavailable: Code { .providerDomainTemporarilyUnavailable }
    public static var providerDomainNotFound: Code { .providerDomainNotFound }
    public static var localVersionConflictingWithServer: Code { .localVersionConflictingWithServer }
    public static var pageExpired: Code { .pageExpired }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public init(_nsError error: NSError) { self.init(Code(rawValue: error.code) ?? .cannotSynchronize, userInfo: error.userInfo) }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] {
        var info = userInfo
        if info[NSLocalizedDescriptionKey] == nil { info[NSLocalizedDescriptionKey] = text }
        return info
    }
    public var errorDescription: String? { userInfo[NSLocalizedDescriptionKey] as? String ?? text }
    private var text: String {
        switch code {
        case .notAuthenticated: "You aren’t signed in."
        case .filenameCollision: "An item with the same name already exists."
        case .insufficientQuota: "There isn’t enough space for this item."
        case .serverUnreachable: "The server can’t be reached."
        case .noSuchItem: "The file doesn’t exist."
        case .directoryNotEmpty: "The folder isn’t empty."
        default: "The operation couldn’t be completed."
        }
    }
}

extension NSError {
    public class func fileProviderErrorForCollision(with existingItem: NSFileProviderItem) -> NSError {
        NSError(domain: NSFileProviderErrorDomain, code: NSFileProviderError.Code.filenameCollision.rawValue, userInfo: [NSFileProviderErrorItemKey: existingItem])
    }
    public class func fileProviderErrorForNonExistentItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier) -> NSError {
        NSError(domain: NSFileProviderErrorDomain, code: NSFileProviderError.Code.noSuchItem.rawValue, userInfo: [NSFileProviderErrorNonExistentItemIdentifierKey: itemIdentifier.rawValue])
    }
    public class func fileProviderErrorForRejectedDeletion(of updatedVersion: NSFileProviderItem) -> NSError {
        NSError(domain: NSFileProviderErrorDomain, code: NSFileProviderError.Code.deletionRejected.rawValue, userInfo: [NSFileProviderErrorItemKey: updatedVersion])
    }
}

/// What a page answers where only the Files app could do something.
private var isUnsupported: NSError {
    NSError(domain: NSCocoaErrorDomain, code: 3328, userInfo: [NSLocalizedDescriptionKey: "The requested operation couldn’t be completed because the feature isn’t supported."])
}

// MARK: - Lists of items

public protocol NSFileProviderEnumerationObserver: AnyObject {
    var suggestedPageSize: Int { get }
    func didEnumerate(_ updatedItems: [any NSFileProviderItemProtocol])
    func finishEnumerating(upTo nextPage: NSFileProviderPage?)
    func finishEnumeratingWithError(_ error: any Error)
}
extension NSFileProviderEnumerationObserver { public var suggestedPageSize: Int { 200 } }

public protocol NSFileProviderChangeObserver: AnyObject {
    var suggestedBatchSize: Int { get }
    func didUpdate(_ updatedItems: [any NSFileProviderItemProtocol])
    func didDeleteItems(withIdentifiers deletedItemIdentifiers: [NSFileProviderItemIdentifier])
    func finishEnumeratingChanges(upTo anchor: NSFileProviderSyncAnchor, moreComing: Bool)
    func finishEnumeratingWithError(_ error: any Error)
}
extension NSFileProviderChangeObserver { public var suggestedBatchSize: Int { 200 } }

public protocol NSFileProviderEnumerator: AnyObject {
    func invalidate()
    func enumerateItems(for observer: any NSFileProviderEnumerationObserver, startingAt page: NSFileProviderPage)
    func enumerateChanges(for observer: any NSFileProviderChangeObserver, from syncAnchor: NSFileProviderSyncAnchor)
    @preconcurrency func currentSyncAnchor(completionHandler: @escaping @Sendable (NSFileProviderSyncAnchor?) -> Void)
}
extension NSFileProviderEnumerator {
    public func enumerateChanges(for observer: any NSFileProviderChangeObserver, from syncAnchor: NSFileProviderSyncAnchor) {
        observer.finishEnumeratingChanges(upTo: syncAnchor, moreComing: false)
    }
    @preconcurrency public func currentSyncAnchor(completionHandler: @escaping @Sendable (NSFileProviderSyncAnchor?) -> Void) { completionHandler(nil) }
}

public protocol NSFileProviderPendingSetEnumerator: NSFileProviderEnumerator {
    var domainVersion: NSFileProviderDomainVersion? { get }
    var refreshInterval: TimeInterval { get }
    var isMaximumSizeReached: Bool { get }
}

private final class Nothing: NSFileProviderPendingSetEnumerator {
    let domainVersion: NSFileProviderDomainVersion? = nil
    let refreshInterval: TimeInterval = 0
    let isMaximumSizeReached = false
    func invalidate() {}
    func enumerateItems(for observer: any NSFileProviderEnumerationObserver, startingAt page: NSFileProviderPage) { observer.finishEnumerating(upTo: nil) }
}

// MARK: - Domains and their manager

open class NSFileProviderDomainVersion: NSObject, Comparable {
    private let number: Int
    public override init() { number = 0; super.init() }
    private init(number: Int) { self.number = number; super.init() }
    open func next() -> NSFileProviderDomainVersion { NSFileProviderDomainVersion(number: number + 1) }
    public static func < (a: NSFileProviderDomainVersion, b: NSFileProviderDomainVersion) -> Bool { a.number < b.number }
    open override func isEqual(_ object: Any?) -> Bool { (object as? NSFileProviderDomainVersion)?.number == number }
    open override var hash: Int { number }
}

open class NSFileProviderDomain: NSObject, @unchecked Sendable {
    public struct TestingModes: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let alwaysEnabled = TestingModes(rawValue: 1)
        public static let interactive = TestingModes(rawValue: 2)
    }
    public let identifier: NSFileProviderDomainIdentifier
    public let displayName: String
    public let pathRelativeToDocumentStorage: String
    open var supportsSyncingTrash = true
    open var testingModes: TestingModes = []
    open var userEnabled: Bool { true }
    open var isReplicated: Bool { pathRelativeToDocumentStorage.isEmpty }
    open var backingStoreIdentity: Data? { nil }

    public init(identifier: NSFileProviderDomainIdentifier, displayName: String) {
        self.identifier = identifier
        self.displayName = displayName
        pathRelativeToDocumentStorage = ""
        super.init()
    }
    public init(identifier: NSFileProviderDomainIdentifier, displayName: String, pathRelativeToDocumentStorage: String) {
        self.identifier = identifier
        self.displayName = displayName
        self.pathRelativeToDocumentStorage = pathRelativeToDocumentStorage
        super.init()
    }
}

extension Notification.Name {
    public static let fileProviderDomainDidChange = Notification.Name("NSFileProviderDomainDidChange")
    public static let fileProviderMaterializedSetDidChange = Notification.Name("NSFileProviderMaterializedSetDidChange")
    public static let fileProviderPendingSetDidChange = Notification.Name("NSFileProviderPendingSetDidChange")
}

open class NSFileProviderManager: NSObject, @unchecked Sendable {
    public enum DomainRemovalMode: Int, Sendable { case removeAll = 0 }

    private static let one = NSFileProviderManager()
    private nonisolated(unsafe) static var added: [NSFileProviderDomain] = []
    private static func tellChange() { NotificationCenter.default.post(name: .fileProviderDomainDidChange, object: nil) }
    private static func answer(_ completion: @escaping @Sendable ((any Error)?) -> Void, _ error: (any Error)? = nil) {
        DispatchQueue.main.async { completion(error) }
    }

    override init() { super.init() }
    public convenience init?(for domain: NSFileProviderDomain) { self.init() }
    open class var `default`: NSFileProviderManager { one }
    open var providerIdentifier: String { Bundle.main.bundleIdentifier ?? "app" }
    open var documentStorageURL: URL {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("File Provider Storage", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }
    open func temporaryDirectoryURL() throws -> URL { FileManager.default.temporaryDirectory }

    @preconcurrency open class func add(_ domain: NSFileProviderDomain, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        keep(domain)
        answer(completionHandler)
    }
    open class func add(_ domain: NSFileProviderDomain) async throws { keep(domain) }
    @preconcurrency open class func `import`(_ domain: NSFileProviderDomain, fromDirectoryAt url: URL, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { add(domain, completionHandler: completionHandler) }
    open class func `import`(_ domain: NSFileProviderDomain, fromDirectoryAt url: URL) async throws { keep(domain) }
    private static func keep(_ domain: NSFileProviderDomain) {
        added.removeAll { $0.identifier == domain.identifier }
        added.append(domain)
        tellChange()
    }

    @preconcurrency open class func remove(_ domain: NSFileProviderDomain, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { answer(completionHandler, forget(domain)) }
    open class func remove(_ domain: NSFileProviderDomain) async throws { if let error = forget(domain) { throw error } }
    @preconcurrency open class func remove(_ domain: NSFileProviderDomain, mode: DomainRemovalMode, completionHandler: @escaping @Sendable (URL?, (any Error)?) -> Void) {
        let error = forget(domain)
        DispatchQueue.main.async { completionHandler(nil, error) }
    }
    @discardableResult
    open class func remove(_ domain: NSFileProviderDomain, mode: DomainRemovalMode) async throws -> URL? {
        if let error = forget(domain) { throw error }
        return nil
    }
    private static func forget(_ domain: NSFileProviderDomain) -> (any Error)? {
        guard added.contains(where: { $0.identifier == domain.identifier }) else { return NSFileProviderError(.providerDomainNotFound) }
        added.removeAll { $0.identifier == domain.identifier }
        tellChange()
        return nil
    }
    @preconcurrency open class func removeAllDomains(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        added = []
        tellChange()
        answer(completionHandler)
    }
    open class func removeAllDomains() async throws {
        added = []
        tellChange()
    }

    @preconcurrency open class func getDomainsWithCompletionHandler(_ completionHandler: @escaping @Sendable ([NSFileProviderDomain], (any Error)?) -> Void) {
        let domains = added
        DispatchQueue.main.async { completionHandler(domains, nil) }
    }
    open class func domains() async throws -> [NSFileProviderDomain] { added }

    @preconcurrency open class func getIdentifierForUserVisibleFile(at url: URL, completionHandler: @escaping @Sendable (NSFileProviderItemIdentifier?, NSFileProviderDomainIdentifier?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, nil, NSFileProviderError(.noSuchItem)) }
    }
    open class func identifierForUserVisibleFile(at url: URL) async throws -> (NSFileProviderItemIdentifier, NSFileProviderDomainIdentifier) { throw NSFileProviderError(.noSuchItem) }
    @preconcurrency open func getUserVisibleURL(for itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (URL?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, NSFileProviderError(.noSuchItem)) }
    }
    @discardableResult
    open func getUserVisibleURL(for itemIdentifier: NSFileProviderItemIdentifier) async throws -> URL { throw NSFileProviderError(.noSuchItem) }

    open class func placeholderURL(for url: URL) -> URL { url.deletingLastPathComponent().appendingPathComponent("." + url.lastPathComponent + ".icloud") }
    /// Without the Files app there is nobody to show a placeholder to.
    open class func writePlaceholder(at placeholderURL: URL, withMetadata metadata: NSFileProviderItem) throws {}

    // Nothing shows the app's items, so there is nothing to tell, and no error.
    @preconcurrency open func signalEnumerator(for containerItemIdentifier: NSFileProviderItemIdentifier, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completion) }
    open func signalEnumerator(for containerItemIdentifier: NSFileProviderItemIdentifier) async throws {}
    @preconcurrency open func signalErrorResolved(_ error: any Error, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completionHandler) }
    open func signalErrorResolved(_ error: any Error) async throws {}
    @preconcurrency open func evictItem(identifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completionHandler) }
    open func evictItem(identifier itemIdentifier: NSFileProviderItemIdentifier) async throws {}
    @preconcurrency open func reimportItems(below itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completionHandler) }
    open func reimportItems(below itemIdentifier: NSFileProviderItemIdentifier) async throws {}
    @preconcurrency open func waitForChanges(below itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completionHandler) }
    open func waitForChanges(below itemIdentifier: NSFileProviderItemIdentifier) async throws {}
    @preconcurrency open func waitForStabilization(completionHandler: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completionHandler) }
    open func waitForStabilization() async throws {}
    @preconcurrency open func requestDownloadForItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, requestedRange: NSRange? = nil, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        Self.answer(completionHandler, NSFileProviderError(.noSuchItem))
    }
    open func requestDownloadForItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, requestedRange: NSRange? = nil) async throws { throw NSFileProviderError(.noSuchItem) }
    @preconcurrency open func requestModification(
        of fields: NSFileProviderItemFields, forItemWithIdentifier itemIdentifier: NSFileProviderItemIdentifier,
        options: NSFileProviderModifyItemOptions = [], completionHandler: @escaping @Sendable ((any Error)?) -> Void
    ) { Self.answer(completionHandler, NSFileProviderError(.noSuchItem)) }
    @preconcurrency open func register(_ task: URLSessionTask, forItemWithIdentifier identifier: NSFileProviderItemIdentifier, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) { Self.answer(completion) }
    open func enumeratorForMaterializedItems() -> any NSFileProviderEnumerator { Nothing() }
    open func enumeratorForPendingItems() -> any NSFileProviderPendingSetEnumerator { Nothing() }
    open func globalProgress(for kind: Progress.FileOperationKind) -> Progress { Progress(totalUnitCount: 0) }
}

// MARK: - The app's extension, which a page never starts

open class NSFileProviderRequest: NSObject {
    open var isSystemRequest: Bool { false }
    open var isFileViewerRequest: Bool { false }
    open var domainVersion: NSFileProviderDomainVersion? { nil }
    public override init() { super.init() }
}

public protocol NSFileProviderEnumerating: AnyObject {
    func enumerator(for containerItemIdentifier: NSFileProviderItemIdentifier, request: NSFileProviderRequest) throws -> any NSFileProviderEnumerator
}

public protocol NSFileProviderReplicatedExtension: NSFileProviderEnumerating {
    init(domain: NSFileProviderDomain)
    func invalidate()
    func item(for identifier: NSFileProviderItemIdentifier, request: NSFileProviderRequest, completionHandler: @escaping (NSFileProviderItem?, (any Error)?) -> Void) -> Progress
    func fetchContents(for itemIdentifier: NSFileProviderItemIdentifier, version requestedVersion: NSFileProviderItemVersion?, request: NSFileProviderRequest, completionHandler: @escaping (URL?, NSFileProviderItem?, (any Error)?) -> Void) -> Progress
    func createItem(basedOn itemTemplate: NSFileProviderItem, fields: NSFileProviderItemFields, contents url: URL?, options: NSFileProviderCreateItemOptions, request: NSFileProviderRequest, completionHandler: @escaping (NSFileProviderItem?, NSFileProviderItemFields, Bool, (any Error)?) -> Void) -> Progress
    func modifyItem(_ item: NSFileProviderItem, baseVersion version: NSFileProviderItemVersion, changedFields: NSFileProviderItemFields, contents newContents: URL?, options: NSFileProviderModifyItemOptions, request: NSFileProviderRequest, completionHandler: @escaping (NSFileProviderItem?, NSFileProviderItemFields, Bool, (any Error)?) -> Void) -> Progress
    func deleteItem(identifier: NSFileProviderItemIdentifier, baseVersion version: NSFileProviderItemVersion, options: NSFileProviderDeleteItemOptions, request: NSFileProviderRequest, completionHandler: @escaping ((any Error)?) -> Void) -> Progress
    @preconcurrency func importDidFinish(completionHandler: @escaping @Sendable () -> Void)
    @preconcurrency func materializedItemsDidChange(completionHandler: @escaping @Sendable () -> Void)
    @preconcurrency func pendingItemsDidChange(completionHandler: @escaping @Sendable () -> Void)
}
extension NSFileProviderReplicatedExtension {
    @preconcurrency public func importDidFinish(completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    @preconcurrency public func materializedItemsDidChange(completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    @preconcurrency public func pendingItemsDidChange(completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
}

public protocol NSFileProviderThumbnailing: AnyObject {
    func fetchThumbnails(for itemIdentifiers: [NSFileProviderItemIdentifier], requestedSize size: CGSize, perThumbnailCompletionHandler: @escaping (NSFileProviderItemIdentifier, Data?, (any Error)?) -> Void, completionHandler: @escaping ((any Error)?) -> Void) -> Progress
}
public protocol NSFileProviderCustomAction: AnyObject {
    func performAction(identifier actionIdentifier: NSFileProviderExtensionActionIdentifier, onItemsWithIdentifiers itemIdentifiers: [NSFileProviderItemIdentifier], completionHandler: @escaping ((any Error)?) -> Void) -> Progress
}
public protocol NSFileProviderIncrementalContentFetching: AnyObject {
    func fetchContents(for itemIdentifier: NSFileProviderItemIdentifier, version requestedVersion: NSFileProviderItemVersion?, usingExistingContentsAt existingContents: URL, existingVersion: NSFileProviderItemVersion, request: NSFileProviderRequest, completionHandler: @escaping (URL?, NSFileProviderItem?, (any Error)?) -> Void) -> Progress
}
public protocol NSFileProviderDomainState: AnyObject {
    var domainVersion: NSFileProviderDomainVersion { get }
    var userInfo: [AnyHashable: Any] { get }
}

/// The older kind of extension, which an app subclasses.
open class NSFileProviderExtension: NSObject {
    public override init() { super.init() }
    open var domain: NSFileProviderDomain? { nil }
    open var providerIdentifier: String { NSFileProviderManager.default.providerIdentifier }
    open var documentStorageURL: URL { NSFileProviderManager.default.documentStorageURL }
    open class func placeholderURL(for url: URL) -> URL { NSFileProviderManager.placeholderURL(for: url) }
    open class func writePlaceholder(at placeholderURL: URL, withMetadata metadata: [URLResourceKey: Any]) throws {}

    open func item(for identifier: NSFileProviderItemIdentifier) throws -> NSFileProviderItem { throw NSFileProviderError(.noSuchItem) }
    open func urlForItem(withPersistentIdentifier identifier: NSFileProviderItemIdentifier) -> URL? { nil }
    open func persistentIdentifierForItem(at url: URL) -> NSFileProviderItemIdentifier? { nil }
    open func enumerator(for containerItemIdentifier: NSFileProviderItemIdentifier) throws -> any NSFileProviderEnumerator { throw isUnsupported }
    @preconcurrency open func providePlaceholder(at url: URL, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(isUnsupported) }
    @preconcurrency open func startProvidingItem(at url: URL, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(isUnsupported) }
    open func stopProvidingItem(at url: URL) {}
    open func itemChanged(at url: URL) {}

    @preconcurrency open func createDirectory(withName directoryName: String, inParentItemIdentifier parentItemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func deleteItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(isUnsupported) }
    @preconcurrency open func importDocument(at fileURL: URL, toParentItemIdentifier parentItemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func renameItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, toName itemName: String, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func reparentItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, toParentItemWithIdentifier parentItemIdentifier: NSFileProviderItemIdentifier, newName: String?, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func trashItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func untrashItem(withIdentifier itemIdentifier: NSFileProviderItemIdentifier, toParentItemIdentifier parentItemIdentifier: NSFileProviderItemIdentifier?, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func setLastUsedDate(_ lastUsedDate: Date?, forItemIdentifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func setTagData(_ tagData: Data?, forItemIdentifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @preconcurrency open func setFavoriteRank(_ favoriteRank: NSNumber?, forItemIdentifier itemIdentifier: NSFileProviderItemIdentifier, completionHandler: @escaping @Sendable (NSFileProviderItem?, (any Error)?) -> Void) { completionHandler(nil, isUnsupported) }
    @discardableResult
    @preconcurrency open func fetchThumbnails(for itemIdentifiers: [NSFileProviderItemIdentifier], requestedSize size: CGSize, perThumbnailCompletionHandler: @escaping (NSFileProviderItemIdentifier, Data?, (any Error)?) -> Void, completionHandler: @escaping @Sendable ((any Error)?) -> Void) -> Progress {
        completionHandler(isUnsupported)
        return Progress(totalUnitCount: 0)
    }
}
