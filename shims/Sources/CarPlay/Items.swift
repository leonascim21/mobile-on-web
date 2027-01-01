// The values and items that CarPlay's templates are made of.
import CoreMedia
import Foundation
import MapKit
import UIKit

public enum CPAssistantCellActionType: Int, Sendable {
    case playMedia = 0, startCall
}

public enum CPBarButtonStyle: Int, Sendable {
    case none = 0, rounded
}

public struct CPContentStyle: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let light = CPContentStyle(rawValue: 1)
    public static let dark = CPContentStyle(rawValue: 2)
}

public enum CPInformationTemplateLayout: Int, Sendable {
    case leading = 0, twoColumn
}

public enum CPInstrumentClusterSetting: UInt, Sendable {
    case unspecified = 0, enabled, disabled, userPreference
}

public enum CPJunctionType: UInt, Sendable {
    case intersection = 0, roundabout
}

public enum CPLaneStatus: Int, Sendable {
    case notGood = 0, good, preferred
}

public struct CPLimitableUserInterface: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let keyboard = CPLimitableUserInterface(rawValue: 1)
    public static let lists = CPLimitableUserInterface(rawValue: 2)
}

public enum CPListItemAccessoryType: Int, Sendable {
    case none = 0, disclosureIndicator, cloud
}

public enum CPListItemPlayingIndicatorLocation: Int, Sendable {
    case leading = 0, trailing
}

public struct CPManeuverDisplayStyle: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let leadingSymbol = CPManeuverDisplayStyle(rawValue: 1)
    public static let trailingSymbol = CPManeuverDisplayStyle(rawValue: 2)
    public static let symbolOnly = CPManeuverDisplayStyle(rawValue: 4)
    public static let instructionOnly = CPManeuverDisplayStyle(rawValue: 8)
}

public enum CPManeuverState: Int, Sendable {
    case `continue` = 0, initial, prepare, execute
}

public enum CPManeuverType: UInt, Sendable {
    case noTurn = 0, leftTurn, rightTurn, straightAhead, uTurn, followRoad, enterRoundabout, exitRoundabout, offRamp, onRamp, arriveEndOfNavigation, startRoute, arriveAtDestination, keepLeft, keepRight, enter_Ferry, exitFerry, changeFerry, startRouteWithUTurn, uTurnAtRoundabout, leftTurnAtEnd, rightTurnAtEnd, highwayOffRampLeft, highwayOffRampRight, arriveAtDestinationLeft, arriveAtDestinationRight, uTurnWhenPossible, arriveEndOfDirections, roundaboutExit1, roundaboutExit2, roundaboutExit3, roundaboutExit4, roundaboutExit5, roundaboutExit6, roundaboutExit7, roundaboutExit8, roundaboutExit9, roundaboutExit10, roundaboutExit11, roundaboutExit12, roundaboutExit13, roundaboutExit14, roundaboutExit15, roundaboutExit16, roundaboutExit17, roundaboutExit18, roundaboutExit19, sharpLeftTurn, sharpRightTurn, slightLeftTurn, slightRightTurn, changeHighway, changeHighwayLeft, changeHighwayRight
}

public enum CPMessageLeadingItem: Int, Sendable {
    case none = 0, pin, star
}

public enum CPMessageTrailingItem: Int, Sendable {
    case none = 0, mute
}

public enum CPRerouteReason: Int, Sendable {
    case unknown = 0, missedTurn, offline, alternateRoute, waypointModified, mandated
}

public enum CPRouteSource: UInt, Sendable {
    case sourceInactive = 0, sourceiOSUnchanged, sourceiOSRouteModified, sourceiOSRouteDestinationsModified, sourceiOSDestinationsOnly, sourceVehicle
}

public enum CPTextButtonStyle: Int, Sendable {
    case normal = 0, cancel, confirm
}

public enum CPTimeRemainingColor: UInt, Sendable {
    case `default` = 0, green, orange, red
}

public enum CPTrafficSide: UInt, Sendable {
    case right = 0, left
}

public enum CPTripEstimateStyle: UInt, Sendable {
    case light = 0, dark
}

extension CPAlertAction {
    public enum Style: UInt, Sendable {
        case `default` = 0, cancel, destructive
    }
}

extension CPBarButton {
    public enum `Type`: UInt, Sendable {
        case text = 0, image
    }
}

extension CPListItem {
    public enum AssistantCellPosition: Int, Sendable {
        case top = 0, bottom
    }
}

extension CPListItem {
    public enum AssistantCellVisibility: Int, Sendable {
        case off = 0, whileLimitedUIActive, always
    }
}

