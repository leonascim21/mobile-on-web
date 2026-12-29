import Foundation

// MARK: - Elements

/// A button, a stick or a pad. Its values are those an app sets.
open class GCControllerElement: NSObject {
    public enum SystemGestureState: Int, Sendable { case enabled = 0, alwaysReceive, disabled }
    let name: String
    public internal(set) weak var collection: GCControllerElement?
    open var isAnalog: Bool { true }
    open var isBoundToSystemGesture: Bool { false }
    open var preferredSystemGestureState = SystemGestureState.enabled
    open var localizedName: String?
    open var sfSymbolsName: String?
    open var unmappedLocalizedName: String?
    open var unmappedSfSymbolsName: String?
    open var aliases: Set<String> { [name] }

    init(_ name: String) {
        self.name = name
        localizedName = name
        unmappedLocalizedName = name
    }
    var parts: [GCControllerElement] { [] }
    /// Takes over the values of the same element of another controller.
    func copy(_ other: GCControllerElement) {}
}

public typealias GCControllerButtonValueChangedHandler = (GCControllerButtonInput, Float, Bool) -> Void
public typealias GCControllerButtonTouchedChangedHandler = (GCControllerButtonInput, Float, Bool, Bool) -> Void
public typealias GCControllerAxisValueChangedHandler = (GCControllerAxisInput, Float) -> Void
public typealias GCControllerDirectionPadValueChangedHandler = (GCControllerDirectionPad, Float, Float) -> Void
public typealias GCControllerTouchpadHandler = (GCControllerTouchpad, Float, Float, Float, Bool) -> Void

open class GCControllerButtonInput: GCControllerElement {
    open var valueChangedHandler: GCControllerButtonValueChangedHandler?
    open var pressedChangedHandler: GCControllerButtonValueChangedHandler?
    open var touchedChangedHandler: GCControllerButtonTouchedChangedHandler?
    public private(set) var value: Float = 0
    open var isPressed: Bool { value > 0 }
    open var isTouched: Bool { value > 0 }
    open func setValue(_ value: Float) { self.value = min(max(value, 0), 1) }
    override func copy(_ other: GCControllerElement) { if let other = other as? GCControllerButtonInput { value = other.value } }
}

open class GCControllerAxisInput: GCControllerElement {
    open var valueChangedHandler: GCControllerAxisValueChangedHandler?
    public private(set) var value: Float = 0
    open func setValue(_ value: Float) { self.value = min(max(value, -1), 1) }
    override func copy(_ other: GCControllerElement) { if let other = other as? GCControllerAxisInput { value = other.value } }
}

open class GCControllerDirectionPad: GCControllerElement {
    open var valueChangedHandler: GCControllerDirectionPadValueChangedHandler?
    public let xAxis, yAxis: GCControllerAxisInput
    public let up, down, left, right: GCControllerButtonInput

    override init(_ name: String) {
        xAxis = GCControllerAxisInput("\(name) X Axis")
        yAxis = GCControllerAxisInput("\(name) Y Axis")
        up = GCControllerButtonInput("\(name) Up")
        down = GCControllerButtonInput("\(name) Down")
        left = GCControllerButtonInput("\(name) Left")
        right = GCControllerButtonInput("\(name) Right")
        super.init(name)
        parts.forEach { $0.collection = self }
    }
    open func setValueForXAxis(_ xAxis: Float, yAxis: Float) {
        self.xAxis.setValue(xAxis)
        self.yAxis.setValue(yAxis)
        up.setValue(yAxis)
        down.setValue(-yAxis)
        left.setValue(-xAxis)
        right.setValue(xAxis)
    }
    override var parts: [GCControllerElement] { [xAxis, yAxis, up, down, left, right] }
    override func copy(_ other: GCControllerElement) {
        if let other = other as? GCControllerDirectionPad { setValueForXAxis(other.xAxis.value, yAxis: other.yAxis.value) }
    }
}

open class GCDeviceCursor: GCControllerDirectionPad {}

