// The browser's version of CocoaLumberjack, which is in Objective-C: messages go to the browser's console.
// No log files are written.
import UIKit

public struct DDLogFlag: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public init(_ logLevel: DDLogLevel) { self.init(rawValue: logLevel.rawValue) }
    public static let error = Self(rawValue: 1), warning = Self(rawValue: 2), info = Self(rawValue: 4), debug = Self(rawValue: 8), verbose = Self(rawValue: 16)

    public static func from(_ logLevel: DDLogLevel) -> DDLogFlag { DDLogFlag(logLevel) }
    public func toLogLevel() -> DDLogLevel {
        if let level = DDLogLevel(rawValue: rawValue) { return level }
        return contains(.verbose) ? .verbose : contains(.debug) ? .debug : contains(.info) ? .info : contains(.warning) ? .warning : contains(.error) ? .error : .off
    }
}

public enum DDLogLevel: UInt, Sendable { case off = 0, error = 1, warning = 3, info = 7, debug = 15, verbose = 31, all = 0xFFFF_FFFF }

public struct DDLogMessageOptions: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let copyFile = Self(rawValue: 1), copyFunction = Self(rawValue: 2), dontCopyMessage = Self(rawValue: 4)
}

public struct DDLoggerName: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let os = Self("cocoa.lumberjack.osLogger"), file = Self("cocoa.lumberjack.fileLogger"), tty = Self("cocoa.lumberjack.ttyLogger"), asl = Self("cocoa.lumberjack.aslLogger")
}

open class DDLogMessage: NSObject, _SelfCopying, @unchecked Sendable {
    public let message: String, messageFormat: String
    public let level: DDLogLevel, flag: DDLogFlag, context: Int
    public let file: String, function: String?, line: UInt
    public let representedObject: Any?
    public let options: DDLogMessageOptions
    public let timestamp: Date
    open var tag: Any? { representedObject }
    open var fileName: String { ((file as NSString).lastPathComponent as NSString).deletingPathExtension }
    open var threadID: String { "1" }
    open var threadName: String? { "main" }
    open var queueLabel: String { "com.apple.main-thread" }

    public init(format messageFormat: String, formatted message: String, level: DDLogLevel, flag: DDLogFlag, context: Int, file: String, function: String?, line: UInt, tag: Any?, options: DDLogMessageOptions, timestamp: Date?) {
        (self.message, self.messageFormat) = (message, messageFormat)
        (self.level, self.flag, self.context) = (level, flag, context)
        (self.file, self.function, self.line) = (file, function, line)
        representedObject = tag
        self.options = options
        self.timestamp = timestamp ?? Date()
    }

    public convenience init(message: String, level: DDLogLevel, flag: DDLogFlag, context: Int, file: String, function: String?, line: UInt, tag: Any?, options: DDLogMessageOptions, timestamp: Date?) {
        self.init(format: message, formatted: message, level: level, flag: flag, context: context, file: file, function: function, line: line, tag: tag, options: options, timestamp: timestamp)
    }

    public convenience init(_ format: DDLogMessageFormat, level: DDLogLevel, flag: DDLogFlag, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, timestamp: Date? = nil) {
        self.init(message: format.formatted, level: level, flag: flag, context: context, file: "\(file)", function: "\(function)", line: line, tag: tag, options: .dontCopyMessage, timestamp: timestamp)
    }
}

// MARK: Who gets them

public protocol DDLogFormatter: NSObjectProtocol {
    func format(message logMessage: DDLogMessage) -> String?
    func didAdd(to logger: any DDLogger)
    func didAdd(to logger: any DDLogger, in queue: DispatchQueue)
    func willRemove(from logger: any DDLogger)
}

extension DDLogFormatter {
    public func didAdd(to logger: any DDLogger) {}
    public func didAdd(to logger: any DDLogger, in queue: DispatchQueue) {}
    public func willRemove(from logger: any DDLogger) {}
}

public protocol DDLogger: NSObjectProtocol {
    func log(message logMessage: DDLogMessage)
    var logFormatter: (any DDLogFormatter)? { get set }
    func didAdd()
    func didAdd(in queue: DispatchQueue)
    func willRemove()
    func flush()
    var loggerQueue: DispatchQueue { get }
    var loggerName: DDLoggerName { get }
}

extension DDLogger {
    public func didAdd() {}
    public func didAdd(in queue: DispatchQueue) {}
    public func willRemove() {}
    public func flush() {}
    public var loggerQueue: DispatchQueue { .main }
    public var loggerName: DDLoggerName { DDLoggerName("\(type(of: self))") }
}