extension CPMapTemplate {
    public struct PanDirection: OptionSet, Sendable {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let left = PanDirection(rawValue: 1)
        public static let right = PanDirection(rawValue: 2)
        public static let up = PanDirection(rawValue: 4)
        public static let down = PanDirection(rawValue: 8)
    }
}

extension CPNavigationAlert {
    public enum DismissalContext: UInt, Sendable {
        case timeout = 0, userDismissed, systemDismissed
    }
}

extension CPNavigationSession {
    public enum PauseReason: UInt, Sendable {
        case arrived = 1, loading, locating, rerouting, proceedToRoute
    }
}

@preconcurrency @MainActor
open class CPActionSheetTemplate: CPTemplate {
    public internal(set) var actions: [CPAlertAction] = []
    public internal(set) var message: String?
    public internal(set) var title: String?
    public init(title: String?, message: String?, actions: [CPAlertAction]) {
        self.title = title
        self.message = message
        self.actions = actions
        super.init()
    }
}

@preconcurrency @MainActor
open class CPAlertTemplate: CPTemplate {
    open class var maximumActionCount: Int { 2 }
    public internal(set) var actions: [CPAlertAction] = []
    public internal(set) var titleVariants: [String] = []
    public init(titleVariants: [String], actions: [CPAlertAction]) {
        self.titleVariants = titleVariants
        self.actions = actions
        super.init()
    }
}

open class CPAssistantCellConfiguration: NSObject, @unchecked Sendable {
    public internal(set) var assistantAction: CPAssistantCellActionType
    public internal(set) var position: CPListItem.AssistantCellPosition
    public internal(set) var visibility: CPListItem.AssistantCellVisibility
    public init(position: CPListItem.AssistantCellPosition, visibility: CPListItem.AssistantCellVisibility, assistantAction: CPAssistantCellActionType) {
        self.position = position
        self.visibility = visibility
        self.assistantAction = assistantAction
        super.init()
    }
}

open class CPButton: NSObject, @unchecked Sendable {
    public internal(set) var image: UIImage?
    open var isEnabled: Bool = true
    open var title: String?
    let handler: ((CPButton) -> Void)?
    public init(image: UIImage, handler: ((CPButton) -> Void)? = nil) {
        self.image = image
        self.handler = handler
        super.init()
    }
}

open class CPContact: NSObject, @unchecked Sendable {
    open var actions: [CPButton]?
    open var image: UIImage
    open var informativeText: String?
    open var name: String = ""
    open var subtitle: String?
    public init(name: String, image: UIImage) {
        self.name = name
        self.image = image
        super.init()
    }
}

@preconcurrency @MainActor
open class CPContactTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    open var contact: CPContact
    open var backButton: CPBarButton?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    public init(contact: CPContact) {
        self.contact = contact
        super.init()
    }
}

open class CPDashboardButton: NSObject, @unchecked Sendable {
    public internal(set) var image: UIImage
    public internal(set) var subtitleVariants: [String] = []
    public internal(set) var titleVariants: [String] = []
    let handler: ((CPDashboardButton) -> Void)?
    public init(titleVariants: [String], subtitleVariants: [String], image: UIImage, handler: ((CPDashboardButton) -> Void)? = nil) {
        self.titleVariants = titleVariants
        self.subtitleVariants = subtitleVariants
        self.image = image
        self.handler = handler
        super.init()
    }
}

open class CPDashboardController: NSObject, @unchecked Sendable {
    open var shortcutButtons: [CPDashboardButton] = []
}

open class CPGridButton: NSObject, @unchecked Sendable {
    public internal(set) var image: UIImage
    open var isEnabled: Bool = true
    public internal(set) var messageConfiguration: CPMessageGridItemConfiguration?
    public internal(set) var titleVariants: [String] = []
    let handler: ((CPGridButton) -> Void)?
    public init(titleVariants: [String], image: UIImage, handler: ((CPGridButton) -> Void)? = nil) {
        self.titleVariants = titleVariants
        self.image = image
        self.handler = handler
        super.init()
    }
    public init(titleVariants: [String], image: UIImage, messageConfiguration: CPMessageGridItemConfiguration?, handler: ((CPGridButton) -> Void)? = nil) {
        self.titleVariants = titleVariants
        self.image = image
        self.messageConfiguration = messageConfiguration
        self.handler = handler
        super.init()
    }
}

@preconcurrency @MainActor
open class CPGridTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    open class var maximumGridButtonImageSize: CGSize { CGSize(width: 44, height: 44) }
    public internal(set) var gridButtons: [CPGridButton] = []
    public internal(set) var title: String = ""
    open var backButton: CPBarButton?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    public init(title: String?, gridButtons: [CPGridButton]) {
        self.title = title ?? ""
        self.gridButtons = gridButtons
        super.init()
    }
}

