// A browser stand-in for Apple's VideoToolbox. A page has no video encoder or decoder that answers at once, so no
// session for either can be made: the functions say that there is none, as on a phone that doesn't know a codec.
// Turning, scaling and converting pixel buffers and making images of them work.
@_exported import Foundation
@_exported import CoreGraphics
@_exported import CoreMedia
@_exported import CoreVideo
import CoreImage

public typealias VTSession = CFTypeRef

@discardableResult
public func VTCreateCGImageFromCVPixelBuffer(
    _ pixelBuffer: CVPixelBuffer, options: CFDictionary?, imageOut: UnsafeMutablePointer<CGImage?>
) -> OSStatus {
    imageOut.pointee = isReadable(pixelBuffer) ? CIImage(cvPixelBuffer: pixelBuffer).cgImage : nil
    return imageOut.pointee == nil ? kVTPixelTransferNotSupportedErr : noErr
}

// MARK: - What there is

public func VTIsHardwareDecodeSupported(_ codecType: CMVideoCodecType) -> Bool { false }
public func VTIsStereoMVHEVCDecodeSupported() -> Bool { false }
public func VTIsStereoMVHEVCEncodeSupported() -> Bool { false }
public func VTRegisterSupplementalVideoDecoderIfAvailable(_ codecType: CMVideoCodecType) {}

@discardableResult
public func VTCopyVideoEncoderList(_ options: CFDictionary?, _ listOfVideoEncodersOut: UnsafeMutablePointer<CFArray?>) -> OSStatus {
    listOfVideoEncodersOut.pointee = []
    return noErr
}

@discardableResult
public func VTCopySupportedPropertyDictionaryForEncoder(
    width: Int32, height: Int32, codecType: CMVideoCodecType, encoderSpecification: CFDictionary?,
    encoderIDOut: UnsafeMutablePointer<CFString?>?, supportedPropertiesOut: UnsafeMutablePointer<CFDictionary?>?
) -> OSStatus {
    encoderIDOut?.pointee = nil
    supportedPropertiesOut?.pointee = nil
    return kVTCouldNotFindVideoEncoderErr
}

// MARK: - Properties

/// A session whose properties can be set.
protocol PropertySession: AnyObject {
    var properties: [String: Any] { get set }
    var isValid: Bool { get }
    static var keys: Set<String> { get }
}

@discardableResult
public func VTSessionSetProperty(_ session: VTSession, key propertyKey: CFString, value propertyValue: Any?) -> OSStatus {
    guard let session = session as? any PropertySession, session.isValid else { return kVTInvalidSessionErr }
    guard type(of: session).keys.contains(propertyKey) else { return kVTPropertyNotSupportedErr }
    session.properties[propertyKey] = propertyValue
    return noErr
}

@discardableResult
public func VTSessionSetProperties(_ session: VTSession, propertyDictionary: CFDictionary) -> OSStatus {
    for (key, value) in propertyDictionary {
        let status = VTSessionSetProperty(session, key: key, value: value)
        if status != noErr { return status }
    }
    return noErr
}

/// What is at the address could be a variable of any type here, so nothing is written to it.
@discardableResult
public func VTSessionCopyProperty(
    _ session: VTSession, key propertyKey: CFString, allocator: CFAllocator?, valueOut propertyValueOut: UnsafeMutableRawPointer?
) -> OSStatus {
    guard let session = session as? any PropertySession, session.isValid else { return kVTInvalidSessionErr }
    return kVTPropertyNotSupportedErr
}

@discardableResult
public func VTSessionCopySupportedPropertyDictionary(
    _ session: VTSession, supportedPropertyDictionaryOut: UnsafeMutablePointer<CFDictionary?>
) -> OSStatus {
    guard let session = session as? any PropertySession, session.isValid else { return kVTInvalidSessionErr }
    let status = [kVTPropertyReadWriteStatusKey: kVTPropertyReadWriteStatus_ReadWrite]
    supportedPropertyDictionaryOut.pointee = Dictionary(uniqueKeysWithValues: type(of: session).keys.map { ($0, status) })
    return noErr
}