open class GCControllerTouchpad: GCControllerElement {
    public enum TouchState: Int, Sendable { case up = 0, down, moving }
    open var touchDown: GCControllerTouchpadHandler?
    open var touchMoved: GCControllerTouchpadHandler?
    open var touchUp: GCControllerTouchpadHandler?
    open var reportsAbsoluteTouchSurfaceValues = true
    public private(set) var touchState = TouchState.up
    public let button: GCControllerButtonInput
    public let touchSurface: GCControllerDirectionPad

    override init(_ name: String) {
        button = GCControllerButtonInput("\(name) Button")
        touchSurface = GCControllerDirectionPad("\(name) Surface")
        super.init(name)
        parts.forEach { $0.collection = self }
    }
    open func setValueForXAxis(_ xAxis: Float, yAxis: Float, touchDown: Bool, buttonValue: Float) {
        touchSurface.setValueForXAxis(xAxis, yAxis: yAxis)
        button.setValue(buttonValue)
        touchState = !touchDown ? .up : touchState == .up ? .down : .moving
    }
    override var parts: [GCControllerElement] { [button, touchSurface] }
}

public typealias GCDeviceElement = GCControllerElement
public typealias GCDeviceButtonInput = GCControllerButtonInput
public typealias GCDeviceAxisInput = GCControllerAxisInput
public typealias GCDeviceDirectionPad = GCControllerDirectionPad
public typealias GCDeviceTouchpad = GCControllerTouchpad

public let GCInputButtonA = "Button A"
public let GCInputButtonB = "Button B"
public let GCInputButtonX = "Button X"
public let GCInputButtonY = "Button Y"
public let GCInputDirectionPad = "Direction Pad"
public let GCInputLeftThumbstick = "Left Thumbstick"
public let GCInputRightThumbstick = "Right Thumbstick"
public let GCInputLeftShoulder = "Left Shoulder"
public let GCInputRightShoulder = "Right Shoulder"
public let GCInputLeftTrigger = "Left Trigger"
public let GCInputRightTrigger = "Right Trigger"
public let GCInputLeftThumbstickButton = "Left Thumbstick Button"
public let GCInputRightThumbstickButton = "Right Thumbstick Button"
public let GCInputButtonHome = "Button Home"
public let GCInputButtonMenu = "Button Menu"
public let GCInputButtonOptions = "Button Options"
public let GCInputButtonShare = "Button Share"
public let GCInputXboxPaddleOne = "Paddle 1"
public let GCInputXboxPaddleTwo = "Paddle 2"
public let GCInputXboxPaddleThree = "Paddle 3"
public let GCInputXboxPaddleFour = "Paddle 4"
public let GCInputDualShockTouchpadOne = "Touchpad 1"
public let GCInputDualShockTouchpadTwo = "Touchpad 2"
public let GCInputDualShockTouchpadButton = "Touchpad Button"
public let GCInputMicroGamepadDpad = "Direction Pad"
public let GCInputMicroGamepadButtonA = "Button A"
public let GCInputMicroGamepadButtonX = "Button X"
public let GCInputMicroGamepadButtonMenu = "Button Menu"

// MARK: - Profiles

/// Everything a device has to press or to move.
open class GCPhysicalInputProfile: NSObject {
    public internal(set) weak var device: (any GCDevice)?
    open var valueDidChangeHandler: ((GCPhysicalInputProfile, GCControllerElement) -> Void)?
    open var lastEventTimestamp: TimeInterval { 0 }
    open var hasRemappedElements: Bool { false }
    public override required init() { super.init() }

    var parts: [GCControllerElement] { [] }
    private func named<Element: GCControllerElement>(_ type: Element.Type) -> [String: Element] {
        var found: [String: Element] = [:]
        func add(_ parts: [GCControllerElement]) {
            for part in parts {
                if let element = part as? Element { found[part.name] = element }
                add(part.parts)
            }
        }
        add(parts)
        return found
    }
    open var elements: [String: GCControllerElement] { named(GCControllerElement.self) }
    open var buttons: [String: GCControllerButtonInput] { named(GCControllerButtonInput.self) }
    open var axes: [String: GCControllerAxisInput] { named(GCControllerAxisInput.self) }
    open var dpads: [String: GCControllerDirectionPad] { named(GCControllerDirectionPad.self) }
    open var touchpads: [String: GCControllerTouchpad] { named(GCControllerTouchpad.self) }
    open var allElements: Set<GCControllerElement> { Set(elements.values) }
    open var allButtons: Set<GCControllerButtonInput> { Set(buttons.values) }
    open var allAxes: Set<GCControllerAxisInput> { Set(axes.values) }
    open var allDpads: Set<GCControllerDirectionPad> { Set(dpads.values) }
    open var allTouchpads: Set<GCControllerTouchpad> { Set(touchpads.values) }
    open subscript(key: String) -> GCControllerElement? { elements[key] }