open class DDLoggerInformation: NSObject {
    public let logger: any DDLogger, level: DDLogLevel
    public init(logger: any DDLogger, andLevel level: DDLogLevel) { (self.logger, self.level) = (logger, level) }
}

open class DDLog: NSObject, @unchecked Sendable {
    public static let sharedInstance = DDLog()
    open class var loggingQueue: DispatchQueue { .main }
    private var loggers: [DDLoggerInformation] = []

    open var allLoggers: [any DDLogger] { loggers.map(\.logger) }
    open var allLoggersWithLevel: [DDLoggerInformation] { loggers }
    open func add(_ logger: any DDLogger) { add(logger, with: .all) }
    open func add(_ logger: any DDLogger, with level: DDLogLevel) {
        guard !loggers.contains(where: { $0.logger === logger && $0.level == level }) else { return }
        loggers.append(DDLoggerInformation(logger: logger, andLevel: level))
        logger.didAdd()
        logger.didAdd(in: logger.loggerQueue)
    }
    open func remove(_ logger: any DDLogger) {
        for one in loggers where one.logger === logger { one.logger.willRemove() }
        loggers.removeAll { $0.logger === logger }
    }
    open func removeAllLoggers() {
        for one in loggers { one.logger.willRemove() }
        loggers = []
    }
    open func flushLog() { for one in loggers { one.logger.flush() } }
    open func log(asynchronous: Bool, message logMessage: DDLogMessage) {
        for one in loggers where one.level.rawValue & logMessage.flag.rawValue != 0 { one.logger.log(message: logMessage) }
    }

    open class var allLoggers: [any DDLogger] { sharedInstance.allLoggers }
    open class var allLoggersWithLevel: [DDLoggerInformation] { sharedInstance.allLoggersWithLevel }
    open class func add(_ logger: any DDLogger) { sharedInstance.add(logger) }
    open class func add(_ logger: any DDLogger, with level: DDLogLevel) { sharedInstance.add(logger, with: level) }
    open class func remove(_ logger: any DDLogger) { sharedInstance.remove(logger) }
    open class func removeAllLoggers() { sharedInstance.removeAllLoggers() }
    open class func flushLog() { sharedInstance.flushLog() }
    open class func log(asynchronous: Bool, message logMessage: DDLogMessage) { sharedInstance.log(asynchronous: asynchronous, message: logMessage) }
}

// MARK: Loggers

open class DDAbstractLogger: NSObject, DDLogger, @unchecked Sendable {
    open var logFormatter: (any DDLogFormatter)? {
        didSet {
            oldValue?.willRemove(from: self)
            logFormatter?.didAdd(to: self)
        }
    }
    open var loggerQueue = DispatchQueue.main
    open var isOnGlobalLoggingQueue: Bool { false }
    open var isOnInternalLoggerQueue: Bool { true }
    open var loggerName: DDLoggerName { DDLoggerName("\(type(of: self))") }
    open func log(message logMessage: DDLogMessage) {}
    open func didAdd() {}
    open func didAdd(in queue: DispatchQueue) {}
    open func willRemove() {}
    open func flush() {}

    /// A formatter that gives nothing leaves the message out.
    func write(_ message: DDLogMessage) {
        if let logFormatter {
            if let text = logFormatter.format(message: message) { print(text) }
        } else {
            print(message.message)
        }
    }
}

open class DDOSLogger: DDAbstractLogger, @unchecked Sendable {
    public static let sharedInstance = DDOSLogger()
    public convenience init(subsystem: String?, category: String?) { self.init() }
    open override var loggerName: DDLoggerName { .os }
    open override func log(message logMessage: DDLogMessage) { write(logMessage) }
}

open class DDASLLogger: DDAbstractLogger, @unchecked Sendable {
    public static let sharedInstance = DDASLLogger()
    open override var loggerName: DDLoggerName { .asl }
    open override func log(message logMessage: DDLogMessage) { write(logMessage) }
}

open class DDTTYLogger: DDAbstractLogger, @unchecked Sendable {
    /// Optional in new versions and not in old ones: apps write both.
    public static let sharedInstance: DDTTYLogger! = DDTTYLogger()
    /// The console has one colour.
    open var colorsEnabled = false
    open var automaticallyAppendNewlineForCustomFormatters = true
    open override var loggerName: DDLoggerName { .tty }
    open override func log(message logMessage: DDLogMessage) { write(logMessage) }
    open func setForegroundColor(_ txtColor: UIColor?, backgroundColor bgColor: UIColor?, for mask: DDLogFlag) {}
    open func setForegroundColor(_ txtColor: UIColor?, backgroundColor bgColor: UIColor?, for mask: DDLogFlag, context ctxt: Int) {}
    open func clearColors(for mask: DDLogFlag) {}
    open func clearAllColors() {}
}
