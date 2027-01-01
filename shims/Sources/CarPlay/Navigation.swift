// CarPlay's map, trips and guidance. A trip can be planned and started; nothing is shown and nobody taps.
import CoreLocation
import Foundation
import MapKit
import UIKit

public struct CPLocationCoordinate3D: Sendable {
    public var latitude: CLLocationDegrees = 0
    public var longitude: CLLocationDegrees = 0
    public var altitude: CLLocationDistance = 0
    public init() {}
    public init(latitude: CLLocationDegrees, longitude: CLLocationDegrees, altitude: CLLocationDistance) {
        self.latitude = latitude
        self.longitude = longitude
        self.altitude = altitude
    }
}

open class CPNavigationWaypoint: NSObject, @unchecked Sendable {
    public let centerPoint: CPLocationCoordinate3D
    public let locationThreshold: Measurement<UnitLength>?
    public let nameVariants: [String]
    public let addressVariants: [String]
    public let entryPoints: [CPLocationCoordinate3D]
    public let timeZone: TimeZone?
    let mapItem: MKMapItem?
    open var name: String? { nameVariants.first }
    open var address: String? { addressVariants.first }

    init(_ centerPoint: CPLocationCoordinate3D, _ threshold: Measurement<UnitLength>?, _ names: [String], _ addresses: [String], _ entryPoints: [CPLocationCoordinate3D], _ timeZone: TimeZone?, _ mapItem: MKMapItem?) {
        self.centerPoint = centerPoint
        locationThreshold = threshold
        nameVariants = names
        addressVariants = addresses
        self.entryPoints = entryPoints
        self.timeZone = timeZone
        self.mapItem = mapItem
        super.init()
    }
    public convenience init(centerPoint: CPLocationCoordinate3D, locationThreshold: Measurement<UnitLength>?, name: String?, address: String?, entryPoints: [CPLocationCoordinate3D], timeZone: TimeZone?) {
        self.init(centerPoint, locationThreshold, [name].compactMap { $0 }, [address].compactMap { $0 }, entryPoints, timeZone, nil)
    }
    public convenience init(centerPoint: CPLocationCoordinate3D, locationThreshold: Measurement<UnitLength>?, nameVariants: [String], addressVariants: [String], entryPoints: [CPLocationCoordinate3D], timeZone: TimeZone?) {
        self.init(centerPoint, locationThreshold, nameVariants, addressVariants, entryPoints, timeZone, nil)
    }
    public convenience init(mapItem: MKMapItem, locationThreshold: Measurement<UnitLength>?, entryPoints: [CPLocationCoordinate3D]) {
        let place = mapItem.placemark.coordinate
        self.init(CPLocationCoordinate3D(latitude: place.latitude, longitude: place.longitude, altitude: 0), locationThreshold, [mapItem.name].compactMap { $0 }, [], entryPoints, mapItem.timeZone, mapItem)
    }
}

open class CPTrip: NSObject, @unchecked Sendable {
    public let originWaypoint: CPNavigationWaypoint
    public let destinationWaypoint: CPNavigationWaypoint
    public let routeChoices: [CPRouteChoice]
    open var userInfo: Any?
    open var destinationNameVariants: [String]?
    open var hasShareableDestination = false
    open var routeSegmentsAvailableForRegion = false
    public init(originWaypoint origin: CPNavigationWaypoint, destinationWaypoint destination: CPNavigationWaypoint, routeChoices: [CPRouteChoice]) {
        originWaypoint = origin
        destinationWaypoint = destination
        self.routeChoices = routeChoices
        super.init()
    }
    public convenience init(origin: MKMapItem, destination: MKMapItem, routeChoices: [CPRouteChoice]) {
        self.init(
            originWaypoint: CPNavigationWaypoint(mapItem: origin, locationThreshold: nil, entryPoints: []),
            destinationWaypoint: CPNavigationWaypoint(mapItem: destination, locationThreshold: nil, entryPoints: []), routeChoices: routeChoices
        )
    }
    open var origin: MKMapItem { item(originWaypoint) }
    open var destination: MKMapItem { item(destinationWaypoint) }
    private func item(_ waypoint: CPNavigationWaypoint) -> MKMapItem {
        if let item = waypoint.mapItem { return item }
        let item = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: waypoint.centerPoint.latitude, longitude: waypoint.centerPoint.longitude)))
        item.name = waypoint.name
        return item
    }
}

