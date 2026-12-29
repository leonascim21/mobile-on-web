// A browser stand-in for Firebase Cloud Messaging. No message ever comes to a demo, so there is no token for one either.
@_exported import FirebaseCore

public let MessagingErrorDomain = "com.google.fcm"

public struct MessagingError: Error, Equatable, Sendable {
    public enum Code: Int, Sendable {
        case unknown = 0, authentication, noAccess, timeout, network, operationInProgress
        case invalidRequest = 7, invalidTopicName
    }
    public let code: Code
    public init(_ code: Code) { self.code = code }
}

public enum MessagingMessageStatus: Int, Sendable { case unknown, new }
public enum MessagingAPNSTokenType: Int, Sendable { case unknown, sandbox, prod }

public final class MessagingMessageInfo: NSObject {
    public let status = MessagingMessageStatus.unknown
}

public protocol MessagingDelegate: AnyObject {
    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?)
}

extension MessagingDelegate {
    public func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {}
}

public final class Messaging: NSObject, @unchecked Sendable {
    private static let one = Messaging()
    public class func messaging() -> Messaging { one }
    public class func serviceExtension() -> Messaging { one }

    public weak var delegate: (any MessagingDelegate)?
    public var apnsToken: Data?
    public var isAutoInitEnabled = true
    public var fcmToken: String? { nil }
    public func setAPNSToken(_ apnsToken: Data, type: MessagingAPNSTokenType) { self.apnsToken = apnsToken }

    private var offline: MessagingError { MessagingError(.network) }
    private func fail(_ completion: ((any Error)?) -> Void) { completion(offline) }

    public func token(completion: @escaping (String?, (any Error)?) -> Void) { completion(nil, offline) }
    public func token() async throws -> String { throw offline }
    public func deleteToken(completion: @escaping ((any Error)?) -> Void) { fail(completion) }
    public func deleteToken() async throws { throw offline }
    public func retrieveFCMToken(forSenderID senderID: String, completion: @escaping (String?, (any Error)?) -> Void) { completion(nil, offline) }
    public func retrieveFCMToken(forSenderID senderID: String) async throws -> String { throw offline }
    public func deleteFCMToken(forSenderID senderID: String, completion: @escaping ((any Error)?) -> Void) { fail(completion) }
    public func deleteFCMToken(forSenderID senderID: String) async throws { throw offline }
    public func subscribe(toTopic topic: String) {}
    public func subscribe(toTopic topic: String, completion: (((any Error)?) -> Void)?) { completion.map(fail) }
    public func subscribe(toTopic topic: String) async throws { throw offline }
    public func unsubscribe(fromTopic topic: String) {}
    public func unsubscribe(fromTopic topic: String, completion: (((any Error)?) -> Void)?) { completion.map(fail) }
    public func unsubscribe(fromTopic topic: String) async throws { throw offline }
    @discardableResult public func appDidReceiveMessage(_ message: [AnyHashable: Any]) -> MessagingMessageInfo { MessagingMessageInfo() }
    public func deleteData(completion: @escaping ((any Error)?) -> Void) { fail(completion) }
    public func deleteData() async throws { throw offline }
}

extension Notification.Name {
    public static let MessagingRegistrationTokenRefreshed = Notification.Name("com.firebase.messaging.notif.fcm-token-refreshed")
}
