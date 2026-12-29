import Foundation

// The reports of `MetricManager`. None is ever made here.

public struct DiagnosticReport: Codable, Hashable, Sendable {
    public let environment: DiagnosticReport.Environment
    public let result: DiagnosticResult
    public let timeRange: DateInterval

    public struct Environment: Codable, Hashable, Sendable {
        public let applicationBuildVersion: String
        public let applicationVersion: String
        public let bundleIdentifier: String
        public let deviceType: String
        public let isTestFlightApp: Bool
        public let lowPowerModeEnabled: Bool
        public let osVersion: OSVersion
        public let pid: pid_t?
        public let platformArchitecture: String
        public let regionFormat: String
        public let signpostData: [SignpostRecord]
        public let states: [MetricManager.ReportedState]
    }
}

public enum DiagnosticResult: Codable, Hashable, Sendable {
    case appLaunch(AppLaunchDiagnostic)
    case cpuException(CPUExceptionDiagnostic)
    case crash(CrashDiagnostic)
    case diskWriteException(DiskWriteExceptionDiagnostic)
    case hang(HangDiagnostic)
    case memoryException(MemoryExceptionDiagnostic)
}

public struct AppLaunchDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
    public let launchDuration: Measurement<UnitDuration>
}

public struct CPUExceptionDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
    public let totalCPUTime: Measurement<UnitDuration>
    public let totalSampledTime: Measurement<UnitDuration>
}

public struct CrashDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
    public let exceptionCode: UInt64?
    public let exceptionReason: CrashDiagnostic.ObjectiveCExceptionReason?
    public let exceptionType: Int?
    public let signal: Int?
    public let terminationCategory: CrashDiagnostic.TerminationCategory?
    public let terminationReason: CrashDiagnostic.TerminationReason?
    public let virtualMemoryRegionInfo: String?

    public struct ObjectiveCExceptionReason: Codable, Hashable, Sendable {
        public let arguments: [String]
        public let className: String
        public let composedMessage: String
        public let exceptionName: String
        public let exceptionType: String
        public let formatString: String
    }

    public struct TerminationCategory: RawRepresentable, Codable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let abnormal = Self(rawValue: "abnormal")
        public static let badAccess = Self(rawValue: "badAccess")
        public static let fileLock = Self(rawValue: "fileLock")
        public static let illegalInstruction = Self(rawValue: "illegalInstruction")
        public static let taskTimeout = Self(rawValue: "taskTimeout")
        public static let watchdog = Self(rawValue: "watchdog")
    }

    public struct TerminationReason: RawRepresentable, Codable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
    }
}

public struct DiskWriteExceptionDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
    public let totalBytesWritten: Measurement<UnitInformationStorage>
}

public struct HangDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
    public let hangDuration: Measurement<UnitDuration>
}

public struct MemoryExceptionDiagnostic: Codable, Hashable, Sendable {
    public let callStackTree: CallStackTree
}

public struct CallStackTree: Codable, Hashable, Sendable {
    public let binaryInfo: [UUID: CallStackTree.BinaryInfo]
    public let callStackPerThread: Bool
    public let callStackThreads: ContiguousArray<CallStackThread>
    /// Calls `body` with each frame, and with the frames below it before the next one beside it.
    public func forEachFrame(_ body: (CallStackFrame) throws -> Void) rethrows {
        func visit(_ frames: ContiguousArray<CallStackFrame>) throws {
            for frame in frames {
                try body(frame)
                try visit(frame.subFrames)
            }
        }
        for thread in callStackThreads { try visit(thread.rootFrames) }
    }

    public struct BinaryInfo: Codable, Hashable, Sendable {
        public let name: String
        public let uuid: UUID
    }
}

public struct CallStackThread: Codable, Hashable, Sendable {
    public let rootFrames: ContiguousArray<CallStackFrame>
    public let threadAttributed: Bool?
}

