import Foundation
import CoreImage
import CoreVideo

// Copying a picture from one pixel buffer to another, with another size, order of colours or direction.

public final class VTPixelTransferSession: PropertySession, Hashable {
    var properties: [String: Any] = [:]
    var isValid = true
    static var keys: Set<String> { [
        kVTPixelTransferPropertyKey_ScalingMode, kVTPixelTransferPropertyKey_DownsamplingMode, kVTPixelTransferPropertyKey_RealTime,
        kVTPixelTransferPropertyKey_DestinationCleanAperture, kVTPixelTransferPropertyKey_DestinationPixelAspectRatio,
        kVTPixelTransferPropertyKey_DestinationColorPrimaries, kVTPixelTransferPropertyKey_DestinationTransferFunction,
        kVTPixelTransferPropertyKey_DestinationYCbCrMatrix, kVTPixelTransferPropertyKey_DestinationICCProfile,
    ] }
    public static func == (a: VTPixelTransferSession, b: VTPixelTransferSession) -> Bool { a === b }
    public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
}

@discardableResult
public func VTPixelTransferSessionCreate(
    allocator: CFAllocator?, pixelTransferSessionOut: UnsafeMutablePointer<VTPixelTransferSession?>
) -> OSStatus {
    pixelTransferSessionOut.pointee = VTPixelTransferSession()
    return noErr
}

public func VTPixelTransferSessionInvalidate(_ session: VTPixelTransferSession) { session.isValid = false }

/// Without a scaling mode the picture is stretched to the new size, as on an iPhone. Colours keep their values.
@discardableResult
public func VTPixelTransferSessionTransferImage(
    _ session: VTPixelTransferSession, from sourceBuffer: CVPixelBuffer, to destinationBuffer: CVPixelBuffer
) -> OSStatus {
    guard session.isValid else { return kVTInvalidSessionErr }
    let from = sourceBuffer, to = destinationBuffer
    CVBufferPropagateAttachments(from, to)
    if CVPixelBufferGetPixelFormatType(from) == CVPixelBufferGetPixelFormatType(to), from.width == to.width, from.height == to.height {
        copyRows(from, to)
        return noErr
    }
    guard isWritable(to), let picture = Picture(from) else { return kVTPixelTransferNotSupportedErr }
    if let matrix = session.properties[kVTPixelTransferPropertyKey_DestinationYCbCrMatrix] as? String {
        CVBufferSetAttachment(to, kCVImageBufferYCbCrMatrixKey, matrix, .shouldPropagate)
    }
    picture.scaled(to.width, to.height, session.properties[kVTPixelTransferPropertyKey_ScalingMode] as? String).write(to)
    return noErr
}

public final class VTPixelRotationSession: PropertySession, Hashable {
    var properties: [String: Any] = [:]
    var isValid = true
    static var keys: Set<String> { [
        kVTPixelRotationPropertyKey_Rotation, kVTPixelRotationPropertyKey_FlipHorizontalOrientation,
        kVTPixelRotationPropertyKey_FlipVerticalOrientation,
    ] }
    public static func == (a: VTPixelRotationSession, b: VTPixelRotationSession) -> Bool { a === b }
    public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
}

@discardableResult
public func VTPixelRotationSessionCreate(
    _ allocator: CFAllocator?, _ pixelRotationSessionOut: UnsafeMutablePointer<VTPixelRotationSession?>
) -> OSStatus {
    pixelRotationSessionOut.pointee = VTPixelRotationSession()
    return noErr
}

public func VTPixelRotationSessionInvalidate(_ session: VTPixelRotationSession) { session.isValid = false }

@discardableResult
public func VTPixelRotationSessionRotateImage(
    _ session: VTPixelRotationSession, _ sourceBuffer: CVPixelBuffer, _ destinationBuffer: CVPixelBuffer
) -> OSStatus {
    guard session.isValid else { return kVTInvalidSessionErr }
    guard isWritable(destinationBuffer), let picture = Picture(sourceBuffer) else { return kVTPixelRotationNotSupportedErr }
    let isOn = { (key: String) in session.properties[key] as? Bool ?? (session.properties[key] as? NSNumber)?.boolValue ?? false }
    let turned = picture.turned(
        session.properties[kVTPixelRotationPropertyKey_Rotation] as? String ?? kVTRotation_0,
        isMirrored: isOn(kVTPixelRotationPropertyKey_FlipHorizontalOrientation), isUpsideDown: isOn(kVTPixelRotationPropertyKey_FlipVerticalOrientation)
    )
    CVBufferPropagateAttachments(sourceBuffer, destinationBuffer)
    turned.scaled(destinationBuffer.width, destinationBuffer.height, nil).write(destinationBuffer)
    return noErr
}

