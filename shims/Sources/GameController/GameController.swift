// A browser stand-in for Apple's GameController. No controller, keyboard or mouse is ever connected, as in
// an iPhone simulator that has none: the lists are empty and the notifications are never posted.
@_exported import UIKit
import CoreHaptics

extension NSNotification.Name {
    public static let GCControllerDidConnect = NSNotification.Name("GCControllerDidConnectNotification")
    public static let GCControllerDidDisconnect = NSNotification.Name("GCControllerDidDisconnectNotification")
    public static let GCControllerDidBecomeCurrent = NSNotification.Name("GCControllerDidBecomeCurrentNotification")
    public static let GCControllerDidStopBeingCurrent = NSNotification.Name("GCControllerDidStopBeingCurrentNotification")
    public static let GCKeyboardDidConnect = NSNotification.Name("GCKeyboardDidConnectNotification")
    public static let GCKeyboardDidDisconnect = NSNotification.Name("GCKeyboardDidDisconnectNotification")
    public static let GCMouseDidConnect = NSNotification.Name("GCMouseDidConnectNotification")
    public static let GCMouseDidDisconnect = NSNotification.Name("GCMouseDidDisconnectNotification")
    public static let GCMouseDidBecomeCurrent = NSNotification.Name("GCMouseDidBecomeCurrentNotification")
    public static let GCMouseDidStopBeingCurrent = NSNotification.Name("GCMouseDidStopBeingCurrentNotification")
}

public let GCProductCategoryArcadeStick = "Arcade Stick"
public let GCProductCategoryDualSense = "DualSense"
public let GCProductCategoryDualShock4 = "DualShock 4"
public let GCProductCategoryHID = "HID"
public let GCProductCategoryKeyboard = "Keyboard"
public let GCProductCategoryMFi = "MFi"
public let GCProductCategoryMouse = "Mouse"
public let GCProductCategoryXboxOne = "Xbox One"
public let GCProductCategorySiriRemote1stGen = "Siri Remote (1st Generation)"
public let GCProductCategorySiriRemote2ndGen = "Siri Remote (2nd Generation)"
public let GCProductCategoryControlCenterRemote = "Control Center Remote"
public let GCProductCategoryUniversalElectronicsRemote = "Universal Electronics Remote"
public let GCProductCategoryCoalescedRemote = "Coalesced Remote"

public protocol GCDevice: NSObjectProtocol {
    var handlerQueue: DispatchQueue { get set }
    var vendorName: String? { get }
    var productCategory: String { get }
    var physicalInputProfile: GCPhysicalInputProfile { get }
}

// MARK: - Controllers

public enum GCControllerPlayerIndex: Int, Sendable { case indexUnset = -1, index1, index2, index3, index4 }

/// A controller. The only ones here are those an app makes itself with `withExtendedGamepad()` and `withMicroGamepad()`.
open class GCController: NSObject, GCDevice {
    open class func controllers() -> [GCController] { [] }
    open class var current: GCController? { nil }
    public nonisolated(unsafe) static var shouldMonitorBackgroundEvents = false

    /// Finds nothing, and says so a moment later.
    @preconcurrency open class func startWirelessControllerDiscovery(completionHandler: (@Sendable () -> Void)? = nil) {
        guard let completionHandler else { return }
        DispatchQueue.main.async { completionHandler() }
    }
    open class func startWirelessControllerDiscovery() async {}
    open class func stopWirelessControllerDiscovery() {}

    open class func withExtendedGamepad() -> GCController { GCController(profile: GCExtendedGamepad()) }
    open class func withMicroGamepad() -> GCController { GCController(profile: GCMicroGamepad()) }

    public let physicalInputProfile: GCPhysicalInputProfile
    open var extendedGamepad: GCExtendedGamepad? { physicalInputProfile as? GCExtendedGamepad }
    open var microGamepad: GCMicroGamepad? { physicalInputProfile as? GCMicroGamepad }
    open var gamepad: GCGamepad? { physicalInputProfile as? GCGamepad }
    open var motion: GCMotion? { nil }
    open var battery: GCDeviceBattery? { nil }
    open var light: GCDeviceLight? { nil }
    open var haptics: GCDeviceHaptics? { nil }