@preconcurrency @MainActor
open class CPImageOverlay: NSObject {
    public enum Alignment: Int, Sendable {
        case leading = 0, center, trailing
    }
    public internal(set) var alignment: CPImageOverlay.Alignment
    public internal(set) var backgroundColor: UIColor?
    public internal(set) var image: UIImage?
    public internal(set) var text: String?
    public internal(set) var textColor: UIColor?
    public init(image: UIImage, alignment: CPImageOverlay.Alignment) {
        self.image = image
        self.alignment = alignment
        super.init()
    }
    public init(text: String, textColor: UIColor, backgroundColor: UIColor, alignment: CPImageOverlay.Alignment) {
        self.text = text
        self.textColor = textColor
        self.backgroundColor = backgroundColor
        self.alignment = alignment
        super.init()
    }
}

open class CPImageSet: NSObject, @unchecked Sendable {
    public internal(set) var darkContentImage: UIImage
    public internal(set) var lightContentImage: UIImage
    public init(lightContentImage lightImage: UIImage, darkContentImage darkImage: UIImage) {
        self.lightContentImage = lightImage
        self.darkContentImage = darkImage
        super.init()
    }
}

open class CPInformationItem: NSObject, @unchecked Sendable {
    public internal(set) var detail: String?
    public internal(set) var title: String?
    public init(title: String?, detail: String?) {
        self.title = title
        self.detail = detail
        super.init()
    }
}

open class CPInformationRatingItem: CPInformationItem, @unchecked Sendable {
    public internal(set) var maximumRating: NSNumber?
    public internal(set) var rating: NSNumber?
    public init(rating: NSNumber?, maximumRating: NSNumber?, title: String?, detail: String?) {
        self.rating = rating
        self.maximumRating = maximumRating
        super.init(title: title, detail: detail)
    }
}

@preconcurrency @MainActor
open class CPInformationTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    open var actions: [CPTextButton] = []
    open var items: [CPInformationItem] = []
    public internal(set) var layout: CPInformationTemplateLayout
    open var title: String = ""
    open var backButton: CPBarButton?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    public init(title: String, layout: CPInformationTemplateLayout, items: [CPInformationItem], actions: [CPTextButton]) {
        self.title = title
        self.layout = layout
        self.items = items
        self.actions = actions
        super.init()
    }
}

open class CPInstrumentClusterController: NSObject, @unchecked Sendable {
    open var attributedInactiveDescriptionVariants: [NSAttributedString] = []
    public internal(set) var compassSetting: CPInstrumentClusterSetting = .unspecified
    open weak var delegate: (any CPInstrumentClusterControllerDelegate)?
    open var inactiveDescriptionVariants: [String] = []
    public internal(set) var instrumentClusterWindow: UIWindow?
    public internal(set) var speedLimitSetting: CPInstrumentClusterSetting = .unspecified
}

open class CPLaneGuidance: NSObject, NSCopying, @unchecked Sendable {
    open var instructionVariants: [String] = []
    open var lanes: [CPLane] = []
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CPLaneGuidance()
        copy.instructionVariants = instructionVariants
        copy.lanes = lanes
        return copy
    }
}

@preconcurrency @MainActor
open class CPListImageRowItemCardElement: CPListImageRowItemElement {
    open class var maximumFullHeightImageSize: CGSize { CGSize(width: 120, height: 160) }
    open override class var maximumImageSize: CGSize { CGSize(width: 120, height: 80) }
    public internal(set) var showsImageFullHeight: Bool = false
    open var subtitle: String?
    open var thumbnail: CPThumbnailImage?
    open var tintColor: UIColor?
    open var title: String = ""
    public init(image: UIImage, showsImageFullHeight: Bool, title: String?, subtitle: String?, tintColor: UIColor?) {
        self.showsImageFullHeight = showsImageFullHeight
        self.title = title ?? ""
        self.subtitle = subtitle
        self.tintColor = tintColor
        super.init(image: image)
    }
    public init(thumbnail: CPThumbnailImage, title: String?, subtitle: String?, tintColor: UIColor?) {
        self.thumbnail = thumbnail
        self.title = title ?? ""
        self.subtitle = subtitle
        self.tintColor = tintColor
        super.init(image: thumbnail.image)
    }
}

