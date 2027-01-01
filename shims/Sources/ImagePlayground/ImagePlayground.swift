// A browser stand-in for Apple's ImagePlayground. Its image models don't run in a web page, so this is
// a device without Image Playground: it says it isn't available, and its sheet closes as if cancelled.
@_exported import SwiftUI
@_exported import UIKit
@_exported import PencilKit

public struct ImagePlaygroundStyle: Codable, Hashable, Identifiable, Sendable {
    public let id: String
    public static let animation = ImagePlaygroundStyle(id: "animation")
    public static let illustration = ImagePlaygroundStyle(id: "illustration")
    public static let sketch = ImagePlaygroundStyle(id: "sketch")
    public static let emoji = ImagePlaygroundStyle(id: "emoji")
    public static let externalProvider = ImagePlaygroundStyle(id: "external-provider")
    public static let any = ImagePlaygroundStyle(id: "any")
    public static var all: [ImagePlaygroundStyle] { [.animation, .illustration, .sketch] }
}

public struct ImagePlaygroundConcept {
    enum Kind { case text(String), extracted(String, String?), image(CGImage), url(URL), drawing(PKDrawing) }
    let kind: Kind

    public static func text(_ text: String) -> ImagePlaygroundConcept { .init(kind: .text(text)) }
    public static func extracted(from text: String, title: String? = nil) -> ImagePlaygroundConcept { .init(kind: .extracted(text, title)) }
    public static func image(_ image: CGImage) -> ImagePlaygroundConcept { .init(kind: .image(image)) }
    /// Nil without a picture at the address, as on a device.
    public static func image(_ url: URL) -> ImagePlaygroundConcept? {
        url.isFileURL && FileManager.default.fileExists(atPath: url.path) ? .init(kind: .url(url)) : nil
    }
    public static func drawing(_ drawing: PKDrawing) -> ImagePlaygroundConcept { .init(kind: .drawing(drawing)) }
}

public enum ImagePlaygroundPersonalizationPolicy: Int, Sendable { case automatic = 0, enabled, disabled }

public struct ImagePlaygroundOptions: Sendable {
    public enum Personalization: Int, Sendable { case automatic = 0, enabled, disabled }
    public enum CreationVariety: Int, Sendable { case automatic = 0, low, high }
    public enum CreationStrategy: String, Codable, Sendable { case automatic, generateNew, editExisting }
    public struct SizeSpecification: Hashable, Sendable {
        let size: CGSize?
        public static func closest(to size: CGSize) -> SizeSpecification { SizeSpecification(size: size) }
        public func hash(into hasher: inout Hasher) {
            hasher.combine(size?.width)
            hasher.combine(size?.height)
        }
    }
    public var personalization = Personalization.automatic
    public var creationVariety = CreationVariety.automatic
    public var creationStrategy = CreationStrategy.automatic
    public var sizeSpecification = SizeSpecification(size: nil)
    public init() {}
}

/// Makes images without a sheet. There is never one: making it says that it isn't supported.
public final class ImageCreator: Sendable {
    public enum Error: Swift.Error, LocalizedError, CustomNSError, CaseIterable, Sendable {
        case notSupported, unavailable, creationCancelled, faceInImageTooSmall, unsupportedLanguage, unsupportedInputImage
        case backgroundCreationForbidden, creationFailed, conceptsRequirePersonIdentity

        public static var errorDomain: String { "ImagePlayground.ImageCreator.Error" }
        public var errorCode: Int { Self.allCases.firstIndex(of: self) ?? 0 }
        public var errorDescription: String? {
            switch self {
            case .notSupported: "Image creation isn’t supported on this device."
            case .unavailable: "Image creation isn’t available right now."
            case .creationCancelled: "Image creation was cancelled."
            case .faceInImageTooSmall: "The face in the image is too small."
            case .unsupportedLanguage: "This language isn’t supported."
            case .unsupportedInputImage: "The image isn’t supported."
            case .backgroundCreationForbidden: "Images can’t be created in the background."
            case .creationFailed: "The image couldn’t be created."
            case .conceptsRequirePersonIdentity: "The person in the image couldn’t be identified."
            }
        }
    }

    public struct CreatedImage { public let cgImage: CGImage }

    public let availableStyles: [ImagePlaygroundStyle] = []
    public init() async throws { throw Error.notSupported }

