import Foundation

// What the system would report. No report is ever made here, so these are empty.

open class MXMetricPayload: NSObject {
    open var animationMetrics: MXAnimationMetric? { nil }
    open var applicationExitMetrics: MXAppExitMetric? { nil }
    open var applicationLaunchMetrics: MXAppLaunchMetric? { nil }
    open var applicationResponsivenessMetrics: MXAppResponsivenessMetric? { nil }
    open var applicationTimeMetrics: MXAppRunTimeMetric? { nil }
    open var cellularConditionMetrics: MXCellularConditionMetric? { nil }
    open var cpuMetrics: MXCPUMetric? { nil }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open var diskIOMetrics: MXDiskIOMetric? { nil }
    open var diskSpaceUsageMetrics: MXDiskSpaceUsageMetric? { nil }
    open var displayMetrics: MXDisplayMetric? { nil }
    open var gpuMetrics: MXGPUMetric? { nil }
    open var includesMultipleApplicationVersions: Bool { false }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
    open var latestApplicationVersion: String { "" }
    open var locationActivityMetrics: MXLocationActivityMetric? { nil }
    open var memoryMetrics: MXMemoryMetric? { nil }
    open var metaData: MXMetaData? { nil }
    open var networkTransferMetrics: MXNetworkTransferMetric? { nil }
    open var signpostMetrics: [MXSignpostMetric]? { nil }
    open var timeStampBegin: Date { .distantPast }
    open var timeStampEnd: Date { .distantPast }
}

open class MXMetaData: NSObject {
    open var applicationBuildVersion: String { "" }
    open var bundleIdentifier: String { "" }
    open var deviceType: String { "" }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open var isTestFlightApp: Bool { false }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
    open var lowPowerModeEnabled: Bool { false }
    open var osVersion: String { "" }
    open var pid: pid_t { 0 }
    open var platformArchitecture: String { "" }
    open var regionFormat: String { "" }
}

open class MXMetric: NSObject {
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
}

open class MXAnimationMetric: MXMetric {
    open var hitchTimeRatio: Measurement<Unit> { .none }
    open var scrollHitchTimeRatio: Measurement<Unit> { .none }
}

open class MXAppExitMetric: MXMetric {
    open var backgroundExitData: MXBackgroundExitData { MXBackgroundExitData() }
    open var foregroundExitData: MXForegroundExitData { MXForegroundExitData() }
}

open class MXAppLaunchMetric: MXMetric {
    open var histogrammedApplicationResumeTime: MXHistogram<UnitDuration> { MXHistogram() }
    open var histogrammedExtendedLaunch: MXHistogram<UnitDuration> { MXHistogram() }
    open var histogrammedOptimizedTimeToFirstDraw: MXHistogram<UnitDuration> { MXHistogram() }
    open var histogrammedTimeToFirstDraw: MXHistogram<UnitDuration> { MXHistogram() }
}

open class MXAppResponsivenessMetric: MXMetric {
    open var histogrammedApplicationHangTime: MXHistogram<UnitDuration> { MXHistogram() }
}

open class MXAppRunTimeMetric: MXMetric {
    open var cumulativeBackgroundAudioTime: Measurement<UnitDuration> { .none }
    open var cumulativeBackgroundLocationTime: Measurement<UnitDuration> { .none }
    open var cumulativeBackgroundTime: Measurement<UnitDuration> { .none }
    open var cumulativeForegroundTime: Measurement<UnitDuration> { .none }
}

open class MXBackgroundExitData: NSObject {
    open var cumulativeAbnormalExitCount: Int { 0 }
    open var cumulativeAppWatchdogExitCount: Int { 0 }
    open var cumulativeBackgroundTaskAssertionTimeoutExitCount: Int { 0 }
    open var cumulativeBadAccessExitCount: Int { 0 }
    open var cumulativeCPUResourceLimitExitCount: Int { 0 }
    open var cumulativeIllegalInstructionExitCount: Int { 0 }
    open var cumulativeMemoryPressureExitCount: Int { 0 }
    open var cumulativeMemoryResourceLimitExitCount: Int { 0 }
    open var cumulativeNormalAppExitCount: Int { 0 }
    open var cumulativeSuspendedWithLockedFileExitCount: Int { 0 }
}

open class MXCellularConditionMetric: MXMetric {
    open var histogrammedCellularConditionTime: MXHistogram<MXUnitSignalBars> { MXHistogram() }
}