public struct CallStackFrame: Codable, Hashable, Sendable {
    public let address: UInt64?
    public func binaryName(from tree: CallStackTree) -> String? { binaryUUID.flatMap { tree.binaryInfo[$0]?.name } }
    public let binaryUUID: UUID?
    public let offsetIntoBinaryTextSegment: UInt64?
    public let sampleCount: Int?
    public let subFrames: ContiguousArray<CallStackFrame>
}

public struct SignpostRecord: Codable, Hashable, Sendable {
    public let category: String
    public let interval: DateInterval
    public let name: String
    public let subsystem: String
}

public struct OSVersion: Codable, Hashable, Sendable {
    public let buildNumber: String
    public let number: String
    public let platform: String
}

// MARK: - Metrics

public struct MetricReport: Codable, Hashable, Sendable {
    public let intervalEntries: [MetricReport.IntervalEntry]
    public let stateEntries: [MetricReport.StateEntry]
    public let timeRange: DateInterval
    public static let encodingFormatKey = CodingUserInfoKey(rawValue: "MetricReportEncodingFormat")!
    public let environment: MetricReport.Environment?

    public enum EncodingFormat: Hashable, Sendable { case `default`, byStateReportingDomain }

    public struct Environment: Codable, Hashable, Sendable {
        public let applicationBuildVersion: String
        public let bundleIdentifier: String
        public let deviceType: String
        public let hasExceededStateLimit: Bool
        public let includesMultipleApplicationVersions: Bool
        public let isTestFlightApp: Bool
        public let latestApplicationVersion: String
        public let lowPowerModeEnabled: Bool
        public let osVersion: OSVersion
        public let platformArchitecture: String
        public let regionFormat: String
    }

    public struct IntervalEntry: Codable, Hashable, Sendable {
        public let duration: Measurement<UnitDuration>
        public let states: [MetricManager.ReportedState]
        public let values: [MetricResult]
    }

    public struct StateEntry: Codable, Hashable, Sendable {
        public let state: MetricManager.ReportedState
        public let values: [MetricResult]
    }
}

public enum MetricResult: Codable, Hashable, Sendable {
    case applicationResumeTime(ApplicationResumeTimeMetric)
    case backgroundTermination(BackgroundTerminationMetric)
    case cellularConditionTime(CellularConditionTimeMetric)
    case cpuInstructionsCount(CPUInstructionsCountMetric)
    case cpuTime(CPUTimeMetric)
    case extendedLaunch(ExtendedLaunchMetric)
    case foregroundTermination(ForegroundTerminationMetric)
    case gpuTime(GPUTimeMetric)
    case hangTime(HangTimeMetric)
    case hitchTime(HitchTimeMetric)
    case locationActivityTime(LocationActivityTimeMetric)
    case logicalDiskWrites(LogicalDiskWritesMetric)
    case metalFrameRate(MetalFrameRateMetric)
    case optimizedTimeToFirstDraw(OptimizedTimeToFirstDrawMetric)
    case peakMemory(PeakMemoryMetric)
    case pixelLuminance(PixelLuminanceMetric)
    case signpostInterval(SignpostIntervalMetric)
    case suspendedMemory(SuspendedMemoryMetric)
    case timeToFirstDraw(TimeToFirstDrawMetric)
    case totalBackgroundAudioTime(TotalBackgroundAudioTimeMetric)
    case totalBackgroundLocationTime(TotalBackgroundLocationTimeMetric)
    case totalBackgroundTime(TotalBackgroundTimeMetric)
    case totalCellularDownload(TotalCellularDownloadMetric)
    case totalCellularUpload(TotalCellularUploadMetric)
    case totalDiskSpaceCapacity(TotalDiskSpaceCapacityMetric)
    case totalFileCount(TotalFileCountMetric)
    case totalFileSize(TotalFileSizeMetric)
    case totalForegroundTime(TotalForegroundTimeMetric)
    case totalWiFiDownload(TotalWiFiDownloadMetric)
    case totalWiFiUpload(TotalWiFiUploadMetric)

