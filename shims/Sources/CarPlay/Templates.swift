// CarPlay's templates, as an app builds and changes them. They are never drawn: there is no car.
import CoreLocation
import CoreMedia
import Foundation
import MapKit
import UIKit

@preconcurrency @MainActor
open class CPTemplate: NSObject {
    open var userInfo: Any?
    open var tabTitle: String?
    open var tabImage: UIImage?
    open var tabSystemItem = UITabBarItem.SystemItem.more
    open var showsTabBadge = false
    public override init() { super.init() }
}

@preconcurrency
public protocol CPBarButtonProviding: NSObjectProtocol {
    var leadingNavigationBarButtons: [CPBarButton] { get set }
    var trailingNavigationBarButtons: [CPBarButton] { get set }
    var backButton: CPBarButton? { get set }
}
@preconcurrency
public protocol CPPlayableItem: NSObjectProtocol { var playbackConfiguration: CPPlaybackConfiguration? { get set } }
@preconcurrency
public protocol CPListTemplateItem: NSObjectProtocol {
    var text: String? { get }
    var userInfo: Any? { get set }
    var isEnabled: Bool { get set }
}
@preconcurrency
public protocol CPSelectableListItem: CPListTemplateItem { var handler: ((any CPSelectableListItem, @escaping () -> Void) -> Void)? { get set } }

// MARK: - Buttons

public typealias CPBarButtonHandler = (CPBarButton) -> Void
open class CPBarButton: NSObject, @unchecked Sendable {
    open var title: String?
    open var image: UIImage?
    open var isEnabled = true
    open var buttonStyle = CPBarButtonStyle.none
    let handler: CPBarButtonHandler?
    public init(title: String, handler: CPBarButtonHandler? = nil) {
        self.title = title
        self.handler = handler
        super.init()
    }
    public init(image: UIImage, handler: CPBarButtonHandler? = nil) {
        self.image = image
        self.handler = handler
        super.init()
    }
    public init(type: `Type`, handler: CPBarButtonHandler? = nil) {
        self.handler = handler
        super.init()
    }
    open var buttonType: `Type` { image == nil ? .text : .image }
}
open class CPMessageComposeBarButton: CPBarButton, @unchecked Sendable {
    public init() { super.init(image: UIImage(systemName: "square.and.pencil") ?? UIImage()) }
    public init(image: UIImage) { super.init(image: image) }
}
public typealias CPAlertActionHandler = (CPAlertAction) -> Void
open class CPAlertAction: NSObject, @unchecked Sendable {
    public let title: String
    public let style: Style
    public let color: UIColor?
    public let handler: CPAlertActionHandler
    public init(title: String, style: Style, handler: @escaping CPAlertActionHandler) {
        self.title = title
        self.style = style
        color = nil
        self.handler = handler
        super.init()
    }
    public init(title: String, color: UIColor, handler: @escaping CPAlertActionHandler) {
        self.title = title
        style = .default
        self.color = color
        self.handler = handler
        super.init()
    }
}
open class CPContactCallButton: CPButton, @unchecked Sendable {
    public init(handler: ((CPButton) -> Void)? = nil) { super.init(image: UIImage(systemName: "phone.fill") ?? UIImage(), handler: handler) }
}
open class CPContactDirectionsButton: CPButton, @unchecked Sendable {
    public init(handler: ((CPButton) -> Void)? = nil) { super.init(image: UIImage(systemName: "car.fill") ?? UIImage(), handler: handler) }
}
open class CPContactMessageButton: CPButton, @unchecked Sendable {
    public let phoneOrEmail: String
    public init(phoneOrEmail: String) {
        self.phoneOrEmail = phoneOrEmail
        super.init(image: UIImage(systemName: "message.fill") ?? UIImage())
    }
}
extension CPGridButton {
    public func updateImage(_ image: UIImage) { self.image = image }
    public func updateTitleVariants(_ titleVariants: [String]) { self.titleVariants = titleVariants }
}
extension CPGridTemplate {
    public func updateGridButtons(_ gridButtons: [CPGridButton]) { self.gridButtons = gridButtons }
    public func updateTitle(_ title: String) { self.title = title }
}

// MARK: - Lists

@preconcurrency @MainActor
open class CPListItem: NSObject, @preconcurrency CPSelectableListItem, @preconcurrency CPPlayableItem {
    public private(set) var text: String?
    public private(set) var detailText: String?
    public private(set) var image: UIImage?
    public private(set) var accessoryImage: UIImage?
    open var accessoryType = CPListItemAccessoryType.none
    open var userInfo: Any?
    open var isEnabled = true
    open var isPlaying = false
    open var isExplicitContent = false
    open var playbackProgress: CGFloat = 0
    open var playingIndicatorLocation = CPListItemPlayingIndicatorLocation.trailing
    open var playbackConfiguration: CPPlaybackConfiguration?
    open var handler: ((any CPSelectableListItem, @escaping () -> Void) -> Void)?
    open class var maximumImageSize: CGSize { CGSize(width: 44, height: 44) }