    open func mappedElementAlias(forPhysicalInputName inputName: String) -> String { inputName }
    open func mappedPhysicalInputNames(forElementAlias elementAlias: String) -> Set<String> { [elementAlias] }

    /// A copy that keeps the values of now.
    open func capture() -> Self {
        let copy = Self()
        copy.setStateFromPhysicalInput(self)
        return copy
    }
    open func setStateFromPhysicalInput(_ physicalInput: GCPhysicalInputProfile) {
        let others = physicalInput.elements
        for (name, element) in elements { if let other = others[name] { element.copy(other) } }
    }
}

public typealias GCGamepadValueChangedHandler = (GCGamepad, GCControllerElement) -> Void
public typealias GCExtendedGamepadValueChangedHandler = (GCExtendedGamepad, GCControllerElement) -> Void
public typealias GCMicroGamepadValueChangedHandler = (GCMicroGamepad, GCControllerElement) -> Void

open class GCGamepad: GCPhysicalInputProfile {
    open var controller: GCController? { device as? GCController }
    open var valueChangedHandler: GCGamepadValueChangedHandler?
    public let dpad = GCControllerDirectionPad(GCInputDirectionPad)
    public let buttonA = GCControllerButtonInput(GCInputButtonA)
    public let buttonB = GCControllerButtonInput(GCInputButtonB)
    public let buttonX = GCControllerButtonInput(GCInputButtonX)
    public let buttonY = GCControllerButtonInput(GCInputButtonY)
    public let leftShoulder = GCControllerButtonInput(GCInputLeftShoulder)
    public let rightShoulder = GCControllerButtonInput(GCInputRightShoulder)
    override var parts: [GCControllerElement] { [dpad, buttonA, buttonB, buttonX, buttonY, leftShoulder, rightShoulder] }
}

open class GCExtendedGamepad: GCPhysicalInputProfile {
    open var controller: GCController? { device as? GCController }
    open var valueChangedHandler: GCExtendedGamepadValueChangedHandler?
    public let dpad = GCControllerDirectionPad(GCInputDirectionPad)
    public let leftThumbstick = GCControllerDirectionPad(GCInputLeftThumbstick)
    public let rightThumbstick = GCControllerDirectionPad(GCInputRightThumbstick)
    public let buttonA = GCControllerButtonInput(GCInputButtonA)
    public let buttonB = GCControllerButtonInput(GCInputButtonB)
    public let buttonX = GCControllerButtonInput(GCInputButtonX)
    public let buttonY = GCControllerButtonInput(GCInputButtonY)
    public let buttonMenu = GCControllerButtonInput(GCInputButtonMenu)
    public let leftShoulder = GCControllerButtonInput(GCInputLeftShoulder)
    public let rightShoulder = GCControllerButtonInput(GCInputRightShoulder)
    private let options = GCControllerButtonInput(GCInputButtonOptions)
    private let leftStick = GCControllerButtonInput(GCInputLeftThumbstickButton)
    private let rightStick = GCControllerButtonInput(GCInputRightThumbstickButton)
    private lazy var triggers = (left: makeTrigger(GCInputLeftTrigger), right: makeTrigger(GCInputRightTrigger))
    func makeTrigger(_ name: String) -> GCControllerButtonInput { GCControllerButtonInput(name) }

    open var leftTrigger: GCControllerButtonInput { triggers.left }
    open var rightTrigger: GCControllerButtonInput { triggers.right }
    open var buttonHome: GCControllerButtonInput? { nil }
    open var buttonOptions: GCControllerButtonInput? { options }
    open var leftThumbstickButton: GCControllerButtonInput? { leftStick }
    open var rightThumbstickButton: GCControllerButtonInput? { rightStick }
    open func setStateFrom(_ extendedGamepad: GCExtendedGamepad) { setStateFromPhysicalInput(extendedGamepad) }