// MARK: - The pixels

/// Where red, green, blue and alpha are in a pixel, and how many bytes it has.
private func order(_ format: OSType) -> (r: Int, g: Int, b: Int, a: Int?, step: Int)? {
    switch format {
    case kCVPixelFormatType_32BGRA: (2, 1, 0, 3, 4)
    case kCVPixelFormatType_32ARGB: (1, 2, 3, 0, 4)
    case kCVPixelFormatType_32ABGR: (3, 2, 1, 0, 4)
    case kCVPixelFormatType_32RGBA: (0, 1, 2, 3, 4)
    case kCVPixelFormatType_24RGB: (0, 1, 2, nil, 3)
    case kCVPixelFormatType_24BGR: (2, 1, 0, nil, 3)
    default: nil
    }
}

private func isBiplanar(_ format: OSType) -> Bool {
    [kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange, kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
     kCVPixelFormatType_422YpCbCr8BiPlanarVideoRange, kCVPixelFormatType_422YpCbCr8BiPlanarFullRange].contains(format)
}

private func isWritable(_ buffer: CVPixelBuffer) -> Bool {
    let format = CVPixelBufferGetPixelFormatType(buffer)
    return order(format) != nil || isBiplanar(format)
}

func isReadable(_ buffer: CVPixelBuffer) -> Bool {
    isWritable(buffer) || CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_OneComponent8
}

private func copyRows(_ from: CVPixelBuffer, _ to: CVPixelBuffer) {
    for plane in 0..<max(1, CVPixelBufferGetPlaneCount(from)) {
        guard let source = CVPixelBufferGetBaseAddressOfPlane(from, plane), let target = CVPixelBufferGetBaseAddressOfPlane(to, plane) else { continue }
        let row = CVPixelBufferGetBytesPerRowOfPlane(from, plane), other = CVPixelBufferGetBytesPerRowOfPlane(to, plane)
        for y in 0..<CVPixelBufferGetHeightOfPlane(from, plane) {
            (target + y * other).copyMemory(from: source + y * row, byteCount: min(row, other))
        }
    }
}

/// A picture as red, green, blue and alpha.
private struct Picture {
    var width: Int, height: Int
    var pixels: [UInt8]

    init(width: Int, height: Int) {
        self.width = width
        self.height = height
        pixels = [UInt8](repeating: 0, count: width * height * 4)
        for alpha in stride(from: 3, to: pixels.count, by: 4) { pixels[alpha] = 255 }
    }

    init?(_ buffer: CVPixelBuffer) {
        guard isReadable(buffer), let data = CIImage(cvPixelBuffer: buffer).cgImage?.dataProvider?.data else { return nil }
        width = buffer.width
        height = buffer.height
        pixels = [UInt8](data)
    }

    func turned(_ rotation: String, isMirrored: Bool, isUpsideDown: Bool) -> Picture {
        let swaps = rotation == kVTRotation_CW90 || rotation == kVTRotation_CCW90
        var result = Picture(width: swaps ? height : width, height: swaps ? width : height)
        for y in 0..<height {
            for x in 0..<width {
                var (left, top) = switch rotation {
                case kVTRotation_CW90: (height - 1 - y, x)
                case kVTRotation_CCW90: (y, width - 1 - x)
                case kVTRotation_180: (width - 1 - x, height - 1 - y)
                default: (x, y)
                }
                if isMirrored { left = result.width - 1 - left }
                if isUpsideDown { top = result.height - 1 - top }
                let s = (y * width + x) * 4, d = (top * result.width + left) * 4
                for part in 0..<4 { result.pixels[d + part] = pixels[s + part] }
            }
        }
        return result
    }