    public init(text: String?, detailText: String?) {
        self.text = text
        self.detailText = detailText
        super.init()
    }
    public init(text: String?, detailText: String?, image: UIImage?) {
        self.text = text
        self.detailText = detailText
        self.image = image
        super.init()
    }
    public init(text: String?, detailText: String?, image: UIImage?, accessoryImage: UIImage?, accessoryType: CPListItemAccessoryType) {
        self.text = text
        self.detailText = detailText
        self.image = image
        self.accessoryImage = accessoryImage
        self.accessoryType = accessoryType
        super.init()
    }
    public init(text: String?, detailText: String?, image: UIImage?, showsDisclosureIndicator: Bool) {
        self.text = text
        self.detailText = detailText
        self.image = image
        accessoryType = showsDisclosureIndicator ? .disclosureIndicator : .none
        super.init()
    }
    open func setText(_ text: String) { self.text = text }
    open func setDetailText(_ detailText: String?) { self.detailText = detailText }
    open func setImage(_ image: UIImage?) { self.image = image }
    open func setAccessoryImage(_ accessoryImage: UIImage?) { self.accessoryImage = accessoryImage }
    open var showsDisclosureIndicator: Bool { accessoryType == .disclosureIndicator }
    open var showsExplicitLabel: Bool {
        get { isExplicitContent }
        set { isExplicitContent = newValue }
    }
}

@preconcurrency @MainActor
open class CPListImageRowItemElement: NSObject, @preconcurrency CPPlayableItem {
    open var image: UIImage
    open var isEnabled = true
    open var accessibilityLabel: String?
    open var playbackConfiguration: CPPlaybackConfiguration?
    open class var maximumImageSize: CGSize { CGSize(width: 44, height: 44) }
    init(image: UIImage) {
        self.image = image
        super.init()
    }
}
@preconcurrency @MainActor
open class CPListImageRowItem: NSObject, @preconcurrency CPSelectableListItem {
    open var text: String?
    open var userInfo: Any?
    open var isEnabled = true
    open var elements: [CPListImageRowItemElement]
    public let allowsMultipleLines: Bool
    public private(set) var imageTitles: [String] = []
    open var handler: ((any CPSelectableListItem, @escaping () -> Void) -> Void)?
    open var listImageRowHandler: ((CPListImageRowItem, Int, @escaping () -> Void) -> Void)?
    open class var maximumImageSize: CGSize { CGSize(width: 44, height: 44) }

    private init(_ text: String?, _ elements: [CPListImageRowItemElement], _ allowsMultipleLines: Bool) {
        self.text = text
        self.elements = elements
        self.allowsMultipleLines = allowsMultipleLines
        super.init()
    }
    public convenience init(text: String, images: [UIImage]) { self.init(text, images.map { CPListImageRowItemGridElement(image: $0) }, false) }
    public convenience init(text: String, images: [UIImage], imageTitles: [String]) {
        self.init(text, zip(images, imageTitles).map { CPListImageRowItemRowElement(image: $0, title: $1, subtitle: nil) }, false)
        self.imageTitles = imageTitles
    }
    public convenience init(text: String?, elements: [CPListImageRowItemRowElement], allowsMultipleLines: Bool) { self.init(text, elements, allowsMultipleLines) }
    public convenience init(text: String?, cardElements elements: [CPListImageRowItemCardElement], allowsMultipleLines: Bool) { self.init(text, elements, allowsMultipleLines) }
    public convenience init(text: String?, condensedElements elements: [CPListImageRowItemCondensedElement], allowsMultipleLines: Bool) { self.init(text, elements, allowsMultipleLines) }
    public convenience init(text: String?, gridElements elements: [CPListImageRowItemGridElement], allowsMultipleLines: Bool) { self.init(text, elements, allowsMultipleLines) }
    public convenience init(text: String?, imageGridElements elements: [CPListImageRowItemImageGridElement], allowsMultipleLines: Bool) { self.init(text, elements, allowsMultipleLines) }
    open var gridImages: [UIImage] { elements.map(\.image) }
    open func update(_ gridImages: [UIImage]) { elements = gridImages.map { CPListImageRowItemGridElement(image: $0) } }
}