open class MXCPUMetric: MXMetric {
    open var cumulativeCPUInstructions: Measurement<Unit> { .none }
    open var cumulativeCPUTime: Measurement<UnitDuration> { .none }
}

open class MXDiskIOMetric: MXMetric {
    open var cumulativeLogicalWrites: Measurement<UnitInformationStorage> { .none }
}

open class MXDiskSpaceUsageMetric: MXMetric {
    open var totalBinaryFileCount: Int { 0 }
    open var totalBinaryFileSize: Measurement<UnitInformationStorage> { .none }
    open var totalCacheFolderSize: Measurement<UnitInformationStorage> { .none }
    open var totalCloneSize: Measurement<UnitInformationStorage> { .none }
    open var totalDataFileCount: Int { 0 }
    open var totalDataFileSize: Measurement<UnitInformationStorage> { .none }
    open var totalDiskSpaceCapacity: Measurement<UnitInformationStorage> { .none }
    open var totalDiskSpaceUsedSize: Measurement<UnitInformationStorage> { .none }
}

open class MXDisplayMetric: MXMetric {
    open var averagePixelLuminance: MXAverage<MXUnitAveragePixelLuminance>? { nil }
}

open class MXForegroundExitData: NSObject {
    open var cumulativeAbnormalExitCount: Int { 0 }
    open var cumulativeAppWatchdogExitCount: Int { 0 }
    open var cumulativeBadAccessExitCount: Int { 0 }
    open var cumulativeIllegalInstructionExitCount: Int { 0 }
    open var cumulativeMemoryResourceLimitExitCount: Int { 0 }
    open var cumulativeNormalAppExitCount: Int { 0 }
}

open class MXGPUMetric: MXMetric {
    open var cumulativeGPUTime: Measurement<UnitDuration> { .none }
}

open class MXLocationActivityMetric: MXMetric {
    open var cumulativeBestAccuracyForNavigationTime: Measurement<UnitDuration> { .none }
    open var cumulativeBestAccuracyTime: Measurement<UnitDuration> { .none }
    open var cumulativeHundredMetersAccuracyTime: Measurement<UnitDuration> { .none }
    open var cumulativeKilometerAccuracyTime: Measurement<UnitDuration> { .none }
    open var cumulativeNearestTenMetersAccuracyTime: Measurement<UnitDuration> { .none }
    open var cumulativeThreeKilometersAccuracyTime: Measurement<UnitDuration> { .none }
}

open class MXMemoryMetric: MXMetric {
    open var averageSuspendedMemory: MXAverage<UnitInformationStorage> { MXAverage() }
    open var peakMemoryUsage: Measurement<UnitInformationStorage> { .none }
}

open class MXNetworkTransferMetric: MXMetric {
    open var cumulativeCellularDownload: Measurement<UnitInformationStorage> { .none }
    open var cumulativeCellularUpload: Measurement<UnitInformationStorage> { .none }
    open var cumulativeWifiDownload: Measurement<UnitInformationStorage> { .none }
    open var cumulativeWifiUpload: Measurement<UnitInformationStorage> { .none }
}

open class MXSignpostIntervalData: NSObject {
    open var averageMemory: MXAverage<UnitInformationStorage>? { nil }
    open var cumulativeCPUTime: Measurement<UnitDuration>? { nil }
    open var cumulativeHitchTimeRatio: Measurement<Unit>? { nil }
    open var cumulativeLogicalWrites: Measurement<UnitInformationStorage>? { nil }
    open var histogrammedSignpostDuration: MXHistogram<UnitDuration> { MXHistogram() }
}

open class MXSignpostMetric: MXMetric {
    open var signpostCategory: String { "" }
    open var signpostIntervalData: MXSignpostIntervalData? { nil }
    open var signpostName: String { "" }
    open var totalCount: Int { 0 }
}

// MARK: - Diagnostics

open class MXDiagnosticPayload: NSObject {
    open var appLaunchDiagnostics: [MXAppLaunchDiagnostic]? { nil }
    open var cpuExceptionDiagnostics: [MXCPUExceptionDiagnostic]? { nil }
    open var crashDiagnostics: [MXCrashDiagnostic]? { nil }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open var diskWriteExceptionDiagnostics: [MXDiskWriteExceptionDiagnostic]? { nil }
    open var hangDiagnostics: [MXHangDiagnostic]? { nil }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
    open var timeStampBegin: Date { .distantPast }
    open var timeStampEnd: Date { .distantPast }
}