    open var handlerQueue = DispatchQueue.main
    open var playerIndex = GCControllerPlayerIndex.indexUnset
    open var controllerPausedHandler: ((GCController) -> Void)?
    open var vendorName: String? { nil }
    open var productCategory: String { "" }
    open var isAttachedToDevice: Bool { false }
    open var isSnapshot: Bool { true }

    /// A copy that keeps the values of now.
    open func capture() -> GCController { GCController(profile: physicalInputProfile.capture()) }

    public override convenience init() { self.init(profile: GCPhysicalInputProfile()) }
    init(profile: GCPhysicalInputProfile) {
        physicalInputProfile = profile
        super.init()
        profile.device = self
    }
}

open class GCDeviceBattery: NSObject {
    public enum State: Int, Sendable { case unknown = -1, discharging, charging, full }
    open var batteryLevel: Float { 0 }
    open var batteryState: State { .unknown }
}

open class GCColor: NSObject, NSCopying {
    public let red: Float, green: Float, blue: Float
    public init(red: Float, green: Float, blue: Float) {
        self.red = red
        self.green = green
        self.blue = blue
    }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? GCColor else { return false }
        return other.red == red && other.green == green && other.blue == blue
    }
    open override var hash: Int { [red, green, blue].hashValue }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class GCDeviceLight: NSObject {
    open var color = GCColor(red: 0, green: 0, blue: 0)
}

public let GCHapticDurationInfinite = Float.greatestFiniteMagnitude

public struct GCHapticsLocality: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let `default` = GCHapticsLocality(rawValue: "Default")
    public static let all = GCHapticsLocality(rawValue: "All")
    public static let handles = GCHapticsLocality(rawValue: "Handles")
    public static let leftHandle = GCHapticsLocality(rawValue: "Left Handle")
    public static let rightHandle = GCHapticsLocality(rawValue: "Right Handle")
    public static let triggers = GCHapticsLocality(rawValue: "Triggers")
    public static let leftTrigger = GCHapticsLocality(rawValue: "Left Trigger")
    public static let rightTrigger = GCHapticsLocality(rawValue: "Right Trigger")
}

open class GCDeviceHaptics: NSObject {
    open var supportedLocalities: Set<GCHapticsLocality> { [] }
    open func createEngine(withLocality locality: GCHapticsLocality) -> CHHapticEngine? { nil }
}

// MARK: - Motion

public struct GCAcceleration: Sendable {
    public var x, y, z: Double
    public init(x: Double, y: Double, z: Double) { (self.x, self.y, self.z) = (x, y, z) }
    public init() { self.init(x: 0, y: 0, z: 0) }
}

public struct GCRotationRate: Sendable {
    public var x, y, z: Double
    public init(x: Double, y: Double, z: Double) { (self.x, self.y, self.z) = (x, y, z) }
    public init() { self.init(x: 0, y: 0, z: 0) }
}

public struct GCQuaternion: Sendable {
    public var x, y, z, w: Double
    public init(x: Double, y: Double, z: Double, w: Double) { (self.x, self.y, self.z, self.w) = (x, y, z, w) }
    public init() { self.init(x: 0, y: 0, z: 0, w: 0) }
}

public struct GCEulerAngles: Sendable {
    public var pitch, yaw, roll: Double
    public init(pitch: Double, yaw: Double, roll: Double) { (self.pitch, self.yaw, self.roll) = (pitch, yaw, roll) }
    public init() { self.init(pitch: 0, yaw: 0, roll: 0) }
}

public typealias GCMotionValueChangedHandler = (GCMotion) -> Void

