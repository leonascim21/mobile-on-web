// A browser version of Apple's QuickLookThumbnailing. Pictures and texts get a real thumbnail, and so do the PDFs
// the app made itself. No browser can draw another PDF, a film or an unknown file for an app: these have an icon with
// their file extension, or the error an iPhone gives when an app asks for a thumbnail and no icon.
@_exported import Foundation
@_exported import UIKit
@_exported import UniformTypeIdentifiers
import PDFKit

/// Carries a thumbnail from the main actor to the code that waits for it.
private struct Made: @unchecked Sendable { let representation: QLThumbnailRepresentation }

open class QLThumbnailGenerator: NSObject {
    private nonisolated(unsafe) static let generator = QLThumbnailGenerator()
    open class var shared: QLThumbnailGenerator { generator }
    public override init() { super.init() }

    @preconcurrency open func generateBestRepresentation(for request: Request, completion completionHandler: @escaping @Sendable (QLThumbnailRepresentation?, (any Error)?) -> Void) {
        nonisolated(unsafe) let request = request
        request.isCancelled = false
        Task { @MainActor in
            do { completionHandler(try request.best(), nil) } catch { completionHandler(nil, error) }
        }
    }
    open func generateBestRepresentation(for request: Request) async throws -> QLThumbnailRepresentation {
        nonisolated(unsafe) let request = request
        request.isCancelled = false
        return try await Task { @MainActor in Made(representation: try request.best()) }.value.representation
    }

    open func generateRepresentations(
        for request: Request, update updateHandler: ((QLThumbnailRepresentation?, QLThumbnailRepresentation.RepresentationType, (any Error)?) -> Void)? = nil
    ) {
        nonisolated(unsafe) let request = request, updateHandler = updateHandler
        request.isCancelled = false
        Task { @MainActor in
            let wanted: [(Request.RepresentationTypes, QLThumbnailRepresentation.RepresentationType)] = [(.icon, .icon), (.lowQualityThumbnail, .lowQualityThumbnail), (.thumbnail, .thumbnail)]
            let types = wanted.filter { request.representationTypes.contains($0.0) }.map(\.1)
            var shown = 0, failure: any Error = QLThumbnailError(.requestInvalid)
            for type in types {
                do {
                    updateHandler?(try request.representation(type), type, nil)
                    shown += 1
                } catch { failure = error }
            }
            if shown == 0 { updateHandler?(nil, types.last ?? .thumbnail, failure) }
        }
    }

    @preconcurrency open func saveBestRepresentation(for request: Request, to fileURL: URL, as contentType: UTType, completion completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        nonisolated(unsafe) let request = request
        request.isCancelled = false
        Task { @MainActor in
            do {
                let image = try request.best().uiImage
                guard let data = contentType == .jpeg ? image.jpegData(compressionQuality: 0.9) : contentType == .png ? image.pngData() : nil else { throw QLThumbnailError(.savingToURLFailed) }
                do { try data.write(to: fileURL) } catch { throw QLThumbnailError(.savingToURLFailed, userInfo: [NSUnderlyingErrorKey: error]) }
                completionHandler(nil)
            } catch { completionHandler(error) }
        }
    }
    open func saveBestRepresentation(for request: Request, to fileURL: URL, as contentType: UTType) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, any Error>) in
            saveBestRepresentation(for: request, to: fileURL, as: contentType) { error in
                if let error { continuation.resume(throwing: error) } else { continuation.resume() }
            }
        }
    }
    @preconcurrency open func saveBestRepresentation(for request: Request, to fileURL: URL, contentType: String, completion completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        saveBestRepresentation(for: request, to: fileURL, as: UTType(contentType) ?? .data, completion: completionHandler)
    }

    open func cancel(_ request: Request) { request.isCancelled = true }

    open class Request: NSObject, NSCopying, NSSecureCoding {
        public struct RepresentationTypes: OptionSet, Sendable {
            public let rawValue: UInt
            public init(rawValue: UInt) { self.rawValue = rawValue }
            public static let icon = RepresentationTypes(rawValue: 1 << 0)
            public static let lowQualityThumbnail = RepresentationTypes(rawValue: 1 << 1)
            public static let thumbnail = RepresentationTypes(rawValue: 1 << 2)
            public static let all = RepresentationTypes(rawValue: UInt.max)
        }

        open private(set) var size: CGSize
        open private(set) var scale: CGFloat
        open private(set) var representationTypes: RepresentationTypes
        open var minimumDimension: CGFloat = 0
        open var iconMode = false
        open var contentType: UTType!
        let url: URL
        var isCancelled = false

        public init(fileAt url: URL, size: CGSize, scale: CGFloat, representationTypes: RepresentationTypes) {
            self.url = url
            self.size = size
            self.scale = scale
            self.representationTypes = representationTypes
            super.init()
        }
        public convenience init(fileAtURL url: URL, size: CGSize, scale: CGFloat, representationTypes: RepresentationTypes) {
            self.init(fileAt: url, size: size, scale: scale, representationTypes: representationTypes)
        }
        public required init?(coder: NSCoder) { nil }
        open class var supportsSecureCoding: Bool { true }
        open func encode(with coder: NSCoder) {}
        open func copy(with zone: NSZone? = nil) -> Any {
            let copy = Request(fileAt: url, size: size, scale: scale, representationTypes: representationTypes)
            copy.minimumDimension = minimumDimension
            copy.iconMode = iconMode
            copy.contentType = contentType
            return copy
        }
    }
}