@preconcurrency @MainActor
open class CPListImageRowItemCondensedElement: CPListImageRowItemElement {
    public enum Shape: Int, Sendable {
        case roundedRectangle = 0, circular
    }
    open var accessorySymbolName: String?
    public internal(set) var imageShape: CPListImageRowItemCondensedElement.Shape
    open var subtitle: String?
    open var title: String = ""
    public init(image: UIImage, imageShape: CPListImageRowItemCondensedElement.Shape, title: String, subtitle: String?, accessorySymbolName: String?) {
        self.imageShape = imageShape
        self.title = title
        self.subtitle = subtitle
        self.accessorySymbolName = accessorySymbolName
        super.init(image: image)
    }
}

@preconcurrency @MainActor
open class CPListImageRowItemGridElement: CPListImageRowItemElement {
    public override init(image: UIImage) { super.init(image: image) }
}

@preconcurrency @MainActor
open class CPListImageRowItemImageGridElement: CPListImageRowItemElement {
    public enum Shape: Int, Sendable {
        case roundedRectangle = 0, circular
    }
    open var accessorySymbolName: String?
    public internal(set) var imageShape: CPListImageRowItemImageGridElement.Shape
    open var title: String = ""
    public init(image: UIImage, imageShape: CPListImageRowItemImageGridElement.Shape, title: String, accessorySymbolName: String?) {
        self.imageShape = imageShape
        self.title = title
        self.accessorySymbolName = accessorySymbolName
        super.init(image: image)
    }
}

@preconcurrency @MainActor
open class CPListImageRowItemRowElement: CPListImageRowItemElement {
    open var subtitle: String?
    open var title: String?
    public init(image: UIImage, title: String?, subtitle: String?) {
        self.title = title
        self.subtitle = subtitle
        super.init(image: image)
    }
}

@preconcurrency @MainActor
open class CPListTemplateDetailsHeader: NSObject, @preconcurrency CPPlayableItem {
    open class var maximumActionButtonCount: Int { 2 }
    open class var maximumActionButtonSize: CGSize { CGSize(width: 44, height: 44) }
    open var actionButtons: [CPButton] = []
    open var bodyVariants: [NSAttributedString] = []
    open var subtitle: String?
    open var thumbnail: CPThumbnailImage
    open var title: String?
    open var wantsAdaptiveBackgroundStyle: Bool = false
    open var playbackConfiguration: CPPlaybackConfiguration?
    public init(thumbnail: CPThumbnailImage, title: String?, subtitle: String?, actionButtons actionButton: [CPButton]) {
        self.thumbnail = thumbnail
        self.title = title
        self.subtitle = subtitle
        self.actionButtons = actionButton
        super.init()
    }
    public init(thumbnail: CPThumbnailImage, title: String?, subtitle: String?, bodyVariants: [NSAttributedString], actionButtons: [CPButton]) {
        self.thumbnail = thumbnail
        self.title = title
        self.subtitle = subtitle
        self.bodyVariants = bodyVariants
        self.actionButtons = actionButtons
        super.init()
    }
}

open class CPManeuver: NSObject, NSCopying, @unchecked Sendable {
    open var attributedInstructionVariants: [NSAttributedString] = []
    open var cardBackgroundColor: UIColor?
    open var dashboardAttributedInstructionVariants: [NSAttributedString] = []
    open var dashboardInstructionVariants: [String] = []
    open var dashboardJunctionImage: UIImage?
    open var dashboardSymbolImage: UIImage?
    open var highwayExitLabel: String = ""
    open var initialTravelEstimates: CPTravelEstimates?
    open var instructionVariants: [String] = []
    open var junctionElementAngles: Set<Measurement<UnitAngle>>?
    open var junctionExitAngle: Measurement<UnitAngle>?
    open var junctionImage: UIImage?
    open var junctionType: CPJunctionType = .intersection
    open var linkedLaneGuidance: CPLaneGuidance = CPLaneGuidance()
    open var maneuverType: CPManeuverType = .noTurn
    open var notificationAttributedInstructionVariants: [NSAttributedString] = []
    open var notificationInstructionVariants: [String] = []
    open var notificationSymbolImage: UIImage?
    open var roadFollowingManeuverVariants: [String]?
    open var symbolImage: UIImage?
    open var symbolSet: CPImageSet?
    open var trafficSide: CPTrafficSide = .right
    open var userInfo: Any?
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CPManeuver()
        copy.attributedInstructionVariants = attributedInstructionVariants
        copy.cardBackgroundColor = cardBackgroundColor
        copy.dashboardAttributedInstructionVariants = dashboardAttributedInstructionVariants
        copy.dashboardInstructionVariants = dashboardInstructionVariants
        copy.dashboardJunctionImage = dashboardJunctionImage
        copy.dashboardSymbolImage = dashboardSymbolImage
        copy.highwayExitLabel = highwayExitLabel
        copy.initialTravelEstimates = initialTravelEstimates
        copy.instructionVariants = instructionVariants
        copy.junctionElementAngles = junctionElementAngles
        copy.junctionExitAngle = junctionExitAngle
        copy.junctionImage = junctionImage
        copy.junctionType = junctionType
        copy.linkedLaneGuidance = linkedLaneGuidance
        copy.maneuverType = maneuverType
        copy.notificationAttributedInstructionVariants = notificationAttributedInstructionVariants
        copy.notificationInstructionVariants = notificationInstructionVariants
        copy.notificationSymbolImage = notificationSymbolImage
        copy.roadFollowingManeuverVariants = roadFollowingManeuverVariants
        copy.symbolImage = symbolImage
        copy.symbolSet = symbolSet
        copy.trafficSide = trafficSide
        copy.userInfo = userInfo
        return copy
    }
}