open class MXDiagnostic: NSObject {
    open var applicationVersion: String { "" }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
    open var metaData: MXMetaData { MXMetaData() }
    open var signpostData: [MXSignpostRecord]? { nil }
}

open class MXCallStackTree: NSObject {
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
}

open class MXAppLaunchDiagnostic: MXDiagnostic {
    open var callStackTree: MXCallStackTree { MXCallStackTree() }
    open var launchDuration: Measurement<UnitDuration> { .none }
}

open class MXCPUExceptionDiagnostic: MXDiagnostic {
    open var callStackTree: MXCallStackTree { MXCallStackTree() }
    open var totalCPUTime: Measurement<UnitDuration> { .none }
    open var totalSampledTime: Measurement<UnitDuration> { .none }
}

open class MXCrashDiagnostic: MXDiagnostic {
    open var callStackTree: MXCallStackTree { MXCallStackTree() }
    open var exceptionCode: NSNumber? { nil }
    open var exceptionReason: MXCrashDiagnosticObjectiveCExceptionReason? { nil }
    open var exceptionType: NSNumber? { nil }
    open var signal: NSNumber? { nil }
    open var terminationReason: String? { nil }
    open var virtualMemoryRegionInfo: String? { nil }
}

open class MXCrashDiagnosticObjectiveCExceptionReason: NSObject {
    open var arguments: [String] { [] }
    open var className: String { "" }
    open var composedMessage: String { "" }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open var exceptionName: String { "" }
    open var exceptionType: String { "" }
    open var formatString: String { "" }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
}

open class MXDiskWriteExceptionDiagnostic: MXDiagnostic {
    open var callStackTree: MXCallStackTree { MXCallStackTree() }
    open var totalWritesCaused: Measurement<UnitInformationStorage> { .none }
}

open class MXHangDiagnostic: MXDiagnostic {
    open var callStackTree: MXCallStackTree { MXCallStackTree() }
    open var hangDuration: Measurement<UnitDuration> { .none }
}

open class MXSignpostRecord: NSObject {
    open var beginTimeStamp: Date { .distantPast }
    open var category: String { "" }
    open func dictionaryRepresentation() -> [AnyHashable: Any] { [:] }
    open var duration: Measurement<UnitDuration>? { nil }
    open var endTimeStamp: Date? { nil }
    open var isInterval: Bool { false }
    open func jsonRepresentation() -> Data { Data("{}".utf8) }
    open var name: String { "" }
    open var subsystem: String { "" }
}

// MARK: - Values

extension Measurement where UnitType == UnitDuration { static var none: Self { Self(value: 0, unit: .seconds) } }
extension Measurement where UnitType == UnitInformationStorage { static var none: Self { Self(value: 0, unit: .bytes) } }
extension Measurement where UnitType == Unit { static var none: Self { Self(value: 0, unit: Unit(symbol: "")) } }

open class MXHistogram<UnitType: Unit>: NSObject {
    open var totalBucketCount: Int { 0 }
    open var bucketEnumerator: NSEnumerator { NSArray().objectEnumerator() }
}

open class MXHistogramBucket<UnitType: Unit>: NSObject {
    open var bucketStart: Measurement<UnitType> { Measurement(value: 0, unit: UnitType(symbol: "")) }
    open var bucketEnd: Measurement<UnitType> { Measurement(value: 0, unit: UnitType(symbol: "")) }
    open var bucketCount: Int { 0 }
}

open class MXAverage<UnitType: Unit>: NSObject {
    open var averageMeasurement: Measurement<UnitType> { Measurement(value: 0, unit: UnitType(symbol: "")) }
    open var sampleCount: Int { 0 }
    open var standardDeviation: Double { 0 }
}

public final class MXUnitSignalBars: Dimension, @unchecked Sendable {
    public class var bars: MXUnitSignalBars { MXUnitSignalBars(symbol: "bars") }
    public override class func baseUnit() -> Self { bars as! Self }
}

public final class MXUnitAveragePixelLuminance: Dimension, @unchecked Sendable {
    public class var apl: MXUnitAveragePixelLuminance { MXUnitAveragePixelLuminance(symbol: "apl") }
    public override class func baseUnit() -> Self { apl as! Self }
}