    func scaled(_ newWidth: Int, _ newHeight: Int, _ mode: String?) -> Picture {
        if newWidth == width, newHeight == height { return self }
        var across = Float(newWidth) / Float(width), down = Float(newHeight) / Float(height)
        if mode == kVTScalingMode_Letterbox { (across, down) = (min(across, down), min(across, down)) }
        if mode == kVTScalingMode_Trim { (across, down) = (max(across, down), max(across, down)) }
        // How far the picture is from the edges: black is left there, or that much is cut off.
        let left = (Float(newWidth) - Float(width) * across) / 2, top = (Float(newHeight) - Float(height) * down) / 2
        var result = Picture(width: newWidth, height: newHeight)
        for y in 0..<newHeight {
            let row = (Float(y) + 0.5 - top) / down
            guard row >= 0, row < Float(height) else { continue }
            let v = min(max(row - 0.5, 0), Float(height - 1)), above = Int(v), below = min(above + 1, height - 1), v1 = v - Float(above)
            for x in 0..<newWidth {
                let column = (Float(x) + 0.5 - left) / across
                guard column >= 0, column < Float(width) else { continue }
                let u = min(max(column - 0.5, 0), Float(width - 1)), before = Int(u), after = min(before + 1, width - 1), u1 = u - Float(before)
                let d = (y * newWidth + x) * 4
                for part in 0..<4 {
                    let a = Float(pixels[(above * width + before) * 4 + part]), b = Float(pixels[(above * width + after) * 4 + part])
                    let c = Float(pixels[(below * width + before) * 4 + part]), e = Float(pixels[(below * width + after) * 4 + part])
                    result.pixels[d + part] = UInt8((a + (b - a) * u1) * (1 - v1) + (c + (e - c) * u1) * v1 + 0.5)
                }
            }
        }
        return result
    }

    /// Only for a buffer that is writable and has the size of the picture.
    func write(_ buffer: CVPixelBuffer) {
        let format = CVPixelBufferGetPixelFormatType(buffer)
        if let order = order(format) {
            guard let base = CVPixelBufferGetBaseAddress(buffer)?.assumingMemoryBound(to: UInt8.self) else { return }
            for y in 0..<height {
                let row = base + y * CVPixelBufferGetBytesPerRow(buffer)
                for x in 0..<width {
                    let s = (y * width + x) * 4, pixel = row + x * order.step
                    pixel[order.r] = pixels[s]
                    pixel[order.g] = pixels[s + 1]
                    pixel[order.b] = pixels[s + 2]
                    if let alpha = order.a { pixel[alpha] = pixels[s + 3] }
                }
            }
            return
        }
        guard let light = CVPixelBufferGetBaseAddressOfPlane(buffer, 0)?.assumingMemoryBound(to: UInt8.self),
              let color = CVPixelBufferGetBaseAddressOfPlane(buffer, 1)?.assumingMemoryBound(to: UInt8.self) else { return }
        // The weights a reader of this buffer goes by: the ones it names, or those for its size.
        let named = CVBufferCopyAttachment(buffer, kCVImageBufferYCbCrMatrixKey, nil) as? String
        let isSmall = named.map { $0 == kCVImageBufferYCbCrMatrix_ITU_R_601_4 } ?? (height < 720)
        let kr: Float = isSmall ? 0.299 : 0.2126, kb: Float = isSmall ? 0.114 : 0.0722
        let isFull = format == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange || format == kCVPixelFormatType_422YpCbCr8BiPlanarFullRange
        let lightScale: Float = isFull ? 1 : 219 / 255, colorScale: Float = isFull ? 1 : 224 / 255, black: Float = isFull ? 0 : 16
        let down = CVPixelBufferGetHeightOfPlane(buffer, 1) < height ? 2 : 1
        func byte(_ value: Float) -> UInt8 { UInt8(min(max(value + 0.5, 0), 255)) }
        for y in 0..<height {
            let row = light + y * CVPixelBufferGetBytesPerRowOfPlane(buffer, 0), colors = color + y / down * CVPixelBufferGetBytesPerRowOfPlane(buffer, 1)
            for x in 0..<width {
                let s = (y * width + x) * 4
                let r = Float(pixels[s]), g = Float(pixels[s + 1]), b = Float(pixels[s + 2]), luma = kr * r + (1 - kr - kb) * g + kb * b
                row[x] = byte(black + luma * lightScale)
                guard y % down == 0, x % 2 == 0 else { continue }
                colors[x] = byte(128 + (b - luma) / (2 * (1 - kb)) * colorScale)
                colors[x + 1] = byte(128 + (r - luma) / (2 * (1 - kr)) * colorScale)
            }
        }
    }
}