open class CPLane: NSObject, NSCopying, @unchecked Sendable {
    public private(set) var angles: [Measurement<UnitAngle>] = []
    public private(set) var highlightedAngle: Measurement<UnitAngle>?
    open var status = CPLaneStatus.notGood
    public override init() { super.init() }
    public init(angles: [Measurement<UnitAngle>]) {
        self.angles = angles
        super.init()
    }
    public init(angles: [Measurement<UnitAngle>], highlightedAngle: Measurement<UnitAngle>, isPreferred preferred: Bool) {
        self.angles = angles
        self.highlightedAngle = highlightedAngle
        status = preferred ? .preferred : .good
        super.init()
    }
    open var primaryAngle: Measurement<UnitAngle> {
        get { highlightedAngle ?? angles.first ?? Measurement(value: 0, unit: .degrees) }
        set { highlightedAngle = newValue }
    }
    open var secondaryAngles: [Measurement<UnitAngle>] {
        get { angles }
        set { angles = newValue }
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CPLane(angles: angles)
        copy.highlightedAngle = highlightedAngle
        copy.status = status
        return copy
    }
}

@preconcurrency @MainActor
open class CPRouteDetail: NSObject {
    let symbolName: String
    let value: String
    open var symbolTintColor: UIColor?
    init(_ symbolName: String, _ value: String) {
        self.symbolName = symbolName
        self.value = value
        super.init()
    }
    public convenience init(symbolName: String, value: String) { self.init(symbolName, value) }
    public convenience init(info: String) { self.init("info.circle", info) }
    public convenience init(warning: String) { self.init("exclamationmark.triangle", warning) }
    public convenience init(parking: String) { self.init("parkingsign", parking) }
    public convenience init(hov hovInfo: String) { self.init("person.2", hovInfo) }
    public convenience init(rating: Double) { self.init("star", "\(rating)") }
    public convenience init(trafficLights: Int) { self.init("light.beacon.max", "\(trafficLights)") }
    public convenience init(batteryLevel: Double) { self.init("battery.100", "\(Int(batteryLevel * 100))%") }
    public convenience init(ecoScore value: Double) { self.init("leaf", "\(value)") }
    public convenience init(tollAmount value: Double, locale: Locale) { self.init("creditcard", value.formatted(.currency(code: locale.currency?.identifier ?? "USD"))) }
    public convenience init(carbonFootprint: Measurement<UnitMass>) { self.init("carbon.dioxide.cloud", Self.text(carbonFootprint)) }
    public convenience init(emissions: Measurement<UnitMass>) { self.init("carbon.dioxide.cloud", Self.text(emissions)) }
    public convenience init(fuelMass: Measurement<UnitMass>) { self.init("fuelpump", Self.text(fuelMass)) }
    public convenience init(fuelLevel: Measurement<UnitVolume>) { self.init("fuelpump", Self.text(fuelLevel)) }
    public convenience init(fuelEnergy: Measurement<UnitEnergy>) { self.init("fuelpump", Self.text(fuelEnergy)) }
    public convenience init(kilowattHours: Measurement<UnitEnergy>) { self.init("bolt", Self.text(kilowattHours)) }
    private static func text<U: Unit>(_ measurement: Measurement<U>) -> String { "\(measurement.value) \(measurement.unit.symbol)" }
}