open class GCMotion: NSObject {
    open var controller: GCController? { nil }
    open var valueChangedHandler: GCMotionValueChangedHandler?
    open var sensorsRequireManualActivation: Bool { false }
    open var sensorsActive = false
    open var hasAttitude: Bool { false }
    open var hasRotationRate: Bool { false }
    open var hasAttitudeAndRotationRate: Bool { false }
    open var hasGravityAndUserAcceleration: Bool { false }
    public private(set) var gravity = GCAcceleration()
    public private(set) var userAcceleration = GCAcceleration()
    public private(set) var acceleration = GCAcceleration()
    public private(set) var attitude = GCQuaternion(x: 0, y: 0, z: 0, w: 1)
    public private(set) var rotationRate = GCRotationRate()
    open func setGravity(_ gravity: GCAcceleration) { self.gravity = gravity }
    open func setUserAcceleration(_ userAcceleration: GCAcceleration) { self.userAcceleration = userAcceleration }
    open func setAcceleration(_ acceleration: GCAcceleration) { self.acceleration = acceleration }
    open func setAttitude(_ attitude: GCQuaternion) { self.attitude = attitude }
    open func setRotationRate(_ rotationRate: GCRotationRate) { self.rotationRate = rotationRate }
    open func setStateFrom(_ motion: GCMotion) {
        (gravity, userAcceleration, acceleration) = (motion.gravity, motion.userAcceleration, motion.acceleration)
        (attitude, rotationRate) = (motion.attitude, motion.rotationRate)
    }
}

// MARK: - Keyboard and mouse

/// All hardware keyboards as one. There is none here, though the keys of a computer still type into text fields.
open class GCKeyboard: NSObject, GCDevice {
    open class var coalesced: GCKeyboard? { nil }
    open var keyboardInput: GCKeyboardInput? { nil }
    open var handlerQueue = DispatchQueue.main
    open var vendorName: String? { nil }
    open var productCategory: String { GCProductCategoryKeyboard }
    public let physicalInputProfile = GCPhysicalInputProfile()
}

public typealias GCKeyboardValueChangedHandler = (GCKeyboardInput, GCControllerButtonInput, GCKeyCode, Bool) -> Void

open class GCKeyboardInput: GCPhysicalInputProfile {
    open var keyChangedHandler: GCKeyboardValueChangedHandler?
    open var isAnyKeyPressed: Bool { false }
    open func button(forKeyCode code: GCKeyCode) -> GCControllerButtonInput? { nil }
}

open class GCMouse: NSObject, GCDevice {
    open class func mice() -> [GCMouse] { [] }
    open class var current: GCMouse? { nil }
    open var mouseInput: GCMouseInput? { nil }
    open var handlerQueue = DispatchQueue.main
    open var vendorName: String? { nil }
    open var productCategory: String { GCProductCategoryMouse }
    public let physicalInputProfile = GCPhysicalInputProfile()
}

public typealias GCMouseMoved = (GCMouseInput, Float, Float) -> Void

open class GCMouseInput: GCPhysicalInputProfile {
    open var mouseMovedHandler: GCMouseMoved?
    public let scroll = GCDeviceCursor("Scroll")
    public let leftButton = GCControllerButtonInput("Left Button")
    open var rightButton: GCControllerButtonInput? { nil }
    open var middleButton: GCControllerButtonInput? { nil }
    open var auxiliaryButtons: [GCControllerButtonInput]? { nil }
    override var parts: [GCControllerElement] { [scroll, leftButton] }
}

// MARK: - Views

/// A screen that can keep a controller's buttons from moving the focus. As there is no controller, it is a plain one.
@preconcurrency @MainActor
open class GCEventViewController: UIViewController {
    open var controllerUserInteractionEnabled = false
}

public struct GCUIEventTypes: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let gamepad = GCUIEventTypes(rawValue: 1)
}

@preconcurrency @MainActor
open class GCEventInteraction: NSObject, UIInteraction {
    open var handledEventTypes: GCUIEventTypes = []
    open var receivesEventsInView = false
    public private(set) weak var view: UIView?
    public override init() { super.init() }
    open func didMove(to view: UIView?) { self.view = view }
}

open class GCGameControllerActivationContext: NSObject {
    open var previousApplicationBundleID: String? { nil }
}

@preconcurrency @MainActor
public protocol GCGameControllerSceneDelegate: AnyObject {
    func scene(_ scene: UIScene, didActivateGameControllerWith context: GCGameControllerActivationContext)
}
