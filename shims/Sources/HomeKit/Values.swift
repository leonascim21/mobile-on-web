import Foundation

// The values of characteristics that are a choice.

public enum HMCharacteristicValueChargingState: Int, Sendable { case none = 0, inProgress, notChargeable }
public enum HMCharacteristicValueContactState: Int, Sendable { case detected = 0, none }
public enum HMCharacteristicValueBatteryStatus: Int, Sendable { case normal = 0, low }
public enum HMCharacteristicValueInputEvent: Int, Sendable { case singlePress = 0, doublePress, longPress }
public enum HMCharacteristicValuePowerModeSelection: Int, Sendable { case show = 0, hide }
public enum HMCharacteristicValueTemperatureUnit: Int, Sendable { case celsius = 0, fahrenheit }
public enum HMCharacteristicValueHeatingCooling: Int, Sendable { case off = 0, heat, cool, auto }
public enum HMCharacteristicValueCurrentHeatingCooling: Int, Sendable { case off = 0, heat, cool }
public enum HMCharacteristicValueTargetHeaterCoolerState: Int, Sendable { case automatic = 0, heat, cool }
public enum HMCharacteristicValueCurrentHeaterCoolerState: Int, Sendable { case inactive = 0, idle, heating, cooling }
public enum HMCharacteristicValueCurrentHumidifierDehumidifierState: Int, Sendable { case inactive = 0, idle, humidifying, dehumidifying }
public enum HMCharacteristicValueTargetHumidifierDehumidifierState: Int, Sendable { case automatic = 0, humidify, dehumidify }
public enum HMCharacteristicValueAirQuality: Int, Sendable { case unknown = 0, excellent, good, fair, inferior, poor }
public enum HMCharacteristicValueAirParticulateSize: Int, Sendable { case size2_5 = 0, size10 }
public enum HMCharacteristicValueSmokeDetectionStatus: Int, Sendable { case none = 0, detected }
public enum HMCharacteristicValueCarbonDioxideDetectionStatus: Int, Sendable { case notDetected = 0, detected }
public enum HMCharacteristicValueCarbonMonoxideDetectionStatus: Int, Sendable { case notDetected = 0, detected }
public enum HMCharacteristicValueCurrentFanState: Int, Sendable { case inactive = 0, idle, active }
public enum HMCharacteristicValueTargetFanState: Int, Sendable { case manual = 0, automatic }
public enum HMCharacteristicValueRotationDirection: Int, Sendable { case clockwise = 0, counterClockwise }
public enum HMCharacteristicValueSwingMode: Int, Sendable { case disabled = 0, enabled }
public enum HMCharacteristicValueCurrentAirPurifierState: Int, Sendable { case inactive = 0, idle, active }
public enum HMCharacteristicValueTargetAirPurifierState: Int, Sendable { case manual = 0, automatic }
public enum HMCharacteristicValueFilterChange: Int, Sendable { case notNeeded = 0, needed }
public enum HMCharacteristicValueValveType: Int, Sendable { case genericValve = 0, irrigation, showerHead, waterFaucet }
public enum HMCharacteristicValueLeakStatus: Int, Sendable { case none = 0, detected }
public enum HMCharacteristicValueDoorState: Int, Sendable { case open = 0, closed, opening, closing, stopped }
public enum HMCharacteristicValueTargetDoorState: Int, Sendable { case open = 0, closed }
public enum HMCharacteristicValuePositionState: Int, Sendable { case closing = 0, opening, stopped }
public enum HMCharacteristicValueJammedStatus: Int, Sendable { case none = 0, jammed }
public enum HMCharacteristicValueSlatType: Int, Sendable { case horizontal = 0, vertical }
public enum HMCharacteristicValueCurrentSlatState: Int, Sendable { case stationary = 0, jammed, oscillating }
public enum HMCharacteristicValueLockMechanismLastKnownAction: Int, Sendable {
    case securedUsingPhysicalMovementInterior = 0, unsecuredUsingPhysicalMovementInterior, securedUsingPhysicalMovementExterior
    case unsecuredUsingPhysicalMovementExterior, securedWithKeypad, unsecuredWithKeypad, securedRemotely, unsecuredRemotely
    case securedWithAutomaticSecureTimeout, securedUsingPhysicalMovement, unsecuredUsingPhysicalMovement
}
public enum HMCharacteristicValueLockPhysicalControlsState: Int, Sendable { case notLocked = 0, locked }
public enum HMCharacteristicValueLockMechanismState: Int, Sendable { case unsecured = 0, secured, jammed, unknown }
public enum HMCharacteristicValueTargetLockMechanismState: Int, Sendable { case unsecured = 0, secured }
public enum HMCharacteristicValueRemoteKey: Int, Sendable {
    case rewind = 0, fastForward, nextTrack, previousTrack, arrowUp, arrowDown, arrowLeft, arrowRight, select, back, exit, playPause
    case info = 15, home, play, pause, menu
}
public enum HMCharacteristicValueCurrentSecuritySystemState: Int, Sendable { case stayArm = 0, awayArm, nightArm, disarmed, triggered }
public enum HMCharacteristicValueTargetSecuritySystemState: Int, Sendable { case stayArm = 0, awayArm, nightArm, disarm }
public enum HMCharacteristicValueOccupancyStatus: Int, Sendable { case notOccupied = 0, occupied }
public enum HMCharacteristicValueSecuritySystemAlarmType: Int, Sendable { case noAlarm = 0, unknown }
public enum HMCharacteristicValueVolumeSelector: Int, Sendable { case volumeIncrement = 0, volumeDecrement }
public enum HMCharacteristicValueVolumeControlType: Int, Sendable { case none = 0, relative, relativeWithCurrent, absolute }
public enum HMCharacteristicValueClosedCaptions: Int, Sendable { case disabled = 0, enabled }
public enum HMCharacteristicValuePictureMode: Int, Sendable {
    case standard = 1, calibrated, dark, vivid, game, computer, custom1, custom2, custom3, movie, bright, photo, sport, night
}
public enum HMCharacteristicValueActivationState: Int, Sendable { case inactive = 0, active }
public enum HMCharacteristicValueTamperedStatus: Int, Sendable { case none = 0, tampered }
public enum HMCharacteristicValueStatusFault: Int, Sendable { case noFault = 0, generalFault }
public enum HMCharacteristicValueUsageState: Int, Sendable { case notInUse = 0, inUse }
public enum HMCharacteristicValueConfigurationState: Int, Sendable { case notConfigured = 0, configured }
public enum HMCharacteristicValueProgramMode: Int, Sendable { case notScheduled = 0, scheduled, scheduleOverriddenToManual }
public enum HMCharacteristicValueWiFiSatelliteStatus: Int, Sendable { case unknown = 0, connected, notConnected }
public enum HMCharacteristicValueTargetMediaState: Int, Sendable { case play = 0, pause, stop }
public enum HMCharacteristicValueRouterStatus: Int, Sendable { case ready = 0, notReady }
public enum HMCharacteristicValueCurrentMediaState: Int, Sendable { case playing = 0, paused, stopped, unknown, loading, interrupted }
public enum HMCharacteristicValueCurrentVisibilityState: Int, Sendable { case shown = 0, hidden, connected, alwaysShown }
public enum HMCharacteristicValueTargetVisibilityState: Int, Sendable { case show = 0, hide }
public enum HMCharacteristicValueLabelNamespace: Int, Sendable { case dot = 0, numeral }
public enum HMCharacteristicValueInputDeviceType: Int, Sendable { case other = 0, tv, recording, tuner, playback, audioSystem, none }
public enum HMCharacteristicValueInputSourceType: Int, Sendable {
    case other = 0, homeScreen, tuner, hdmi, compositeVideo, sVideo, componentVideo, dvi, airPlay, usb, application
}