open class CPListSection: NSObject, @unchecked Sendable {
    public let items: [any CPListTemplateItem]
    public let header: String?
    public let headerSubtitle: String?
    open var headerImage: UIImage?
    public let headerButton: CPButton?
    public let sectionIndexTitle: String?

    init(_ items: [any CPListTemplateItem], _ header: String?, _ subtitle: String?, _ image: UIImage?, _ button: CPButton?, _ index: String?) {
        self.items = items
        self.header = header
        headerSubtitle = subtitle
        headerImage = image
        headerButton = button
        sectionIndexTitle = index
        super.init()
    }
    public convenience init(items: [any CPListTemplateItem], header: String, headerSubtitle: String?, headerImage: UIImage?, headerButton: CPButton?, sectionIndexTitle: String?) {
        self.init(items, header, headerSubtitle, headerImage, headerButton, sectionIndexTitle)
    }
    public convenience init(items: [any CPListTemplateItem], header: String?, sectionIndexTitle: String?) { self.init(items, header, nil, nil, nil, sectionIndexTitle) }
    public convenience init(items: [any CPListTemplateItem]) { self.init(items, nil, nil, nil, nil, nil) }
    public convenience init(items: [CPListItem], header: String?, sectionIndexTitle: String?) { self.init(items, header, nil, nil, nil, sectionIndexTitle) }
    public convenience init(items: [CPListItem]) { self.init(items, nil, nil, nil, nil, nil) }
    open func index(of item: any CPListTemplateItem) -> Int { items.firstIndex { $0 === item } ?? NSNotFound }
    open func item(at index: Int) -> any CPListTemplateItem { items[index] }
}

@preconcurrency @MainActor
open class CPListTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    public let title: String?
    public private(set) var sections: [CPListSection]
    open var assistantCellConfiguration: CPAssistantCellConfiguration?
    open var headerGridButtons: [CPGridButton]?
    open var listHeader: CPListTemplateDetailsHeader?
    open var emptyViewTitleVariants: [String] = []
    open var emptyViewSubtitleVariants: [String] = []
    open var showsSpinnerWhileEmpty = false
    open weak var delegate: (any CPListTemplateDelegate)?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    open var backButton: CPBarButton?

    public init(title: String?, sections: [CPListSection]) {
        self.title = title
        self.sections = sections
        super.init()
    }
    public convenience init(title: String?, sections: [CPListSection], assistantCellConfiguration: CPAssistantCellConfiguration?) {
        self.init(title: title, sections: sections)
        self.assistantCellConfiguration = assistantCellConfiguration
    }
    public convenience init(title: String?, sections: [CPListSection], assistantCellConfiguration: CPAssistantCellConfiguration?, headerGridButtons: [CPGridButton]?) {
        self.init(title: title, sections: sections, assistantCellConfiguration: assistantCellConfiguration)
        self.headerGridButtons = headerGridButtons
    }
    public convenience init(title: String?, listHeader: CPListTemplateDetailsHeader?, sections: [CPListSection], assistantCellConfiguration: CPAssistantCellConfiguration?) {
        self.init(title: title, sections: sections, assistantCellConfiguration: assistantCellConfiguration)
        self.listHeader = listHeader
    }
    open class var maximumItemCount: Int { 500 }
    open class var maximumSectionCount: Int { 500 }
    open class var maximumHeaderGridButtonCount: Int { 8 }
    open class var maximumGridButtonImageSize: CGSize { CGSize(width: 44, height: 44) }
    open var itemCount: Int { sections.reduce(0) { $0 + $1.items.count } }
    open var sectionCount: Int { sections.count }
    open func updateSections(_ sections: [CPListSection]) { self.sections = sections }
    open func indexPath(for item: any CPListTemplateItem) -> IndexPath? {
        for (section, content) in sections.enumerated() {
            if let row = content.items.firstIndex(where: { $0 === item }) { return IndexPath(item: row, section: section) }
        }
        return nil
    }
}

// MARK: - Other templates

@preconcurrency @MainActor
open class CPTabBarTemplate: CPTemplate {
    public private(set) var templates: [CPTemplate]
    public private(set) var selectedTemplate: CPTemplate?
    open weak var delegate: (any CPTabBarTemplateDelegate)?
    public init(templates: [CPTemplate]) {
        self.templates = templates
        selectedTemplate = templates.first
        super.init()
    }
    open class var maximumTabCount: Int { 5 }
    open func updateTemplates(_ newTemplates: [CPTemplate]) {
        templates = newTemplates
        if !newTemplates.contains(where: { $0 === selectedTemplate }) { selectedTemplate = newTemplates.first }
    }
    open func select(_ newTemplate: CPTemplate) {
        guard templates.contains(where: { $0 === newTemplate }) else { return }
        selectedTemplate = newTemplate
    }
    open func selectTemplate(at index: Int) {
        guard templates.indices.contains(index) else { return }
        selectedTemplate = templates[index]
    }
}

