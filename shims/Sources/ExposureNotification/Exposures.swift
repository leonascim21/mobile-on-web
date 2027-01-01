import Foundation

public let ENAttenuationMin = 0
public let ENAttenuationMax = 255
public let ENRiskLevelMin = 0
public let ENRiskLevelMax = 7
public let ENRiskLevelValueMin = 0
public let ENRiskLevelValueMax = 8
public let ENRiskScoreMin = 0
public let ENRiskScoreMax = 255
public let ENRiskWeightMin = 0
public let ENRiskWeightMax = 100
public let ENRiskWeightDefault = 1
public let ENRiskWeightMaxV2 = 250
public let ENRiskWeightDefaultV2 = 100
public let ENDaysSinceOnsetOfSymptomsUnknown = Int.max

public enum ENCalibrationConfidence: UInt8, Sendable { case lowest = 0, low, medium, high }
public enum ENDiagnosisReportType: UInt32, Sendable {
    case unknown = 0, confirmedTest, confirmedClinicalDiagnosis, selfReported, recursive, revoked
}
public enum ENInfectiousness: UInt32, Sendable { case none = 0, standard, high }
public enum ENVariantOfConcernType: UInt32, Sendable { case typeUnknown = 0, type1, type2, type3, type4 }

/// How an app wants exposures to be weighed.
open class ENExposureConfiguration: NSObject {
    open var metadata: [AnyHashable: Any]?

    // The first version.
    open var minimumRiskScore: ENRiskScore = 0
    open var minimumRiskScoreFullRange = 0.0
    open var attenuationLevelValues: [NSNumber] = Array(repeating: 1, count: 8)
    open var attenuationWeight = 1.0
    open var daysSinceLastExposureLevelValues: [NSNumber] = Array(repeating: 1, count: 8)
    open var daysSinceLastExposureWeight = 1.0
    open var durationLevelValues: [NSNumber] = Array(repeating: 1, count: 8)
    open var durationWeight = 1.0
    open var transmissionRiskLevelValues: [NSNumber] = Array(repeating: 1, count: 8)
    open var transmissionRiskWeight = 1.0

    // The second.
    open var attenuationDurationThresholds: [NSNumber] = [50, 70]
    open var immediateDurationWeight = 100.0
    open var nearDurationWeight = 100.0
    open var mediumDurationWeight = 100.0
    open var otherDurationWeight = 100.0
    open var daysSinceLastExposureThreshold = 0
    public final var infectiousnessForDaysSinceOnsetOfSymptoms: [NSNumber: NSNumber]?
    open var infectiousnessStandardWeight = 100.0
    open var infectiousnessHighWeight = 100.0
    open var reportTypeConfirmedTestWeight = 100.0
    open var reportTypeConfirmedClinicalDiagnosisWeight = 100.0
    open var reportTypeSelfReportedWeight = 100.0
    open var reportTypeRecursiveWeight = 100.0
    open var reportTypeNoneMap = ENDiagnosisReportType.unknown

    public override init() { super.init() }
}

/// A key a phone gave out for a day.
open class ENTemporaryExposureKey: NSObject {
    open var keyData = Data()
    open var rollingPeriod: ENIntervalNumber = 144
    open var rollingStartNumber: ENIntervalNumber = 0
    open var transmissionRiskLevel: ENRiskLevel = 0
    public override init() { super.init() }
}

/// What a check found, which is nothing here.
open class ENExposureDetectionSummary: NSObject {
    open var attenuationDurations: [NSNumber] { [0, 0, 0] }
    open var daysSinceLastExposure: Int { 0 }
    open var matchedKeyCount: UInt64 { 0 }
    open var maximumRiskScore: ENRiskScore { 0 }
    open var maximumRiskScoreFullRange: Double { 0 }
    open var riskScoreSumFullRange: Double { 0 }
    open var metadata: [AnyHashable: Any]? { nil }
    open var daySummaries: [ENExposureDaySummary] { [] }
    public override init() { super.init() }
}

open class ENExposureDaySummary: NSObject {
    open var date: Date { Date() }
    open var daySummary: ENExposureSummaryItem { ENExposureSummaryItem() }
    open var confirmedTestSummary: ENExposureSummaryItem? { nil }
    open var confirmedClinicalDiagnosisSummary: ENExposureSummaryItem? { nil }
    open var recursiveSummary: ENExposureSummaryItem? { nil }
    open var selfReportedSummary: ENExposureSummaryItem? { nil }
    public override init() { super.init() }
}

open class ENExposureSummaryItem: NSObject {
    open var maximumScore: Double { 0 }
    open var scoreSum: Double { 0 }
    open var weightedDurationSum: TimeInterval { 0 }
    public override init() { super.init() }
}

/// One exposure, in the first version.
open class ENExposureInfo: NSObject {
    open var attenuationDurations: [NSNumber] { [0, 0, 0] }
    open var attenuationValue: ENAttenuation { 0 }
    open var date: Date { Date() }
    open var daysSinceOnsetOfSymptoms: Int { ENDaysSinceOnsetOfSymptomsUnknown }
    open var diagnosisReportType: ENDiagnosisReportType { .unknown }
    open var duration: TimeInterval { 0 }
    open var metadata: [AnyHashable: Any]? { nil }
    open var totalRiskScore: ENRiskScore { 0 }
    open var totalRiskScoreFullRange: Double { 0 }
    open var transmissionRiskLevel: ENRiskLevel { 0 }
    public override init() { super.init() }
}

/// Up to half an hour near someone, in the second.
open class ENExposureWindow: NSObject {
    open var calibrationConfidence: ENCalibrationConfidence { .lowest }
    open var date: Date { Date() }
    open var diagnosisReportType: ENDiagnosisReportType { .unknown }
    open var infectiousness: ENInfectiousness { .none }
    open var scanInstances: [ENScanInstance] { [] }
    open var variantOfConcernType: ENVariantOfConcernType { .typeUnknown }
    public override init() { super.init() }
}

open class ENScanInstance: NSObject {
    open var minimumAttenuation: ENAttenuation { 0 }
    open var typicalAttenuation: ENAttenuation { 0 }
    open var secondsSinceLastScan: Int { 0 }
    public override init() { super.init() }
}
