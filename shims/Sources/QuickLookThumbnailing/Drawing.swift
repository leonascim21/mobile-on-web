import Foundation
import PDFKit
import SwiftUI
import UIKit
import UniformTypeIdentifiers

@MainActor
extension QLThumbnailGenerator.Request {
    /// The thumbnail if there can be one, or else the icon, as far as the app wants either.
    func best() throws -> QLThumbnailRepresentation {
        if !representationTypes.isDisjoint(with: [.thumbnail, .lowQualityThumbnail]) {
            do { return try representation(representationTypes.contains(.thumbnail) ? .thumbnail : .lowQualityThumbnail) } catch {
                guard representationTypes.contains(.icon), (error as? QLThumbnailError)?.code == .generationFailed else { throw error }
            }
        }
        guard representationTypes.contains(.icon) else { throw QLThumbnailError(.requestInvalid) }
        return try representation(.icon)
    }

    func representation(_ type: QLThumbnailRepresentation.RepresentationType) throws -> QLThumbnailRepresentation {
        if isCancelled { throw QLThumbnailError(.requestCancelled) }
        guard size.width > 0, size.height > 0, scale > 0, url.isFileURL, FileManager.default.fileExists(atPath: url.path) else { throw QLThumbnailError(.requestInvalid) }
        if type == .icon { return QLThumbnailRepresentation(.icon, icon) }
        guard let content, max(content.size.width, content.size.height) >= minimumDimension else { throw QLThumbnailError(.generationFailed) }
        guard iconMode else { return QLThumbnailRepresentation(type, content) }
        let edge = CGRect(origin: .zero, size: content.size)
        return QLThumbnailRepresentation(type, drawn(content.size) { context in
            content.draw(in: edge)
            UIColor(white: 0.6, alpha: 1).setStroke()
            context.stroke(edge.insetBy(dx: 0.5, dy: 0.5))
        }, contentRect: edge)
    }

    private var kind: UTType? { contentType ?? UTType(filenameExtension: url.pathExtension) }

    /// What is in the file, as large as it fits and in its own proportions.
    private var content: UIImage? {
        guard let data = try? Data(contentsOf: url), !data.isEmpty else { return nil }
        if let picture = UIImage(data: data) {
            let factor = min(size.width / picture.size.width, size.height / picture.size.height, 1 / scale * max(picture.scale, 1))
            let fitted = CGSize(width: max(1, picture.size.width * factor), height: max(1, picture.size.height * factor))
            return drawn(fitted) { context in
                guard let pixels = picture.cgImage else { return picture.draw(in: CGRect(origin: .zero, size: fitted)) }
                context.translateBy(x: 0, y: fitted.height)
                context.scaleBy(x: 1, y: -1)
                context.draw(pixels, in: CGRect(origin: .zero, size: fitted))
            }
        }
        if data.starts(with: Array("%PDF-".utf8)) {
            // A page that can't be drawn has no text either, and a page that is truly empty doesn't need one.
            guard let page = PDFDocument(data: data)?.page(at: 0), page.string != nil else { return nil }
            return page.thumbnail(of: size, for: .mediaBox)
        }
        guard isText, let text = String(data: data, encoding: .utf8), !text.isEmpty else { return nil }
        // A sheet of paper with the beginning of the text, at the size it has on a letter page.
        let height = min(size.height, size.width * 11 / 8.5), sheet = CGSize(width: height * 8.5 / 11, height: height), zoom = height / 792
        return drawn(sheet) { context in
            UIColor.white.setFill()
            context.fill(CGRect(origin: .zero, size: sheet))
            (String(text.prefix(4000)) as NSString).draw(
                in: CGRect(origin: .zero, size: sheet).insetBy(dx: 40 * zoom, dy: 40 * zoom),
                withAttributes: [.font: UIFont.systemFont(ofSize: 18 * zoom), .foregroundColor: UIColor.black]
            )
        }
    }

    private var isText: Bool {
        if ["md", "markdown", "log", "yml", "yaml", "toml", "ini", "strings", "swift", "js", "css", "py", "sh"].contains(url.pathExtension.lowercased()) { return true }
        guard let kind, !kind.conforms(to: .rtf) else { return false }
        return kind.conforms(to: .text) || kind.conforms(to: .json) || kind.conforms(to: .xml)
    }

    /// A sheet with a folded corner and the file's extension.
    private var icon: UIImage {
        let height = min(size.height, size.width / 0.77), sheet = CGSize(width: height * 0.77, height: height), fold = height * 0.22
        let name = String((url.pathExtension.isEmpty ? kind?.preferredFilenameExtension ?? "" : url.pathExtension).uppercased().prefix(5))
        return drawn(sheet) { context in
            let edge = CGRect(origin: .zero, size: sheet).insetBy(dx: 0.5, dy: 0.5)
            let paper = UIBezierPath()
            paper.move(to: CGPoint(x: edge.minX, y: edge.minY))
            paper.addLine(to: CGPoint(x: edge.maxX - fold, y: edge.minY))
            paper.addLine(to: CGPoint(x: edge.maxX, y: edge.minY + fold))
            paper.addLine(to: CGPoint(x: edge.maxX, y: edge.maxY))
            paper.addLine(to: CGPoint(x: edge.minX, y: edge.maxY))
            paper.close()
            UIColor.white.setFill()
            paper.fill()
            let corner = UIBezierPath()
            corner.move(to: CGPoint(x: edge.maxX - fold, y: edge.minY))
            corner.addLine(to: CGPoint(x: edge.maxX - fold, y: edge.minY + fold))
            corner.addLine(to: CGPoint(x: edge.maxX, y: edge.minY + fold))
            corner.close()
            UIColor(white: 0.88, alpha: 1).setFill()
            corner.fill()
            UIColor(white: 0.7, alpha: 1).setStroke()
            paper.stroke()
            corner.stroke()
            let text = name as NSString, attributes: [NSAttributedString.Key: Any] = [.font: UIFont.boldSystemFont(ofSize: height * 0.16), .foregroundColor: UIColor(white: 0.45, alpha: 1)]
            let taken = text.size(withAttributes: attributes)
            text.draw(at: CGPoint(x: (sheet.width - taken.width) / 2, y: height * 0.72 - taken.height / 2), withAttributes: attributes)
        }
    }

    private func drawn(_ size: CGSize, _ actions: (CGContext) -> Void) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        return UIGraphicsImageRenderer(size: size, format: format).image { actions($0.cgContext) }
    }
}
