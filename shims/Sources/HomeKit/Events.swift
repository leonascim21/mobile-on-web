import CoreLocation
import Foundation

/// What starts an automation.
open class HMEvent: NSObject, @unchecked Sendable {
    public let uniqueIdentifier = UUID()
    init(_nothing: Void) { super.init() }
    open class func isSupported(for home: HMHome) -> Bool { true }
}
open class HMTimeEvent: HMEvent, @unchecked Sendable {}

/// Sunrise or sunset.
public struct HMSignificantEvent: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let sunrise = Self("HMSignificantEventSunrise")
    public static let sunset = Self("HMSignificantEventSunset")
}
public enum HMPresenceEventType: UInt, Sendable {
    case everyEntry = 1, everyExit, firstEntry, lastExit
    public static var atHome: Self { .firstEntry }
    public static var notAtHome: Self { .lastExit }
}
public enum HMPresenceEventUserType: UInt, Sendable { case currentUser = 1, homeUsers, customUsers }

open class HMNumberRange: NSObject, @unchecked Sendable {
    public let minValue: NSNumber?
    public let maxValue: NSNumber?
    public init(minValue: NSNumber) { (self.minValue, maxValue) = (minValue, nil) }
    public init(maxValue: NSNumber) { (minValue, self.maxValue) = (nil, maxValue) }
    public init(minValue: NSNumber, maxValue: NSNumber) { (self.minValue, self.maxValue) = (minValue, maxValue) }
}

open class HMCalendarEvent: HMTimeEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var fireDateComponents: DateComponents
    public init(fire fireDateComponents: DateComponents) {
        self.fireDateComponents = fireDateComponents
        super.init(_nothing: ())
    }
    open func copy(with zone: NSZone? = nil) -> Any { HMCalendarEvent(fire: fireDateComponents) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableCalendarEvent(fire: fireDateComponents) }
}

open class HMMutableCalendarEvent: HMCalendarEvent, @unchecked Sendable {
    open override var fireDateComponents: DateComponents {
        get { super.fireDateComponents }
        set { super.fireDateComponents = newValue }
    }
}

open class HMSignificantTimeEvent: HMTimeEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var significantEvent: HMSignificantEvent
    fileprivate var givenOffset: DateComponents?
    open var offset: DateComponents? { givenOffset }
    public init(significantEvent: HMSignificantEvent, offset: DateComponents?) {
        self.significantEvent = significantEvent
        givenOffset = offset
        super.init(_nothing: ())
    }
    open func copy(with zone: NSZone? = nil) -> Any { HMSignificantTimeEvent(significantEvent: significantEvent, offset: offset) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableSignificantTimeEvent(significantEvent: significantEvent, offset: offset) }
}

open class HMMutableSignificantTimeEvent: HMSignificantTimeEvent, @unchecked Sendable {
    open override var significantEvent: HMSignificantEvent {
        get { super.significantEvent }
        set { super.significantEvent = newValue }
    }
    open override var offset: DateComponents {
        get { givenOffset ?? DateComponents() }
        set { givenOffset = newValue }
    }
}

open class HMDurationEvent: HMTimeEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var duration: TimeInterval
    public init(duration: TimeInterval) {
        self.duration = duration
        super.init(_nothing: ())
    }
    open func copy(with zone: NSZone? = nil) -> Any { HMDurationEvent(duration: duration) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableDurationEvent(duration: duration) }
}

open class HMMutableDurationEvent: HMDurationEvent, @unchecked Sendable {
    open override var duration: TimeInterval {
        get { super.duration }
        set { super.duration = newValue }
    }
}

open class HMLocationEvent: HMEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var region: CLRegion?
    public init(region: CLRegion?) {
        self.region = region
        super.init(_nothing: ())
    }
    @preconcurrency open func updateRegion(_ region: CLRegion, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in self.region = region }
    }
    open func updateRegion(_ region: CLRegion) async throws { self.region = region }
    open func copy(with zone: NSZone? = nil) -> Any { HMLocationEvent(region: region) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableLocationEvent(region: region) }
}