@preconcurrency @MainActor
open class CPNavigationAlert: NSObject {
    public private(set) var titleVariants: [String]
    public private(set) var subtitleVariants: [String]
    public private(set) var image: UIImage?
    public private(set) var imageSet: CPImageSet?
    public private(set) var avatarImage: UIImage?
    public private(set) var alertImage: UIImage?
    public private(set) var actions: [CPAlertAction]
    public private(set) var duration: TimeInterval
    open var showsCloseButton = false
    open var primaryAction: CPAlertAction { actions.first ?? CPAlertAction(title: "", style: .cancel) { _ in } }
    open var secondaryAction: CPAlertAction? { actions.dropFirst().first }
    open class var maximumActionsCount: Int { 2 }
    open class var maximumAlertImageSize: CGSize { CGSize(width: 120, height: 120) }
    open class var maximumAvatarImageSize: CGSize { CGSize(width: 44, height: 44) }

    init(_ titles: [String], _ subtitles: [String]?, _ actions: [CPAlertAction], _ duration: TimeInterval) {
        titleVariants = titles
        subtitleVariants = subtitles ?? []
        self.actions = actions
        self.duration = duration
        super.init()
    }
    public convenience init(titleVariants: [String], subtitleVariants: [String]?, image: UIImage?, primaryAction: CPAlertAction, secondaryAction: CPAlertAction?, duration: TimeInterval) {
        self.init(titleVariants, subtitleVariants, [primaryAction, secondaryAction].compactMap { $0 }, duration)
        self.image = image
    }
    public convenience init(titleVariants: [String], subtitleVariants: [String]?, imageSet: CPImageSet?, primaryAction: CPAlertAction, secondaryAction: CPAlertAction?, duration: TimeInterval) {
        self.init(titleVariants, subtitleVariants, [primaryAction, secondaryAction].compactMap { $0 }, duration)
        self.imageSet = imageSet
    }
    public convenience init(titleVariants: [String], subtitleVariants: [String], avatarImage: UIImage?, alertImage: UIImage?, actions: [CPAlertAction], duration: TimeInterval) {
        self.init(titleVariants, subtitleVariants, actions, duration)
        self.avatarImage = avatarImage
        self.alertImage = alertImage
    }
    open func updateTitleVariants(_ newTitleVariants: [String], subtitleVariants newSubtitleVariants: [String]) {
        titleVariants = newTitleVariants
        subtitleVariants = newSubtitleVariants
    }
}
public var CPNavigationAlertMinimumDuration: TimeInterval { 5 }

// MARK: - The map

