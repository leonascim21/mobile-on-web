// The part of the library that is in Swift itself.
import Foundation

public let DDDefaultLogLevel = DDLogLevel.all
nonisolated(unsafe) public var dynamicLogLevel = DDLogLevel.all
nonisolated(unsafe) public var asyncLoggingEnabled = true
public func resetDynamicLogLevel() { dynamicLogLevel = .all }
public var defaultDebugLevel: DDLogLevel { get { dynamicLogLevel } set { dynamicLogLevel = newValue } }
public func resetDefaultDebugLevel() { resetDynamicLogLevel() }

public struct DDLogMessageFormat: ExpressibleByStringInterpolation {
    public struct StringInterpolation: StringInterpolationProtocol {
        var text = ""
        public init(literalCapacity: Int, interpolationCount: Int) {}
        public mutating func appendLiteral(_ literal: String) { text += literal }
        public mutating func appendInterpolation<Text: StringProtocol>(_ string: Text) { text += string }
        /// The library writes them as numbers.
        public mutating func appendInterpolation(_ bool: Bool) { text += bool ? "1" : "0" }
        public mutating func appendInterpolation(_ any: Any) { text += String(describing: any) }
    }

    let formatted: String
    public init(stringLiteral value: String) { formatted = value }
    public init(stringInterpolation: StringInterpolation) { formatted = stringInterpolation.text }
}

private func send(_ message: () -> DDLogMessageFormat, _ level: DDLogLevel, _ flag: DDLogFlag, _ context: Int, _ file: StaticString, _ function: StaticString, _ line: UInt, _ tag: Any?, _ log: DDLog) {
    guard level.rawValue & flag.rawValue != 0, dynamicLogLevel.rawValue & flag.rawValue != 0 else { return }
    log.log(asynchronous: false, message: DDLogMessage(message(), level: level, flag: flag, context: context, file: file, function: function, line: line, tag: tag))
}

public func DDLogError(_ message: @autoclosure () -> DDLogMessageFormat, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send(message, level, .error, context, file, function, line, tag, ddlog)
}
@_disfavoredOverload
public func DDLogError(_ message: @autoclosure () -> Any, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send({ DDLogMessageFormat(stringLiteral: String(describing: message())) }, level, .error, context, file, function, line, tag, ddlog)
}

public func DDLogWarn(_ message: @autoclosure () -> DDLogMessageFormat, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send(message, level, .warning, context, file, function, line, tag, ddlog)
}
@_disfavoredOverload
public func DDLogWarn(_ message: @autoclosure () -> Any, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send({ DDLogMessageFormat(stringLiteral: String(describing: message())) }, level, .warning, context, file, function, line, tag, ddlog)
}

public func DDLogInfo(_ message: @autoclosure () -> DDLogMessageFormat, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send(message, level, .info, context, file, function, line, tag, ddlog)
}
@_disfavoredOverload
public func DDLogInfo(_ message: @autoclosure () -> Any, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send({ DDLogMessageFormat(stringLiteral: String(describing: message())) }, level, .info, context, file, function, line, tag, ddlog)
}

public func DDLogDebug(_ message: @autoclosure () -> DDLogMessageFormat, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send(message, level, .debug, context, file, function, line, tag, ddlog)
}
@_disfavoredOverload
public func DDLogDebug(_ message: @autoclosure () -> Any, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send({ DDLogMessageFormat(stringLiteral: String(describing: message())) }, level, .debug, context, file, function, line, tag, ddlog)
}

public func DDLogVerbose(_ message: @autoclosure () -> DDLogMessageFormat, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send(message, level, .verbose, context, file, function, line, tag, ddlog)
}
@_disfavoredOverload
public func DDLogVerbose(_ message: @autoclosure () -> Any, level: DDLogLevel = DDDefaultLogLevel, context: Int = 0, file: StaticString = #file, function: StaticString = #function, line: UInt = #line, tag: Any? = nil, asynchronous: Bool = asyncLoggingEnabled, ddlog: DDLog = .sharedInstance) {
    send({ DDLogMessageFormat(stringLiteral: String(describing: message())) }, level, .verbose, context, file, function, line, tag, ddlog)
}

public func CurrentFileName(_ fileName: StaticString = #file) -> String { (("\(fileName)" as NSString).lastPathComponent as NSString).deletingPathExtension }