@preconcurrency @MainActor
open class CPMapButton: NSObject {
    open var focusedImage: UIImage?
    open var image: UIImage?
    open var isEnabled: Bool = true
    open var isHidden: Bool = false
    let handler: ((CPMapButton) -> Void)?
    public init(handler: ((CPMapButton) -> Void)? = nil) {
        self.handler = handler
        super.init()
    }
}

open class CPMapTemplateWaypoint: NSObject, @unchecked Sendable {
    open var travelEstimates: CPTravelEstimates
    open var waypoint: CPNavigationWaypoint
    public init(waypoint: CPNavigationWaypoint, travelEstimates: CPTravelEstimates) {
        self.waypoint = waypoint
        self.travelEstimates = travelEstimates
        super.init()
    }
}

open class CPMessageGridItemConfiguration: NSObject, @unchecked Sendable {
    public internal(set) var conversationIdentifier: String = ""
    open var isUnread: Bool = false
    public init(conversationIdentifier: String, unread: Bool) {
        self.conversationIdentifier = conversationIdentifier
        self.isUnread = unread
        super.init()
    }
}

open class CPMessageListItem: NSObject, CPListTemplateItem, @unchecked Sendable {
    open var conversationIdentifier: String?
    open var detailText: String?
    open var isEnabled: Bool = true
    open var leadingConfiguration: CPMessageListItemLeadingConfiguration
    open var leadingDetailTextImage: UIImage?
    open var phoneOrEmailAddress: String?
    open var text: String?
    open var trailingConfiguration: CPMessageListItemTrailingConfiguration?
    open var trailingText: String?
    open var userInfo: Any?
    public init(conversationIdentifier: String, text: String, leadingConfiguration: CPMessageListItemLeadingConfiguration, trailingConfiguration: CPMessageListItemTrailingConfiguration?, detailText: String?, trailingText: String?) {
        self.conversationIdentifier = conversationIdentifier
        self.text = text
        self.leadingConfiguration = leadingConfiguration
        self.trailingConfiguration = trailingConfiguration
        self.detailText = detailText
        self.trailingText = trailingText
        super.init()
    }
    public init(fullName: String, phoneOrEmailAddress: String, leadingConfiguration: CPMessageListItemLeadingConfiguration, trailingConfiguration: CPMessageListItemTrailingConfiguration?, detailText: String?, trailingText: String?) {
        text = fullName
        self.phoneOrEmailAddress = phoneOrEmailAddress
        self.leadingConfiguration = leadingConfiguration
        self.trailingConfiguration = trailingConfiguration
        self.detailText = detailText
        self.trailingText = trailingText
        super.init()
    }
}

open class CPMessageListItemLeadingConfiguration: NSObject, @unchecked Sendable {
    public internal(set) var isUnread: Bool = false
    public internal(set) var leadingImage: UIImage?
    public internal(set) var leadingItem: CPMessageLeadingItem
    public init(leadingItem: CPMessageLeadingItem, leadingImage: UIImage?, unread: Bool) {
        self.leadingItem = leadingItem
        self.leadingImage = leadingImage
        self.isUnread = unread
        super.init()
    }
}

open class CPMessageListItemTrailingConfiguration: NSObject, @unchecked Sendable {
    public internal(set) var trailingImage: UIImage?
    public internal(set) var trailingItem: CPMessageTrailingItem
    public init(trailingItem: CPMessageTrailingItem, trailingImage: UIImage?) {
        self.trailingItem = trailingItem
        self.trailingImage = trailingImage
        super.init()
    }
}