@preconcurrency @MainActor
open class CPMapTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    public override init() { super.init() }
    open weak var mapDelegate: (any CPMapTemplateDelegate)?
    open var guidanceBackgroundColor = UIColor.black
    open var tripEstimateStyle = CPTripEstimateStyle.dark
    open var automaticallyHidesNavigationBar = true
    open var hidesButtonsWithNavigationBar = true
    open var mapButtons: [CPMapButton] = []
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    open var backButton: CPBarButton?
    public private(set) var isPanningInterfaceVisible = false
    public private(set) var currentNavigationAlert: CPNavigationAlert?

    open func showPanningInterface(animated: Bool) {
        guard !isPanningInterfaceVisible else { return }
        isPanningInterfaceVisible = true
        mapDelegate?.mapTemplateDidShowPanningInterface(self)
    }
    open func dismissPanningInterface(animated: Bool) {
        guard isPanningInterfaceVisible else { return }
        mapDelegate?.mapTemplateWillDismissPanningInterface(self)
        isPanningInterfaceVisible = false
        mapDelegate?.mapTemplateDidDismissPanningInterface(self)
    }
    open func present(navigationAlert: CPNavigationAlert, animated: Bool) {
        guard currentNavigationAlert == nil else { return }
        mapDelegate?.mapTemplate(self, willShow: navigationAlert)
        currentNavigationAlert = navigationAlert
        mapDelegate?.mapTemplate(self, didShow: navigationAlert)
    }
    open func dismissNavigationAlert(animated: Bool, completion: @escaping (Bool) -> Void) {
        let alert = currentNavigationAlert
        if let alert { mapDelegate?.mapTemplate(self, willDismiss: alert, dismissalContext: .systemDismissed) }
        currentNavigationAlert = nil
        DispatchQueue.main.async {
            if let alert { self.mapDelegate?.mapTemplate(self, didDismiss: alert, dismissalContext: .systemDismissed) }
            completion(alert != nil)
        }
    }
    open func showTripPreviews(_ tripPreviews: [CPTrip], textConfiguration: CPTripPreviewTextConfiguration?) {}
    open func showTripPreviews(_ tripPreviews: [CPTrip], selectedTrip: CPTrip?, textConfiguration: CPTripPreviewTextConfiguration?) {}
    open func showRouteChoicesPreview(for tripPreview: CPTrip, textConfiguration: CPTripPreviewTextConfiguration?) {}
    open func hideTripPreviews() {}
    open func updateEstimates(_ estimates: CPTravelEstimates, for trip: CPTrip) {}
    open func update(_ estimates: CPTravelEstimates, for trip: CPTrip, with timeRemainingColor: CPTimeRemainingColor) {}
    open func startNavigationSession(for trip: CPTrip) -> CPNavigationSession { CPNavigationSession(trip: trip) }
}

@preconcurrency @MainActor
open class CPNavigationSession: NSObject {
    public let trip: CPTrip
    open var maneuverState = CPManeuverState.continue
    open var upcomingManeuvers: [CPManeuver] = []
    open var currentLaneGuidance: CPLaneGuidance?
    open var currentRoadNameVariants: [String] = []
    public private(set) var routeSegments: [CPRouteSegment] = []
    private var segment: CPRouteSegment?
    open var isRouteSharingEnabled: Bool { false }
    open var isRouteSharingSupported: Bool { false }
    init(trip: CPTrip) {
        self.trip = trip
        super.init()
    }
    open var currentSegment: CPRouteSegment {
        get { segment ?? routeSegments.first ?? CPRouteSegment(
            origin: trip.originWaypoint, destination: trip.destinationWaypoint, maneuvers: [], laneGuidances: [], currentManeuvers: [], currentLaneGuidance: CPLaneGuidance(),
            tripTravelEstimates: .none, maneuverTravelEstimates: .none, coordinates: []
        ) }
        set { segment = newValue }
    }
    open func add(_ maneuvers: [CPManeuver]) { upcomingManeuvers += maneuvers }
    open func add(_ laneGuidances: [CPLaneGuidance]) {}
    open func addRouteSegments(_ routeSegments: [CPRouteSegment]) { self.routeSegments += routeSegments }
    open func updateEstimates(_ estimates: CPTravelEstimates, for maneuver: CPManeuver) { maneuver.initialTravelEstimates = estimates }
    open func pauseTrip(for reason: PauseReason, description: String?) {}
    open func pauseTrip(for reason: PauseReason, description: String?, turnCardColor: UIColor?) {}
    open func resumeTrip(updatedRouteInformation routeInformation: CPRouteInformation) {
        upcomingManeuvers = routeInformation.currentManeuvers
        currentLaneGuidance = routeInformation.currentLaneGuidance
    }
    open func resumeTrip(updatedRouteSegments routeSegments: [CPRouteSegment], currentSegment: CPRouteSegment, rerouteReason: CPRerouteReason) {
        self.routeSegments = routeSegments
        segment = currentSegment
    }
    open func finishTrip() {}
    open func cancelTrip() {}
}
extension CPTravelEstimates {
    static var none: CPTravelEstimates { CPTravelEstimates(distanceRemaining: Measurement(value: 0, unit: .meters), timeRemaining: 0) }
}
