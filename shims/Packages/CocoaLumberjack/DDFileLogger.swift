import Foundation

public let kDDDefaultLogMaxFileSize: UInt64 = 1024 * 1024
public let kDDDefaultLogRollingFrequency: TimeInterval = 24 * 60 * 60
public let kDDDefaultLogMaxNumLogFiles: UInt = 5
public let kDDDefaultLogFilesDiskQuota: UInt64 = 20 * 1024 * 1024

open class DDLogFileInfo: NSObject {
    public let filePath: String
    public init(filePath: String) { self.filePath = filePath }
    open var fileName: String { (filePath as NSString).lastPathComponent }
    open var fileAttributes: [FileAttributeKey: Any] { (try? FileManager.default.attributesOfItem(atPath: filePath)) ?? [:] }
    open var creationDate: Date? { fileAttributes[.creationDate] as? Date }
    open var modificationDate: Date? { fileAttributes[.modificationDate] as? Date }
    open var fileSize: UInt64 { (fileAttributes[.size] as? NSNumber)?.uint64Value ?? 0 }
    open var age: TimeInterval { creationDate.map { Date().timeIntervalSince($0) } ?? 0 }
    open var isArchived = false
    open func reset() {}
}

public protocol DDLogFileManager: NSObjectProtocol {
    var maximumNumberOfLogFiles: UInt { get set }
    var logFilesDiskQuota: UInt64 { get set }
    var logsDirectory: String { get }
    var unsortedLogFilePaths: [String] { get }
    var unsortedLogFileNames: [String] { get }
    var unsortedLogFileInfos: [DDLogFileInfo] { get }
    var sortedLogFilePaths: [String] { get }
    var sortedLogFileNames: [String] { get }
    var sortedLogFileInfos: [DDLogFileInfo] { get }
    func createNewLogFileWithError() throws -> String
    func didArchiveLogFile(atPath logFilePath: String, wasRolled: Bool)
}

extension DDLogFileManager {
    public func didArchiveLogFile(atPath logFilePath: String, wasRolled: Bool) {}
}

/// Knows of no files, because none are written.
open class DDLogFileManagerDefault: NSObject, DDLogFileManager {
    open var maximumNumberOfLogFiles = kDDDefaultLogMaxNumLogFiles
    open var logFilesDiskQuota = kDDDefaultLogFilesDiskQuota
    public let logsDirectory: String
    public init(logsDirectory: String?) { self.logsDirectory = logsDirectory ?? (NSHomeDirectory() as NSString).appendingPathComponent("Library/Caches/Logs") }
    public override convenience init() { self.init(logsDirectory: nil) }
    open var unsortedLogFilePaths: [String] { [] }
    open var unsortedLogFileNames: [String] { [] }
    open var unsortedLogFileInfos: [DDLogFileInfo] { [] }
    open var sortedLogFilePaths: [String] { [] }
    open var sortedLogFileNames: [String] { [] }
    open var sortedLogFileInfos: [DDLogFileInfo] { [] }
    open var newLogFileName: String { "app.log" }
    open func isLogFile(withName fileName: String) -> Bool { fileName.hasSuffix(".log") }
    open func createNewLogFileWithError() throws -> String { (logsDirectory as NSString).appendingPathComponent(newLogFileName) }
    open func didArchiveLogFile(atPath logFilePath: String, wasRolled: Bool) {}
}

open class DDLogFileFormatterDefault: NSObject, DDLogFormatter {
    private let dates: DateFormatter
    public init(dateFormatter: DateFormatter?) {
        dates = dateFormatter ?? DateFormatter()
        if dateFormatter == nil { dates.dateFormat = "yyyy/MM/dd HH:mm:ss:SSS" }
    }
    public override convenience init() { self.init(dateFormatter: nil) }
    open func format(message logMessage: DDLogMessage) -> String? { dates.string(from: logMessage.timestamp) + "  " + logMessage.message }
}

open class DDFileLogger: DDAbstractLogger, @unchecked Sendable {
    public let logFileManager: any DDLogFileManager
    public init(logFileManager: any DDLogFileManager) { self.logFileManager = logFileManager }
    public override convenience init() { self.init(logFileManager: DDLogFileManagerDefault()) }
    open var maximumFileSize = kDDDefaultLogMaxFileSize
    open var rollingFrequency = kDDDefaultLogRollingFrequency
    open var doNotReuseLogFiles = false
    open var automaticallyAppendNewlineForCustomFormatters = true
    open var currentLogFileInfo: DDLogFileInfo? { nil }
    open override var loggerName: DDLoggerName { .file }
    open func rollLogFile(withCompletion completionBlock: (() -> Void)? = nil) { completionBlock?() }
}