@preconcurrency @MainActor
open class CPNowPlayingAddToLibraryButton: CPNowPlayingButton {
}

@preconcurrency @MainActor
open class CPNowPlayingButton: NSObject {
    open var isEnabled: Bool = true
    open var isSelected: Bool = false
    let handler: ((CPNowPlayingButton) -> Void)?
    public init(handler: ((CPNowPlayingButton) -> Void)? = nil) {
        self.handler = handler
        super.init()
    }
}

@preconcurrency @MainActor
open class CPNowPlayingImageButton: CPNowPlayingButton {
    public internal(set) var image: UIImage?
    public init(image: UIImage, handler: ((CPNowPlayingButton) -> Void)? = nil) {
        self.image = image
        super.init(handler: handler)
    }
}

@preconcurrency @MainActor
open class CPNowPlayingModeSports: CPNowPlayingMode {
    public internal(set) var backgroundArtwork: UIImage?
    public internal(set) var eventStatus: CPNowPlayingSportsEventStatus?
    public internal(set) var leftTeam: CPNowPlayingSportsTeam
    public internal(set) var rightTeam: CPNowPlayingSportsTeam
    public init(leftTeam: CPNowPlayingSportsTeam, rightTeam: CPNowPlayingSportsTeam, eventStatus: CPNowPlayingSportsEventStatus?, backgroundArtwork: UIImage?) {
        self.leftTeam = leftTeam
        self.rightTeam = rightTeam
        self.eventStatus = eventStatus
        self.backgroundArtwork = backgroundArtwork
        super.init()
    }
}

@preconcurrency @MainActor
open class CPNowPlayingMoreButton: CPNowPlayingButton {
}

@preconcurrency @MainActor
open class CPNowPlayingPlaybackRateButton: CPNowPlayingButton {
}

@preconcurrency @MainActor
open class CPNowPlayingRepeatButton: CPNowPlayingButton {
}

@preconcurrency @MainActor
open class CPNowPlayingShuffleButton: CPNowPlayingButton {
}

@preconcurrency @MainActor
open class CPNowPlayingSportsEventStatus: NSObject {
    public internal(set) var eventClock: CPNowPlayingSportsClock?
    public internal(set) var eventStatusImage: UIImage?
    public internal(set) var eventStatusText: [String]?
    public init(eventStatusText: [String]?, eventStatusImage: UIImage?, eventClock: CPNowPlayingSportsClock?) {
        self.eventStatusText = eventStatusText
        self.eventStatusImage = eventStatusImage
        self.eventClock = eventClock
        super.init()
    }
}

@preconcurrency @MainActor
open class CPNowPlayingSportsTeam: NSObject {
    public internal(set) var eventScore: String = ""
    public internal(set) var isFavorite: Bool = false
    public internal(set) var logo: CPNowPlayingSportsTeamLogo
    public internal(set) var name: String = ""
    public internal(set) var possessionIndicator: UIImage?
    public internal(set) var teamStandings: String?
    public init(name: String, logo: CPNowPlayingSportsTeamLogo, teamStandings: String?, eventScore: String, possessionIndicator: UIImage?, favorite: Bool) {
        self.name = name
        self.logo = logo
        self.teamStandings = teamStandings
        self.eventScore = eventScore
        self.possessionIndicator = possessionIndicator
        self.isFavorite = favorite
        super.init()
    }
}

@preconcurrency @MainActor
open class CPPlaybackConfiguration: NSObject {
    public enum Action: Int, Sendable {
        case none = 0, play, pause, replay
    }
    public enum Presentation: Int, Sendable {
        case none = 0, audio, video
    }
    public internal(set) var duration: CMTime
    public internal(set) var elapsedTime: CMTime
    public internal(set) var playbackAction: CPPlaybackConfiguration.Action
    public internal(set) var preferredPresentation: CPPlaybackConfiguration.Presentation
    public init(preferredPresentation: CPPlaybackConfiguration.Presentation, playbackAction: CPPlaybackConfiguration.Action, elapsedTime: CMTime, duration: CMTime) {
        self.preferredPresentation = preferredPresentation
        self.playbackAction = playbackAction
        self.elapsedTime = elapsedTime
        self.duration = duration
        super.init()
    }
}