open class HMMutableLocationEvent: HMLocationEvent, @unchecked Sendable {
    open override var region: CLRegion? {
        get { super.region }
        set { super.region = newValue }
    }
}

open class HMPresenceEvent: HMEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var presenceEventType: HMPresenceEventType
    open fileprivate(set) var presenceUserType: HMPresenceEventUserType
    public init(presenceEventType: HMPresenceEventType, presenceUserType: HMPresenceEventUserType) {
        self.presenceEventType = presenceEventType
        self.presenceUserType = presenceUserType
        super.init(_nothing: ())
    }
    open func copy(with zone: NSZone? = nil) -> Any { HMPresenceEvent(presenceEventType: presenceEventType, presenceUserType: presenceUserType) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutablePresenceEvent(presenceEventType: presenceEventType, presenceUserType: presenceUserType) }
}

open class HMMutablePresenceEvent: HMPresenceEvent, @unchecked Sendable {
    open override var presenceEventType: HMPresenceEventType {
        get { super.presenceEventType }
        set { super.presenceEventType = newValue }
    }
    open override var presenceUserType: HMPresenceEventUserType {
        get { super.presenceUserType }
        set { super.presenceUserType = newValue }
    }
}

open class HMCharacteristicThresholdRangeEvent: HMEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var characteristic: HMCharacteristic
    open fileprivate(set) var thresholdRange: HMNumberRange
    public init(characteristic: HMCharacteristic, thresholdRange: HMNumberRange) {
        self.characteristic = characteristic
        self.thresholdRange = thresholdRange
        super.init(_nothing: ())
    }
    open func copy(with zone: NSZone? = nil) -> Any { HMCharacteristicThresholdRangeEvent(characteristic: characteristic, thresholdRange: thresholdRange) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableCharacteristicThresholdRangeEvent(characteristic: characteristic, thresholdRange: thresholdRange) }
}

open class HMMutableCharacteristicThresholdRangeEvent: HMCharacteristicThresholdRangeEvent, @unchecked Sendable {
    open override var characteristic: HMCharacteristic {
        get { super.characteristic }
        set { super.characteristic = newValue }
    }
    open override var thresholdRange: HMNumberRange {
        get { super.thresholdRange }
        set { super.thresholdRange = newValue }
    }
}

open class HMCharacteristicEvent<TriggerValueType: NSCopying>: HMEvent, NSCopying, NSMutableCopying, @unchecked Sendable {
    open fileprivate(set) var characteristic: HMCharacteristic
    open fileprivate(set) var triggerValue: TriggerValueType?
    public init(characteristic: HMCharacteristic, triggerValue: TriggerValueType?) {
        self.characteristic = characteristic
        self.triggerValue = triggerValue
        super.init(_nothing: ())
    }
    @preconcurrency open func updateTriggerValue(_ triggerValue: TriggerValueType?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in self.triggerValue = triggerValue }
    }
    open func updateTriggerValue(_ triggerValue: TriggerValueType?) async throws { self.triggerValue = triggerValue }
    open func copy(with zone: NSZone? = nil) -> Any { HMCharacteristicEvent(characteristic: characteristic, triggerValue: triggerValue) }
    open func mutableCopy(with zone: NSZone? = nil) -> Any { HMMutableCharacteristicEvent(characteristic: characteristic, triggerValue: triggerValue) }
}

open class HMMutableCharacteristicEvent<TriggerValueType: NSCopying>: HMCharacteristicEvent<TriggerValueType>, @unchecked Sendable {
    open override var characteristic: HMCharacteristic {
        get { super.characteristic }
        set { super.characteristic = newValue }
    }
    open override var triggerValue: TriggerValueType? {
        get { super.triggerValue }
        set { super.triggerValue = newValue }
    }
}
