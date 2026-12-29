// A browser stand-in for Apple's VisionKit. A web page has no document camera, no data scanner and no
// Live Text, as an iPhone simulator hasn't: every `isSupported` is false. A document camera that is shown
// all the same tells its delegate that it failed, and scanning throws `ScanningUnavailable.unsupported`.
@_exported import UIKit
@_exported import Vision

// MARK: - Document camera

/// The pages a document camera took. There never is one here.
open class VNDocumentCameraScan: NSObject {
    open var pageCount: Int { 0 }
    open var title: String { "" }
    open func imageOfPage(at index: Int) -> UIImage { UIImage() }
}

@preconcurrency @MainActor
public protocol VNDocumentCameraViewControllerDelegate: AnyObject {
    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan)
    func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController)
    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: any Error)
}

extension VNDocumentCameraViewControllerDelegate {
    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {}
    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {}
    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: any Error) {}
}

@preconcurrency @MainActor
open class VNDocumentCameraViewController: UIViewController {
    open weak var delegate: (any VNDocumentCameraViewControllerDelegate)?
    private var hasFailed = false

    open class var isSupported: Bool { false }

    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    open override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        // The way out of a camera whose app does nothing about the failure.
        let cancel = UIButton(type: .system, primaryAction: UIAction(title: "Cancel") { [weak self] _ in
            guard let self else { return }
            delegate?.documentCameraViewControllerDidCancel(self)
        })
        cancel.tintColor = .white
        cancel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(cancel)
        NSLayoutConstraint.activate([
            cancel.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
            cancel.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -20),
        ])
    }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !hasFailed else { return }
        hasFailed = true
        DispatchQueue.main.async { [self] in
            delegate?.documentCameraViewController(self, didFailWithError: Unavailable(what: "The document camera"))
        }
    }
}

struct Unavailable: LocalizedError, CustomNSError {
    let what: String
    static var errorDomain: String { "com.apple.VisionKit.ErrorDomain" }
    var errorDescription: String? { "\(what) isn’t available on this device." }
    var errorUserInfo: [String: Any] { [NSLocalizedDescriptionKey: errorDescription!] }
}

// MARK: - Data scanner

/// Something a data scanner found in the camera's picture. It never finds anything here.
public enum RecognizedItem: Identifiable {
    case text(Text)
    case barcode(Barcode)

    public struct Bounds: Sendable {
        public var topLeft: CGPoint, topRight: CGPoint, bottomRight: CGPoint, bottomLeft: CGPoint
    }

    public struct Text: Identifiable {
        public let id: UUID
        public let bounds: Bounds
        public let observation: VNRecognizedTextObservation
        public var transcript: String { observation.topCandidates(1).first?.string ?? "" }
    }

    public struct Barcode: Identifiable {
        public let id: UUID
        public let bounds: Bounds
        public let observation: VNBarcodeObservation
        public var payloadStringValue: String? { observation.payloadStringValue }
    }

    public var id: UUID {
        switch self {
        case .text(let text): text.id
        case .barcode(let barcode): barcode.id
        }
    }
    public var bounds: Bounds {
        switch self {
        case .text(let text): text.bounds
        case .barcode(let barcode): barcode.bounds
        }
    }
}

@preconcurrency @MainActor
public protocol DataScannerViewControllerDelegate: AnyObject {
    func dataScannerDidZoom(_ dataScanner: DataScannerViewController)
    func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem)
    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem])
    func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem])
    func dataScanner(_ dataScanner: DataScannerViewController, didRemove removedItems: [RecognizedItem], allItems: [RecognizedItem])
    func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable)
}

extension DataScannerViewControllerDelegate {
    public func dataScannerDidZoom(_ dataScanner: DataScannerViewController) {}
    public func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) {}
    public func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {}
    public func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) {}
    public func dataScanner(_ dataScanner: DataScannerViewController, didRemove removedItems: [RecognizedItem], allItems: [RecognizedItem]) {}
    public func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {}
}

@preconcurrency @MainActor
open class DataScannerViewController: UIViewController {
    public enum QualityLevel: Hashable, Sendable { case balanced, fast, accurate }
    public enum TextContentType: Hashable, Sendable {
        case dateTimeDuration, emailAddress, flightNumber, fullStreetAddress, shipmentTrackingNumber, telephoneNumber, URL, currency
    }
    public enum ScanningUnavailable: Error, Hashable, Sendable { case unsupported, cameraRestricted }

    public struct RecognizedDataType: Hashable {
        private enum Kind: Hashable { case text([String], TextContentType?), barcode([VNBarcodeSymbology]) }
        private let kind: Kind
        public static func text(languages: [String] = [], textContentType: TextContentType? = nil) -> RecognizedDataType {
            RecognizedDataType(kind: .text(languages, textContentType))
        }
        public static func barcode(symbologies: [VNBarcodeSymbology] = []) -> RecognizedDataType {
            RecognizedDataType(kind: .barcode(symbologies))
        }
    }

