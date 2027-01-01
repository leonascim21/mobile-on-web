// A browser stand-in for Apple's ClassKit. Contexts and activities work and are kept until the page is closed, but no
// school hears of them: Schoolwork hands nothing out and gets no progress.
import CoreData
@_exported import CoreGraphics
@_exported import Foundation

open class CLSObject: NSObject {
    public let dateCreated = Date()
    open fileprivate(set) var dateLastModified = Date()
    override init() { super.init() }
}

// MARK: - Contexts

public enum CLSContextType: Int, Sendable {
    case none = 0, app, chapter, section, level, page, task, challenge, quiz, exercise, lesson, book, game, document, audio, video, course, custom
}

public struct CLSContextTopic: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let math = CLSContextTopic(rawValue: "math")
    public static let science = CLSContextTopic(rawValue: "science")
    public static let literacyAndWriting = CLSContextTopic(rawValue: "literacyAndWriting")
    public static let worldLanguage = CLSContextTopic(rawValue: "worldLanguage")
    public static let socialScience = CLSContextTopic(rawValue: "socialScience")
    public static let computerScienceAndEngineering = CLSContextTopic(rawValue: "computerScienceAndEngineering")
    public static let artsAndMusic = CLSContextTopic(rawValue: "artsAndMusic")
    public static let healthAndFitness = CLSContextTopic(rawValue: "healthAndFitness")
}

public struct CLSPredicateKeyPath: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let dateCreated = CLSPredicateKeyPath("dateCreated")
    public static let identifier = CLSPredicateKeyPath("identifier")
    public static let title = CLSPredicateKeyPath("title")
    public static let universalLinkURL = CLSPredicateKeyPath("universalLinkURL")
    public static let topic = CLSPredicateKeyPath("topic")
    public static let parent = CLSPredicateKeyPath("parent")
}

open class CLSProgressReportingCapability: CLSObject, @unchecked Sendable {
    public enum Kind: Int, Sendable { case duration = 0, percent, binary, quantity, score }
    public let kind: Kind
    public let details: String?
    public init(kind: Kind, details: String?) {
        self.kind = kind
        self.details = details
        super.init()
    }
}

open class CLSContext: CLSObject, @unchecked Sendable {
    public let identifier: String
    open private(set) var type: CLSContextType
    open var title: String
    open var summary: String?
    open var customTypeName: String?
    open var displayOrder = 0
    open var topic: CLSContextTopic?
    open var universalLinkURL: URL?
    open var thumbnail: CGImage?
    open var isAssignable = true
    open var suggestedAge = NSRange(location: 0, length: 0)
    open var suggestedCompletionTime = NSRange(location: 0, length: 0)
    open private(set) weak var parent: CLSContext?
    open private(set) var currentActivity: CLSActivity?
    open private(set) var navigationChildContexts: [CLSContext] = []
    open private(set) var progressReportingCapabilities: Set<CLSProgressReportingCapability> = []
    fileprivate var children: [CLSContext] = []

    public init(type: CLSContextType, identifier: String, title: String) {
        self.type = type
        self.identifier = identifier
        self.title = title
        super.init()
    }
    open var identifierPath: [String] { (parent?.identifierPath ?? []) + [identifier] }
    open func setType(_ type: CLSContextType) { self.type = type }

    open var isActive: Bool { CLSDataStore.shared.activeContext === self }
    open func becomeActive() { CLSDataStore.shared.activeContext = self }
    open func resignActive() {
        if isActive { CLSDataStore.shared.activeContext = nil }
    }

    open func addChildContext(_ child: CLSContext) {
        child.removeFromParent()
        child.parent = self
        children.append(child)
    }
    open func removeFromParent() {
        parent?.children.removeAll { $0 === self }
        parent = nil
    }
    open func addNavigationChildContext(_ child: CLSContext) {
        if !navigationChildContexts.contains(where: { $0 === child }) { navigationChildContexts.append(child) }
    }
    open func removeNavigationChildContext(_ child: CLSContext) { navigationChildContexts.removeAll { $0 === child } }