    public var metricGroup: MetricGroup {
        switch self {
        case .hitchTime: .animation
        case .applicationResumeTime, .extendedLaunch, .optimizedTimeToFirstDraw, .timeToFirstDraw: .appLaunch
        case .hangTime: .applicationResponsiveness
        case .totalBackgroundAudioTime, .totalBackgroundLocationTime, .totalBackgroundTime, .totalForegroundTime: .appRuntime
        case .backgroundTermination, .foregroundTermination: .appTermination
        case .cellularConditionTime: .cellularCondition
        case .cpuInstructionsCount, .cpuTime: .cpu
        case .logicalDiskWrites: .diskIO
        case .totalDiskSpaceCapacity, .totalFileCount, .totalFileSize: .diskSpaceUsage
        case .pixelLuminance: .display
        case .metalFrameRate: .frameStatistics
        case .gpuTime: .gpu
        case .locationActivityTime: .locationActivity
        case .peakMemory, .suspendedMemory: .memory
        case .totalCellularDownload, .totalCellularUpload, .totalWiFiDownload, .totalWiFiUpload: .networkTransfer
        case .signpostInterval: .signpost
        }
    }
}

public struct MetricGroup: RawRepresentable, Codable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let animation = Self(rawValue: "animation")
    public static let appLaunch = Self(rawValue: "appLaunch")
    public static let applicationResponsiveness = Self(rawValue: "applicationResponsiveness")
    public static let appRuntime = Self(rawValue: "appRuntime")
    public static let appTermination = Self(rawValue: "appTermination")
    public static let cellularCondition = Self(rawValue: "cellularCondition")
    public static let cpu = Self(rawValue: "cpu")
    public static let diskIO = Self(rawValue: "diskIO")
    public static let diskSpaceUsage = Self(rawValue: "diskSpaceUsage")
    public static let display = Self(rawValue: "display")
    public static let frameStatistics = Self(rawValue: "frameStatistics")
    public static let gpu = Self(rawValue: "gpu")
    public static let locationActivity = Self(rawValue: "locationActivity")
    public static let memory = Self(rawValue: "memory")
    public static let networkTransfer = Self(rawValue: "networkTransfer")
    public static let signpost = Self(rawValue: "signpost")
}

public struct ApplicationResumeTimeMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<UnitDuration>
}

public struct BackgroundTerminationMetric: Codable, Hashable, Sendable {
    public let abnormalTerminationCount: Int
    public let badAccessTerminationCount: Int
    public let fileLockTerminationCount: Int
    public let highCPUTerminationCount: Int
    public let illegalInstructionTerminationCount: Int
    public let memoryLimitTerminationCount: Int
    public let normalTerminationCount: Int
    public let systemPressureTerminationCount: Int
    public let taskTimeoutTerminationCount: Int
    public let watchdogTerminationCount: Int
}

public struct CellularConditionTimeMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<SignalBars>
}

public struct CPUInstructionsCountMetric: Codable, Hashable, Sendable {
    public let value: Int
}

public struct CPUTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct ExtendedLaunchMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<UnitDuration>
}

public struct ForegroundTerminationMetric: Codable, Hashable, Sendable {
    public let abnormalTerminationCount: Int
    public let badAccessTerminationCount: Int
    public let illegalInstructionTerminationCount: Int
    public let memoryLimitTerminationCount: Int
    public let normalTerminationCount: Int
    public let watchdogTerminationCount: Int
}

public struct GPUTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct HangTimeMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<UnitDuration>
}

public struct HitchTimeMetric: Codable, Hashable, Sendable {
    public let ratio: Measurement<HitchTimeRatio>
    public let totalAnimationTime: Measurement<UnitDuration>
    public let totalHitchTime: Measurement<UnitDuration>
}