    public func images(for concepts: [ImagePlaygroundConcept], style: ImagePlaygroundStyle, limit: Int) -> some AsyncSequence<CreatedImage, any Swift.Error> {
        AsyncThrowingStream { $0.finish(throwing: Error.notSupported) }
    }
    public func images(
        for concepts: [ImagePlaygroundConcept], style: ImagePlaygroundStyle, options: ImagePlaygroundOptions, limit: Int
    ) -> some AsyncSequence<CreatedImage, any Swift.Error> {
        AsyncThrowingStream { $0.finish(throwing: Error.notSupported) }
    }
}

// MARK: - The sheet

@preconcurrency @MainActor
public protocol _ImagePlaygroundViewControllerDelegate: AnyObject {
    func imagePlaygroundViewController(_ imagePlaygroundViewController: ImagePlaygroundViewController, didCreateImageAt imageURL: URL)
    func imagePlaygroundViewControllerDidCancel(_ imagePlaygroundViewController: ImagePlaygroundViewController)
}

extension _ImagePlaygroundViewControllerDelegate {
    public func imagePlaygroundViewControllerDidCancel(_ imagePlaygroundViewController: ImagePlaygroundViewController) {}
}

/// Shown anyway, it says that it was cancelled and closes.
@preconcurrency @MainActor
open class ImagePlaygroundViewController: UIViewController {
    public typealias Delegate = _ImagePlaygroundViewControllerDelegate

    open nonisolated class var isAvailable: Bool { false }
    open weak var delegate: (any Delegate)?
    public var concepts: [ImagePlaygroundConcept] = []
    public var sourceImage: UIImage?
    public var allowedGenerationStyles = ImagePlaygroundStyle.all
    public var selectedGenerationStyle = ImagePlaygroundStyle.animation
    public var personalizationPolicy = ImagePlaygroundPersonalizationPolicy.automatic
    public var options = ImagePlaygroundOptions()
    private var hasFinished = false

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !hasFinished else { return }
        hasFinished = true
        DispatchQueue.main.async { [self] in
            delegate?.imagePlaygroundViewControllerDidCancel(self)
            if viewIfLoaded?.window != nil, !isBeingDismissed { dismiss(animated: true) }
        }
    }
}

extension EnvironmentValues {
    /// Whether the device has Image Playground.
    public var supportsImagePlayground: Bool { false }
}

private struct ImagePlaygroundSheet: ViewModifier {
    @Binding var isPresented: Bool
    let onCancellation: (() -> Void)?

    func body(content: Content) -> some View {
        content.onChange(of: isPresented, initial: true) { _, isShown in
            guard isShown else { return }
            DispatchQueue.main.async {
                isPresented = false
                onCancellation?()
            }
        }
    }
}

@MainActor
extension View {
    public func imagePlaygroundSheet(
        isPresented: Binding<Bool>, concepts: [ImagePlaygroundConcept] = [], sourceImage: Image? = nil,
        onCompletion: @escaping (URL) -> Void, onCancellation: (() -> Void)? = nil
    ) -> some View { modifier(ImagePlaygroundSheet(isPresented: isPresented, onCancellation: onCancellation)) }

    public func imagePlaygroundSheet(
        isPresented: Binding<Bool>, concepts: [ImagePlaygroundConcept] = [], sourceImageURL: URL,
        onCompletion: @escaping (URL) -> Void, onCancellation: (() -> Void)? = nil
    ) -> some View { modifier(ImagePlaygroundSheet(isPresented: isPresented, onCancellation: onCancellation)) }

    public func imagePlaygroundSheet(
        isPresented: Binding<Bool>, concept: String, sourceImage: Image? = nil,
        onCompletion: @escaping (URL) -> Void, onCancellation: (() -> Void)? = nil
    ) -> some View { modifier(ImagePlaygroundSheet(isPresented: isPresented, onCancellation: onCancellation)) }

    public func imagePlaygroundSheet(
        isPresented: Binding<Bool>, concept: String, sourceImageURL: URL,
        onCompletion: @escaping (URL) -> Void, onCancellation: (() -> Void)? = nil
    ) -> some View { modifier(ImagePlaygroundSheet(isPresented: isPresented, onCancellation: onCancellation)) }
}

extension View {
    public nonisolated func imagePlaygroundGenerationStyle(_ style: ImagePlaygroundStyle, in allowedStyles: [ImagePlaygroundStyle] = ImagePlaygroundStyle.all) -> some View { self }
    public nonisolated func imagePlaygroundPersonalizationPolicy(_ policy: ImagePlaygroundPersonalizationPolicy = .automatic) -> some View { self }
    public nonisolated func imagePlaygroundOptions(_ options: ImagePlaygroundOptions = ImagePlaygroundOptions()) -> some View { self }
}