    override var parts: [GCControllerElement] {
        [
            dpad, leftThumbstick, rightThumbstick, buttonA, buttonB, buttonX, buttonY, buttonMenu, leftShoulder, rightShoulder,
            options, leftStick, rightStick, triggers.left, triggers.right,
        ]
    }
}

open class GCMicroGamepad: GCPhysicalInputProfile {
    open var controller: GCController? { device as? GCController }
    open var valueChangedHandler: GCMicroGamepadValueChangedHandler?
    public let dpad = GCControllerDirectionPad(GCInputMicroGamepadDpad)
    public let buttonA = GCControllerButtonInput(GCInputMicroGamepadButtonA)
    public let buttonX = GCControllerButtonInput(GCInputMicroGamepadButtonX)
    public let buttonMenu = GCControllerButtonInput(GCInputMicroGamepadButtonMenu)
    open var reportsAbsoluteDpadValues = false
    open var allowsRotation = false
    open func setStateFrom(_ microGamepad: GCMicroGamepad) { setStateFromPhysicalInput(microGamepad) }
    override var parts: [GCControllerElement] { [dpad, buttonA, buttonX, buttonMenu] }
}

open class GCDirectionalGamepad: GCMicroGamepad {}

// An app asks whether a controller is one of these.
open class GCDualShockGamepad: GCExtendedGamepad {
    public let touchpadButton: GCControllerButtonInput! = GCControllerButtonInput(GCInputDualShockTouchpadButton)
    public let touchpadPrimary: GCControllerDirectionPad! = GCControllerDirectionPad(GCInputDualShockTouchpadOne)
    public let touchpadSecondary: GCControllerDirectionPad! = GCControllerDirectionPad(GCInputDualShockTouchpadTwo)
    override var parts: [GCControllerElement] { super.parts + [touchpadButton, touchpadPrimary, touchpadSecondary] }
}

open class GCXboxGamepad: GCExtendedGamepad {
    open var buttonShare: GCControllerButtonInput? { nil }
    open var paddleButton1: GCControllerButtonInput? { nil }
    open var paddleButton2: GCControllerButtonInput? { nil }
    open var paddleButton3: GCControllerButtonInput? { nil }
    open var paddleButton4: GCControllerButtonInput? { nil }
}

open class GCDualSenseGamepad: GCExtendedGamepad {
    public let touchpadButton = GCControllerButtonInput(GCInputDualShockTouchpadButton)
    public let touchpadPrimary = GCControllerDirectionPad(GCInputDualShockTouchpadOne)
    public let touchpadSecondary = GCControllerDirectionPad(GCInputDualShockTouchpadTwo)
    override func makeTrigger(_ name: String) -> GCControllerButtonInput { GCDualSenseAdaptiveTrigger(name) }
    open override var leftTrigger: GCDualSenseAdaptiveTrigger { super.leftTrigger as! GCDualSenseAdaptiveTrigger }
    open override var rightTrigger: GCDualSenseAdaptiveTrigger { super.rightTrigger as! GCDualSenseAdaptiveTrigger }
    override var parts: [GCControllerElement] { super.parts + [touchpadButton, touchpadPrimary, touchpadSecondary] }
}

open class GCDualSenseAdaptiveTrigger: GCControllerButtonInput {
    public enum Mode: Int, Sendable { case off = 0, feedback, weapon, vibration, slopeFeedback }
    public private(set) var mode = Mode.off
    open var armPosition: Float { 0 }
    open func setModeOff() { mode = .off }
    open func setModeFeedbackWithStartPosition(_ startPosition: Float, resistiveStrength: Float) { mode = .feedback }
    open func setModeWeaponWithStartPosition(_ startPosition: Float, endPosition: Float, resistiveStrength: Float) { mode = .weapon }
    open func setModeVibrationWithStartPosition(_ startPosition: Float, amplitude: Float, frequency: Float) { mode = .vibration }
    open func setModeSlopeFeedback(startPosition: Float, endPosition: Float, startStrength: Float, endStrength: Float) { mode = .slopeFeedback }
}