    open class var isSupported: Bool { false }
    open class var isAvailable: Bool { false }
    open class var supportedTextRecognitionLanguages: [String] { [] }

    open weak var delegate: (any DataScannerViewControllerDelegate)?
    public final let recognizedDataTypes: Set<RecognizedDataType>
    public final let qualityLevel: QualityLevel
    public final let recognizesMultipleItems: Bool
    public final let isHighFrameRateTrackingEnabled: Bool
    public final let isPinchToZoomEnabled: Bool
    public final let isGuidanceEnabled: Bool
    public final let isHighlightingEnabled: Bool

    public init(
        recognizedDataTypes: Set<RecognizedDataType>, qualityLevel: QualityLevel = .balanced, recognizesMultipleItems: Bool = false,
        isHighFrameRateTrackingEnabled: Bool = true, isPinchToZoomEnabled: Bool = true, isGuidanceEnabled: Bool = true,
        isHighlightingEnabled: Bool = false
    ) {
        self.recognizedDataTypes = recognizedDataTypes
        self.qualityLevel = qualityLevel
        self.recognizesMultipleItems = recognizesMultipleItems
        self.isHighFrameRateTrackingEnabled = isHighFrameRateTrackingEnabled
        self.isPinchToZoomEnabled = isPinchToZoomEnabled
        self.isGuidanceEnabled = isGuidanceEnabled
        self.isHighlightingEnabled = isHighlightingEnabled
        super.init(nibName: nil, bundle: nil)
    }
    public required init?(coder: NSCoder) { nil }

    open var isScanning: Bool { false }
    open func startScanning() throws { throw ScanningUnavailable.unsupported }
    open func stopScanning() {}
    open func capturePhoto() async throws -> UIImage { throw ScanningUnavailable.unsupported }
    /// Waits for ever, as nothing is scanned.
    open var recognizedItems: AsyncStream<[RecognizedItem]> { AsyncStream { _ in } }

    open var regionOfInterest: CGRect?
    open var zoomFactor = 1.0
    open var minZoomFactor: Double { 1 }
    open var maxZoomFactor: Double { 1 }
    public private(set) lazy var overlayContainerView = UIView()

    open override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        overlayContainerView.frame = view.bounds
        overlayContainerView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(overlayContainerView)
    }
}

// MARK: - Live Text

/// Finds text and codes in pictures. Every analysis fails here.
public final class ImageAnalyzer: Sendable {
    public struct AnalysisTypes: OptionSet, Sendable {
        public var rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let text = AnalysisTypes(rawValue: 1)
        public static let machineReadableCode = AnalysisTypes(rawValue: 1 << 1)
        public static let visualLookUp = AnalysisTypes(rawValue: 1 << 4)
    }

    public struct Configuration: Sendable {
        public let analysisTypes: AnalysisTypes
        public var locales: [String] = []
        public init(_ types: AnalysisTypes) { analysisTypes = types }
    }

    public init() {}
    public static var isSupported: Bool { false }
    public static var supportedTextRecognitionLanguages: [String] { [] }

    public func analyze(_ image: UIImage, configuration: Configuration) async throws -> ImageAnalysis { throw unavailable }
    public func analyze(_ image: UIImage, orientation: UIImage.Orientation, configuration: Configuration) async throws -> ImageAnalysis { throw unavailable }
    public func analyze(_ cgImage: CGImage, orientation: CGImagePropertyOrientation, configuration: Configuration) async throws -> ImageAnalysis { throw unavailable }
    public func analyze(imageAt url: URL, orientation: CGImagePropertyOrientation, configuration: Configuration) async throws -> ImageAnalysis { throw unavailable }
    private var unavailable: Unavailable { Unavailable(what: "Image analysis") }
}

public final class ImageAnalysis {
    init() {}
    public var transcript: String { "" }
    public func hasResults(for analysisTypes: ImageAnalyzer.AnalysisTypes) -> Bool { false }
}

@preconcurrency @MainActor
public protocol ImageAnalysisInteractionDelegate: AnyObject {
    func contentsRect(for interaction: ImageAnalysisInteraction) -> CGRect
    func contentView(for interaction: ImageAnalysisInteraction) -> UIView?
    func presentingViewController(for interaction: ImageAnalysisInteraction) -> UIViewController?
    func interaction(_ interaction: ImageAnalysisInteraction, shouldBeginAt point: CGPoint, for interactionType: ImageAnalysisInteraction.InteractionTypes) -> Bool
    func interaction(_ interaction: ImageAnalysisInteraction, highlightSelectedItemsDidChange highlightSelectedItems: Bool)
    func interaction(_ interaction: ImageAnalysisInteraction, liveTextButtonDidChangeToVisible visible: Bool)
    func textSelectionDidChange(_ interaction: ImageAnalysisInteraction)
}