open class QLThumbnailRepresentation: NSObject {
    public enum RepresentationType: Int, Sendable { case icon = 0, lowQualityThumbnail, thumbnail }
    open private(set) var type: RepresentationType
    open private(set) var uiImage: UIImage
    open private(set) var contentRect: CGRect
    open var cgImage: CGImage { uiImage.cgImage! }

    init(_ type: RepresentationType, _ image: UIImage, contentRect: CGRect? = nil) {
        self.type = type
        uiImage = image
        self.contentRect = contentRect ?? CGRect(origin: .zero, size: image.size)
    }
}

// MARK: - Errors

public let QLThumbnailErrorDomain = QLThumbnailError.errorDomain

public struct QLThumbnailError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case generationFailed = 0, savingToURLFailed, noCachedThumbnail, noCloudThumbnail, requestInvalid, requestCancelled

        /// Lets `catch QLThumbnailError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? QLThumbnailError)?.code == code }
    }
    public static var errorDomain: String { "QLThumbnailErrorDomain" }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }

    public static var generationFailed: Code { .generationFailed }
    public static var savingToURLFailed: Code { .savingToURLFailed }
    public static var noCachedThumbnail: Code { .noCachedThumbnail }
    public static var noCloudThumbnail: Code { .noCloudThumbnail }
    public static var requestInvalid: Code { .requestInvalid }
    public static var requestCancelled: Code { .requestCancelled }
}

// MARK: - Thumbnails of the app's own kinds of file

/// An extension of the app makes these for the system. A web page has no extensions, so none is ever asked for.
open class QLThumbnailProvider: NSObject {
    public override init() { super.init() }
    open func provideThumbnail(for request: QLFileThumbnailRequest, _ handler: @escaping (QLThumbnailReply?, (any Error)?) -> Void) { handler(nil, nil) }
}

open class QLFileThumbnailRequest: NSObject {
    open private(set) var maximumSize = CGSize.zero
    open private(set) var minimumSize = CGSize.zero
    open private(set) var scale: CGFloat = 1
    open private(set) var fileURL = URL(fileURLWithPath: "/")
}

open class QLThumbnailReply: NSObject {
    open var extensionBadge = ""
    public convenience init(contextSize: CGSize, drawing drawingBlock: @escaping (CGContext) -> Bool) { self.init() }
    public convenience init(contextSize: CGSize, currentContextDrawing drawingBlock: @escaping () -> Bool) { self.init() }
    public convenience init(imageFileURL fileURL: URL) { self.init() }
}