    /// The context below this one that the path leads to. The app's delegate can make the ones that are missing.
    fileprivate func find(_ path: [String]) -> CLSContext? {
        var context = self
        for identifier in path {
            if let child = context.children.first(where: { $0.identifier == identifier }) {
                context = child
                continue
            }
            // The path that the app is told leaves out the app's own context, which every path begins with.
            guard let made = CLSDataStore.shared.delegate?.createContext(
                forIdentifier: identifier, parentContext: context, parentIdentifierPath: Array(context.identifierPath.dropFirst())
            ) else { return nil }
            if made.parent == nil { context.addChildContext(made) }
            context = made
        }
        return context
    }
    @preconcurrency open func descendant(matchingIdentifierPath identifierPath: [String], completion: @escaping @Sendable (CLSContext?, (any Error)?) -> Void) {
        DispatchQueue.main.async {
            let found = self.find(identifierPath)
            completion(found, found == nil ? CLSError(.invalidArgument) : nil)
        }
    }
    open func descendant(matchingIdentifierPath identifierPath: [String]) async throws -> CLSContext {
        guard let found = find(identifierPath) else { throw CLSError(.invalidArgument) }
        return found
    }

    open func createNewActivity() -> CLSActivity {
        let activity = CLSActivity()
        currentActivity = activity
        return activity
    }
    open func addProgressReportingCapabilities(_ capabilities: Set<CLSProgressReportingCapability>) { progressReportingCapabilities.formUnion(capabilities) }
    open func resetProgressReportingCapabilities() { progressReportingCapabilities = [] }
}

public protocol CLSContextProvider {
    @preconcurrency func updateDescendants(of context: CLSContext, completion: @escaping @Sendable ((any Error)?) -> Void)
}

// MARK: - Activities

open class CLSActivity: CLSObject, @unchecked Sendable {
    open var progress = 0.0
    open var primaryActivityItem: CLSActivityItem?
    open private(set) var additionalActivityItems: [CLSActivityItem] = []
    open private(set) var isStarted = false
    private var before: TimeInterval = 0
    private var began = Date()
    open var duration: TimeInterval { before + (isStarted ? Date().timeIntervalSince(began) : 0) }

    open func start() {
        guard !isStarted else { return }
        isStarted = true
        began = Date()
        CLSDataStore.shared.runningActivity = self
    }
    open func stop() {
        before = duration
        isStarted = false
        if CLSDataStore.shared.runningActivity === self { CLSDataStore.shared.runningActivity = nil }
    }
    open func addProgressRange(fromStart start: Double, toEnd end: Double) { progress = min(1, progress + max(0, end - start)) }
    open func addAdditionalActivityItem(_ activityItem: CLSActivityItem) { additionalActivityItems.append(activityItem) }
    open func removeAllActivityItems() {
        primaryActivityItem = nil
        additionalActivityItems = []
    }
}

open class CLSActivityItem: CLSObject, @unchecked Sendable {
    public let identifier: String
    open var title: String
    init(_ identifier: String, _ title: String) {
        self.identifier = identifier
        self.title = title
        super.init()
    }
}

public enum CLSBinaryValueType: Int, Sendable { case trueFalse = 0, passFail, yesNo, correctIncorrect }

open class CLSBinaryItem: CLSActivityItem, @unchecked Sendable {
    public let valueType: CLSBinaryValueType
    open var value = false
    public init(identifier: String, title: String, type valueType: CLSBinaryValueType) {
        self.valueType = valueType
        super.init(identifier, title)
    }
}
open class CLSQuantityItem: CLSActivityItem, @unchecked Sendable {
    open var quantity = 0.0
    public init(identifier: String, title: String) { super.init(identifier, title) }
}
open class CLSScoreItem: CLSActivityItem, @unchecked Sendable {
    open var score: Double
    open var maxScore: Double
    public init(identifier: String, title: String, score: Double, maxScore: Double) {
        self.score = score
        self.maxScore = maxScore
        super.init(identifier, title)
    }
}

// MARK: - The store

@preconcurrency
public protocol CLSDataStoreDelegate: AnyObject {
    func createContext(forIdentifier identifier: String, parentContext: CLSContext, parentIdentifierPath: [String]) -> CLSContext?
}

open class CLSDataStore: NSObject, @unchecked Sendable {
    private static let one = CLSDataStore()
    open class var shared: CLSDataStore { one }
    public let mainAppContext = CLSContext(type: .app, identifier: Bundle.main.bundleIdentifier ?? "app", title: "")
    open fileprivate(set) var activeContext: CLSContext?
    open fileprivate(set) var runningActivity: CLSActivity?
    open weak var delegate: (any CLSDataStoreDelegate)?
    override init() { super.init() }