extension ImageAnalysisInteractionDelegate {
    public func contentsRect(for interaction: ImageAnalysisInteraction) -> CGRect { CGRect(x: 0, y: 0, width: 1, height: 1) }
    public func contentView(for interaction: ImageAnalysisInteraction) -> UIView? { nil }
    public func presentingViewController(for interaction: ImageAnalysisInteraction) -> UIViewController? { nil }
    public func interaction(_ interaction: ImageAnalysisInteraction, shouldBeginAt point: CGPoint, for interactionType: ImageAnalysisInteraction.InteractionTypes) -> Bool { true }
    public func interaction(_ interaction: ImageAnalysisInteraction, highlightSelectedItemsDidChange highlightSelectedItems: Bool) {}
    public func interaction(_ interaction: ImageAnalysisInteraction, liveTextButtonDidChangeToVisible visible: Bool) {}
    public func textSelectionDidChange(_ interaction: ImageAnalysisInteraction) {}
}

/// Live Text on a picture. As there is never an analysis to show, there is nothing to select or to tap.
@preconcurrency @MainActor
public final class ImageAnalysisInteraction: NSObject, UIInteraction {
    public struct InteractionTypes: OptionSet, Sendable {
        public var rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let automatic = InteractionTypes(rawValue: 1)
        public static let textSelection = InteractionTypes(rawValue: 1 << 1)
        public static let dataDetectors = InteractionTypes(rawValue: 1 << 2)
        public static let imageSubject = InteractionTypes(rawValue: 1 << 3)
        public static let visualLookUp = InteractionTypes(rawValue: 1 << 4)
        public static let automaticTextOnly = InteractionTypes(rawValue: 1 << 5)
    }

    public weak var delegate: (any ImageAnalysisInteractionDelegate)?
    public private(set) weak var view: UIView?
    public var analysis: ImageAnalysis?
    public var preferredInteractionTypes: InteractionTypes = []
    public var activeInteractionTypes: InteractionTypes { [] }
    public var allowLongPressForDataDetectorsInTextMode = true
    public var isSupplementaryInterfaceHidden = false
    public var supplementaryInterfaceContentInsets = UIEdgeInsets.zero
    public var supplementaryInterfaceFont: UIFont?
    /// Stays false: there is nothing to highlight.
    public var selectableItemsHighlighted: Bool { get { false } set {} }
    public var liveTextButtonVisible: Bool { false }
    public var hasActiveTextSelection: Bool { false }
    public var contentsRect: CGRect { delegate?.contentsRect(for: self) ?? CGRect(x: 0, y: 0, width: 1, height: 1) }
    public var text: String { "" }
    public var selectedText: String { "" }
    public var selectedAttributedText: AttributedString { AttributedString() }
    /// Stays empty: there is no text to select.
    public var selectedRanges: [Range<String.Index>] { get { [] } set {} }

    /// Something that stands out from a picture's background. None is ever found.
    public struct Subject: Hashable {
        let id: UUID
        @MainActor public var bounds: CGRect { .zero }
        @MainActor public var image: UIImage { get async throws { throw SubjectUnavailable.imageUnavailable } }
    }
    public enum SubjectUnavailable: Error, Hashable, Sendable { case imageUnavailable }
    public var subjects: Set<Subject> { get async { [] } }
    public var highlightedSubjects: Set<Subject> = []
    public func subject(at point: CGPoint) async -> Subject? { nil }
    public func image(for subjects: Set<Subject>) async throws -> UIImage { throw SubjectUnavailable.imageUnavailable }

    public override init() { super.init() }
    public convenience init(_ delegate: any ImageAnalysisInteractionDelegate) {
        self.init()
        self.delegate = delegate
    }

    public func willMove(to view: UIView?) {}
    public func didMove(to view: UIView?) { self.view = view }
    public func setSupplementaryInterfaceHidden(_ hidden: Bool, animated: Bool) { isSupplementaryInterfaceHidden = hidden }
    public func setContentsRectNeedsUpdate() {}
    public func resetTextSelection() {}
    public func hasInteractiveItem(at point: CGPoint) -> Bool { false }
    public func hasText(at point: CGPoint) -> Bool { false }
    public func hasDataDetector(at point: CGPoint) -> Bool { false }
    public func hasSupplementaryInterface(at point: CGPoint) -> Bool { false }
    public func analysisHasText(at point: CGPoint) -> Bool { false }
}