public struct LocationActivityTimeMetric: Codable, Hashable, Sendable {
    public let bestAccuracy: Measurement<UnitDuration>
    public let bestAccuracyForNavigation: Measurement<UnitDuration>
    public let oneHundredMeter: Measurement<UnitDuration>
    public let oneKilometer: Measurement<UnitDuration>
    public let reducedAccuracy: Measurement<UnitDuration>
    public let tenMeters: Measurement<UnitDuration>
    public let threeKilometers: Measurement<UnitDuration>
}

public struct LogicalDiskWritesMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct MetalFrameRateMetric: Codable, Hashable, Sendable {
    public let activeDrawingDuration: Measurement<UnitDuration>
    public let frameCount: Int
    public let framesPerSecond: Measurement<UnitFrequency>
    public let layerName: String
}

public struct OptimizedTimeToFirstDrawMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<UnitDuration>
}

public struct PeakMemoryMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct PixelLuminanceMetric: Codable, Hashable, Sendable {
    public let value: AverageStatistics<AveragePixelLuminance>
}

public struct SignpostIntervalMetric: Codable, Hashable, Sendable {
    public let averageMemory: AverageStatistics<UnitInformationStorage>?
    public let cpuTime: Measurement<UnitDuration>?
    public let hitchTimeRatio: Measurement<HitchTimeRatio>?
    public let logicalWrites: Measurement<UnitInformationStorage>?
    public let signpostCategory: String
    public let signpostDuration: Histogram<UnitDuration>
    public let signpostName: String
    public let totalAnimationTime: Measurement<UnitDuration>?
    public let totalCount: Int
    public let totalHitchTime: Measurement<UnitDuration>?
}

public struct SuspendedMemoryMetric: Codable, Hashable, Sendable {
    public let value: AverageStatistics<UnitInformationStorage>
}

public struct TimeToFirstDrawMetric: Codable, Hashable, Sendable {
    public let histogram: Histogram<UnitDuration>
}

public struct TotalBackgroundAudioTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct TotalBackgroundLocationTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct TotalBackgroundTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct TotalCellularDownloadMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct TotalCellularUploadMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct TotalDiskSpaceCapacityMetric: Codable, Hashable, Sendable {
    public let capacity: Measurement<UnitInformationStorage>
    public let spaceUsed: Measurement<UnitInformationStorage>
}

public struct TotalFileCountMetric: Codable, Hashable, Sendable {
    public let binaryFileCount: Int
    public let dataFileCount: Int
}

public struct TotalFileSizeMetric: Codable, Hashable, Sendable {
    public let binaryFileSize: Measurement<UnitInformationStorage>
    public let cacheFolderSize: Measurement<UnitInformationStorage>
    public let cloneSize: Measurement<UnitInformationStorage>
    public let dataFileSize: Measurement<UnitInformationStorage>
}

public struct TotalForegroundTimeMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitDuration>
}

public struct TotalWiFiDownloadMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct TotalWiFiUploadMetric: Codable, Hashable, Sendable {
    public let value: Measurement<UnitInformationStorage>
}

public struct AverageStatistics<DimensionType: Dimension>: Codable, Hashable, Sendable {
    public let average: Measurement<DimensionType>
    public let count: Int
    public let standardDeviation: Double?
}

public struct Histogram<DimensionType: Dimension>: Codable, Hashable, Sendable {
    public let buckets: [Histogram<DimensionType>.Bucket]

    public struct Bucket: Codable, Hashable, Sendable {
        public let count: Int
        public let lowerBound: Measurement<DimensionType>
        public let upperBound: Measurement<DimensionType>
    }
}

public final class SignalBars: Dimension, @unchecked Sendable {
    public override class func baseUnit() -> Self { Self(symbol: "bars") }
}

public final class AveragePixelLuminance: Dimension, @unchecked Sendable {
    public override class func baseUnit() -> Self { Self(symbol: "apl") }
}

public final class HitchTimeRatio: Dimension, @unchecked Sendable {
    public override class func baseUnit() -> Self { Self(symbol: "ms per s") }
}