    @preconcurrency open func save(completion: (@Sendable ((any Error)?) -> Void)? = nil) {
        guard let completion else { return }
        DispatchQueue.main.async { completion(nil) }
    }
    open func save() async throws {}
    open func remove(_ context: CLSContext) {
        context.resignActive()
        context.removeFromParent()
    }
    open func completeAllAssignedActivities(matching contextPath: [String]) {}

    private var all: [CLSContext] {
        var found: [CLSContext] = [], next = mainAppContext.children
        while !next.isEmpty {
            found += next
            next = next.flatMap(\.children)
        }
        return found
    }
    private func matches(_ context: CLSContext, _ predicate: NSPredicate) -> Bool {
        var values: [String: Any] = ["identifier": context.identifier, "title": context.title, "dateCreated": context.dateCreated]
        values["topic"] = context.topic?.rawValue
        values["universalLinkURL"] = context.universalLinkURL
        return predicate.evaluate(with: values)
    }
    open func contexts(matching predicate: NSPredicate) async throws -> [CLSContext] { all.filter { matches($0, predicate) } }
    @preconcurrency open func contexts(matching predicate: NSPredicate, completion: @escaping @Sendable ([CLSContext], (any Error)?) -> Void) {
        let found = all.filter { matches($0, predicate) }
        DispatchQueue.main.async { completion(found, nil) }
    }
    /// Every context on the way to the last one of the path, which can begin with the app itself.
    private func onTheWay(_ given: [String]) -> [CLSContext] {
        let path = given.first == mainAppContext.identifier ? Array(given.dropFirst()) : given
        return path.indices.compactMap { mainAppContext.find(Array(path[...$0])) }
    }
    open func contexts(matchingIdentifierPath identifierPath: [String]) async throws -> [CLSContext] { onTheWay(identifierPath) }
    @preconcurrency open func contexts(matchingIdentifierPath identifierPath: [String], completion: @escaping @Sendable ([CLSContext], (any Error)?) -> Void) {
        DispatchQueue.main.async { completion(self.onTheWay(identifierPath), nil) }
    }

    @preconcurrency open func fetchActivity(for url: URL, completion: @escaping @Sendable (CLSActivity?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completion(nil, CLSError(.classKitUnavailable)) }
    }
    open func fetchActivity(for url: URL) async throws -> CLSActivity { throw CLSError(.classKitUnavailable) }
    @preconcurrency open func checkIsAssignedDocument(_ documentURL: URL, completion: @escaping @Sendable (Bool, (any Error)?) -> Void) {
        DispatchQueue.main.async { completion(false, nil) }
    }
    open func isAssignedDocument(_ documentURL: URL) async throws -> Bool { false }
}

// MARK: - Errors

public struct CLSErrorUserInfoKey: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let objectKey = CLSErrorUserInfoKey("CLSErrorObjectKey")
    public static let underlyingErrorsKey = CLSErrorUserInfoKey("CLSErrorUnderlyingErrorsKey")
    public static let successfulObjectsKey = CLSErrorUserInfoKey("CLSErrorSuccessfulObjectsKey")
}

public let CLSErrorCodeDomain = CLSError.errorDomain

public struct CLSError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case none = 0, classKitUnavailable = 1, invalidArgument = 2, invalidModification = 3, authorizationDenied = 4
        case databaseInaccessible = 5, limits = 6, invalidCreate = 7, invalidUpdate = 8, partialFailure = 9
        case invalidAccountCredentials = 10

        /// Lets `catch CLSError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? CLSError)?.code == code }
    }
    public static var errorDomain: String { "CLSErrorCodeDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: CLSError, b: CLSError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var none: Code { .none }
    public static var classKitUnavailable: Code { .classKitUnavailable }
    public static var invalidArgument: Code { .invalidArgument }
    public static var invalidModification: Code { .invalidModification }
    public static var authorizationDenied: Code { .authorizationDenied }
    public static var databaseInaccessible: Code { .databaseInaccessible }
    public static var limits: Code { .limits }
    public static var invalidCreate: Code { .invalidCreate }
    public static var invalidUpdate: Code { .invalidUpdate }
    public static var partialFailure: Code { .partialFailure }
    public static var invalidAccountCredentials: Code { .invalidAccountCredentials }
}