open class CPPointOfInterest: NSObject, @unchecked Sendable {
    open class var pinImageSize: CGSize { CGSize(width: 40, height: 40) }
    open class var selectedPinImageSize: CGSize { CGSize(width: 60, height: 60) }
    open var detailSubtitle: String?
    open var detailSummary: String?
    open var detailTitle: String?
    open var location: MKMapItem
    open var pinImage: UIImage?
    open var primaryButton: CPTextButton?
    open var secondaryButton: CPTextButton?
    open var selectedPinImage: UIImage?
    open var subtitle: String?
    open var summary: String?
    open var title: String = ""
    open var userInfo: Any?
    public init(location: MKMapItem, title: String, subtitle: String?, summary: String?, detailTitle: String?, detailSubtitle: String?, detailSummary: String?, pinImage: UIImage?) {
        self.location = location
        self.title = title
        self.subtitle = subtitle
        self.summary = summary
        self.detailTitle = detailTitle
        self.detailSubtitle = detailSubtitle
        self.detailSummary = detailSummary
        self.pinImage = pinImage
        super.init()
    }
    public init(location: MKMapItem, title: String, subtitle: String?, summary: String?, detailTitle: String?, detailSubtitle: String?, detailSummary: String?, pinImage: UIImage?, selectedPinImage: UIImage?) {
        self.location = location
        self.title = title
        self.subtitle = subtitle
        self.summary = summary
        self.detailTitle = detailTitle
        self.detailSubtitle = detailSubtitle
        self.detailSummary = detailSummary
        self.pinImage = pinImage
        self.selectedPinImage = selectedPinImage
        super.init()
    }
}

open class CPRouteChoice: NSObject, NSCopying, @unchecked Sendable {
    public internal(set) var additionalInformationVariants: [String]?
    public internal(set) var selectionSummaryVariants: [String]?
    public internal(set) var summaryVariants: [String] = []
    open var userInfo: Any?
    public init(summaryVariants: [String], additionalInformationVariants: [String], selectionSummaryVariants: [String]) {
        self.summaryVariants = summaryVariants
        self.additionalInformationVariants = additionalInformationVariants
        self.selectionSummaryVariants = selectionSummaryVariants
        super.init()
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = CPRouteChoice(summaryVariants: summaryVariants, additionalInformationVariants: additionalInformationVariants ?? [], selectionSummaryVariants: selectionSummaryVariants ?? [])
        copy.userInfo = userInfo
        return copy
    }
}

open class CPRouteInformation: NSObject, @unchecked Sendable {
    public internal(set) var currentLaneGuidance: CPLaneGuidance = CPLaneGuidance()
    public internal(set) var currentManeuvers: [CPManeuver] = []
    public internal(set) var laneGuidances: [CPLaneGuidance] = []
    public internal(set) var maneuvers: [CPManeuver] = []
    public internal(set) var maneuverTravelEstimates: CPTravelEstimates
    public internal(set) var tripTravelEstimates: CPTravelEstimates
    public init(maneuvers: [CPManeuver], laneGuidances: [CPLaneGuidance], currentManeuvers: [CPManeuver], currentLaneGuidance: CPLaneGuidance, trip tripTravelEstimates: CPTravelEstimates, maneuverTravelEstimates: CPTravelEstimates) {
        self.maneuvers = maneuvers
        self.laneGuidances = laneGuidances
        self.currentManeuvers = currentManeuvers
        self.currentLaneGuidance = currentLaneGuidance
        self.tripTravelEstimates = tripTravelEstimates
        self.maneuverTravelEstimates = maneuverTravelEstimates
        super.init()
    }
    public init(maneuvers: [CPManeuver], laneGuidances: [CPLaneGuidance], currentManeuvers: [CPManeuver], currentLaneGuidance: CPLaneGuidance, tripTravelEstimates: CPTravelEstimates, maneuverTravelEstimates: CPTravelEstimates) {
        self.maneuvers = maneuvers
        self.laneGuidances = laneGuidances
        self.currentManeuvers = currentManeuvers
        self.currentLaneGuidance = currentLaneGuidance
        self.tripTravelEstimates = tripTravelEstimates
        self.maneuverTravelEstimates = maneuverTravelEstimates
        super.init()
    }
}