@discardableResult
public func VTSessionCopySerializableProperties(
    _ session: VTSession, allocator: CFAllocator?, dictionaryOut: UnsafeMutablePointer<CFDictionary?>
) -> OSStatus {
    guard let session = session as? any PropertySession, session.isValid else { return kVTInvalidSessionErr }
    dictionaryOut.pointee = session.properties
    return noErr
}

// MARK: - Errors

public let kVTPropertyNotSupportedErr: OSStatus = -12900
public let kVTPropertyReadOnlyErr: OSStatus = -12901
public let kVTParameterErr: OSStatus = -12902
public let kVTInvalidSessionErr: OSStatus = -12903
public let kVTAllocationFailedErr: OSStatus = -12904
public let kVTPixelTransferNotSupportedErr: OSStatus = -12905
public let kVTCouldNotFindVideoDecoderErr: OSStatus = -12906
public let kVTCouldNotCreateInstanceErr: OSStatus = -12907
public let kVTCouldNotFindVideoEncoderErr: OSStatus = -12908
public let kVTVideoDecoderBadDataErr: OSStatus = -12909
public let kVTVideoDecoderUnsupportedDataFormatErr: OSStatus = -12910
public let kVTVideoDecoderMalfunctionErr: OSStatus = -12911
public let kVTVideoEncoderMalfunctionErr: OSStatus = -12912
public let kVTVideoDecoderNotAvailableNowErr: OSStatus = -12913
public let kVTImageRotationNotSupportedErr: OSStatus = -12914
public let kVTPixelRotationNotSupportedErr: OSStatus = -12914
public let kVTVideoEncoderNotAvailableNowErr: OSStatus = -12915
public let kVTFormatDescriptionChangeNotSupportedErr: OSStatus = -12916
public let kVTInsufficientSourceColorDataErr: OSStatus = -12917
public let kVTCouldNotCreateColorCorrectionDataErr: OSStatus = -12918
public let kVTColorSyncTransformConvertFailedErr: OSStatus = -12919
public let kVTVideoDecoderAuthorizationErr: OSStatus = -12210
public let kVTVideoEncoderAuthorizationErr: OSStatus = -12211
public let kVTColorCorrectionPixelTransferFailedErr: OSStatus = -12212
public let kVTMultiPassStorageIdentifierMismatchErr: OSStatus = -12213
public let kVTMultiPassStorageInvalidErr: OSStatus = -12214
public let kVTFrameSiloInvalidTimeStampErr: OSStatus = -12215
public let kVTFrameSiloInvalidTimeRangeErr: OSStatus = -12216
public let kVTCouldNotFindTemporalFilterErr: OSStatus = -12217
public let kVTPixelTransferNotPermittedErr: OSStatus = -12218
public let kVTColorCorrectionImageRotationFailedErr: OSStatus = -12219
public let kVTVideoDecoderRemovedErr: OSStatus = -17690
public let kVTSessionMalfunctionErr: OSStatus = -17691
public let kVTVideoDecoderNeedsRosettaErr: OSStatus = -17692
public let kVTVideoEncoderNeedsRosettaErr: OSStatus = -17693
public let kVTVideoDecoderReferenceMissingErr: OSStatus = -17694
public let kVTVideoDecoderCallbackMessagingErr: OSStatus = -17695
public let kVTVideoDecoderUnknownErr: OSStatus = -17696
public let kVTExtensionDisabledErr: OSStatus = -17697
public let kVTVideoEncoderMVHEVCVideoLayerIDsMismatchErr: OSStatus = -17698
public let kVTCouldNotOutputTaggedBufferGroupErr: OSStatus = -17699
public let kVTCouldNotFindExtensionErr: OSStatus = -19510
public let kVTExtensionConflictErr: OSStatus = -19511
public let kVTVideoEncoderAutoWhiteBalanceNotLockedErr: OSStatus = -19512