@preconcurrency @MainActor
open class CPNowPlayingTemplate: CPTemplate {
    private static let one = CPNowPlayingTemplate()
    open class var shared: CPNowPlayingTemplate { one }
    private var observers: [() -> (any CPNowPlayingTemplateObserver)?] = []
    public private(set) var nowPlayingButtons: [CPNowPlayingButton] = []
    open var isUpNextButtonEnabled = false
    open var isAlbumArtistButtonEnabled = false
    open var allowsMiniPlayer = true
    open var upNextTitle = ""
    open var nowPlayingMode: CPNowPlayingMode? = .default
    open func updateNowPlayingButtons(_ nowPlayingButtons: [CPNowPlayingButton]) { self.nowPlayingButtons = nowPlayingButtons }
    open func add(_ observer: any CPNowPlayingTemplateObserver) { observers.append { [weak observer] in observer } }
    open func remove(_ observer: any CPNowPlayingTemplateObserver) { observers.removeAll { $0() === observer || $0() == nil } }
}
@preconcurrency @MainActor
open class CPNowPlayingMode: NSObject {
    private static let one = CPNowPlayingMode()
    open class var `default`: CPNowPlayingMode { one }
    override init() { super.init() }
}
@preconcurrency @MainActor
open class CPNowPlayingSportsClock: NSObject {
    public let timeValue: TimeInterval
    public let isPaused: Bool
    public let countsUp: Bool
    public init(elapsedTime: TimeInterval, paused: Bool) {
        timeValue = elapsedTime
        isPaused = paused
        countsUp = true
        super.init()
    }
    public init(timeRemaining: TimeInterval, paused: Bool) {
        timeValue = timeRemaining
        isPaused = paused
        countsUp = false
        super.init()
    }
}
@preconcurrency @MainActor
open class CPNowPlayingSportsTeamLogo: NSObject {
    public let logo: UIImage?
    public let initials: String?
    public init(teamLogo: UIImage) {
        logo = teamLogo
        initials = nil
        super.init()
    }
    public init(teamInitials: String) {
        logo = nil
        initials = teamInitials
        super.init()
    }
}

@preconcurrency @MainActor
open class CPPointOfInterestTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    open var title: String
    public private(set) var pointsOfInterest: [CPPointOfInterest]
    open var selectedIndex: Int
    open weak var pointOfInterestDelegate: (any CPPointOfInterestTemplateDelegate)?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    open var backButton: CPBarButton?
    public init(title: String, pointsOfInterest: [CPPointOfInterest], selectedIndex: Int) {
        self.title = title
        self.pointsOfInterest = pointsOfInterest
        self.selectedIndex = selectedIndex
        super.init()
    }
    open func setPointsOfInterest(_ pointsOfInterest: [CPPointOfInterest], selectedIndex: Int) {
        self.pointsOfInterest = pointsOfInterest
        self.selectedIndex = selectedIndex
    }
}

@preconcurrency @MainActor
open class CPVoiceControlTemplate: CPTemplate, @preconcurrency CPBarButtonProviding {
    public let voiceControlStates: [CPVoiceControlState]
    public private(set) var activeStateIdentifier: String?
    open var leadingNavigationBarButtons: [CPBarButton] = []
    open var trailingNavigationBarButtons: [CPBarButton] = []
    open var backButton: CPBarButton?
    public init(voiceControlStates: [CPVoiceControlState]) {
        self.voiceControlStates = voiceControlStates
        activeStateIdentifier = voiceControlStates.first?.identifier
        super.init()
    }
    open func activateVoiceControlState(withIdentifier identifier: String) {
        if voiceControlStates.contains(where: { $0.identifier == identifier }) { activeStateIdentifier = identifier }
    }
}
extension CPThumbnailImage {
    public class func maximumImageSize(forAspectRatio aspectRatio: CGFloat) -> CGSize { CGSize(width: 120, height: aspectRatio > 0 ? 120 / aspectRatio : 120) }
}

// MARK: - Limits

public let CPMaximumNumberOfGridImages = 8
public let CPGridTemplateMaximumItems = 8
public let CPMaximumListSectionImageSize = CGSize(width: 44, height: 44)
public let CPMaximumMessageItemImageSize = CGSize(width: 44, height: 44)
public let CPMaximumMessageItemLeadingDetailTextImageSize = CGSize(width: 20, height: 20)
public let CPButtonMaximumImageSize = CGSize(width: 44, height: 44)
public let CPNowPlayingButtonMaximumImageSize = CGSize(width: 20, height: 20)