open class CPRouteSegment: NSObject, @unchecked Sendable {
    public internal(set) var coordinates: [CPLocationCoordinate3D] = []
    public internal(set) var currentLaneGuidance: CPLaneGuidance = CPLaneGuidance()
    public internal(set) var currentManeuvers: [CPManeuver] = []
    public internal(set) var destination: CPNavigationWaypoint
    public internal(set) var identifier: UUID = UUID()
    public internal(set) var laneGuidances: [CPLaneGuidance] = []
    public internal(set) var maneuvers: [CPManeuver] = []
    public internal(set) var maneuverTravelEstimates: CPTravelEstimates
    public internal(set) var origin: CPNavigationWaypoint
    public internal(set) var tripTravelEstimates: CPTravelEstimates
    public init(origin: CPNavigationWaypoint, destination: CPNavigationWaypoint, maneuvers: [CPManeuver], laneGuidances: [CPLaneGuidance], currentManeuvers: [CPManeuver], currentLaneGuidance: CPLaneGuidance, tripTravelEstimates: CPTravelEstimates, maneuverTravelEstimates: CPTravelEstimates, coordinates: [CPLocationCoordinate3D]) {
        self.origin = origin
        self.destination = destination
        self.maneuvers = maneuvers
        self.laneGuidances = laneGuidances
        self.currentManeuvers = currentManeuvers
        self.currentLaneGuidance = currentLaneGuidance
        self.tripTravelEstimates = tripTravelEstimates
        self.maneuverTravelEstimates = maneuverTravelEstimates
        self.coordinates = coordinates
        super.init()
    }
}

@preconcurrency @MainActor
open class CPSearchTemplate: CPTemplate {
    open weak var delegate: (any CPSearchTemplateDelegate)?
}

@preconcurrency @MainActor
open class CPSportsOverlay: NSObject {
    public internal(set) var eventStatus: CPNowPlayingSportsEventStatus?
    public internal(set) var leftTeam: CPNowPlayingSportsTeam
    public internal(set) var rightTeam: CPNowPlayingSportsTeam
    public init(leftTeam: CPNowPlayingSportsTeam, rightTeam: CPNowPlayingSportsTeam, eventStatus: CPNowPlayingSportsEventStatus?) {
        self.leftTeam = leftTeam
        self.rightTeam = rightTeam
        self.eventStatus = eventStatus
        super.init()
    }
}

open class CPTextButton: NSObject, @unchecked Sendable {
    open var textStyle: CPTextButtonStyle
    open var title: String = ""
    let handler: ((CPTextButton) -> Void)?
    public init(title: String, textStyle: CPTextButtonStyle, handler: ((CPTextButton) -> Void)? = nil) {
        self.title = title
        self.textStyle = textStyle
        self.handler = handler
        super.init()
    }
}

@preconcurrency @MainActor
open class CPThumbnailImage: NSObject {
    open var image: UIImage
    open var imageOverlay: CPImageOverlay?
    open var sportsOverlay: CPSportsOverlay?
    public init(image: UIImage) {
        self.image = image
        super.init()
    }
    public init(image: UIImage, imageOverlay: CPImageOverlay?, sportsOverlay: CPSportsOverlay?) {
        self.image = image
        self.imageOverlay = imageOverlay
        self.sportsOverlay = sportsOverlay
        super.init()
    }
}

open class CPTravelEstimates: NSObject, @unchecked Sendable {
    public internal(set) var distanceRemaining: Measurement<UnitLength>
    public internal(set) var distanceRemainingToDisplay: Measurement<UnitLength>
    public internal(set) var timeRemaining: TimeInterval = 0
    public init(distanceRemaining: Measurement<UnitLength>, distanceRemainingToDisplay: Measurement<UnitLength>, timeRemaining time: TimeInterval) {
        self.distanceRemaining = distanceRemaining
        self.distanceRemainingToDisplay = distanceRemainingToDisplay
        self.timeRemaining = time
        super.init()
    }
    public init(distanceRemaining distance: Measurement<UnitLength>, timeRemaining time: TimeInterval) {
        self.distanceRemaining = distance
        self.distanceRemainingToDisplay = distance
        self.timeRemaining = time
        super.init()
    }
}

open class CPTripPreviewTextConfiguration: NSObject, @unchecked Sendable {
    public internal(set) var additionalRoutesButtonTitle: String?
    public internal(set) var overviewButtonTitle: String?
    public internal(set) var startButtonTitle: String?
    public init(startButtonTitle: String?, additionalRoutesButtonTitle: String?, overviewButtonTitle: String?) {
        self.startButtonTitle = startButtonTitle
        self.additionalRoutesButtonTitle = additionalRoutesButtonTitle
        self.overviewButtonTitle = overviewButtonTitle
        super.init()
    }
}

open class CPVoiceControlState: NSObject, @unchecked Sendable {
    open class var maximumActionButtonCount: Int { 2 }
    open var actionButtons: [CPButton] = []
    public internal(set) var identifier: String = ""
    public internal(set) var image: UIImage?
    public internal(set) var repeats: Bool = false
    public internal(set) var titleVariants: [String]?
    public init(identifier: String, titleVariants: [String]?, image: UIImage?, repeats: Bool) {
        self.identifier = identifier
        self.titleVariants = titleVariants
        self.image = image
        self.repeats = repeats
        super.init()
    }
}
