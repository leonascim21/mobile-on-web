import Foundation

// The C names for the same surfaces.

public func IOSurfaceCreate(_ properties: CFDictionary) -> IOSurfaceRef? { IOSurface.Memory(properties).map(IOSurface.init(memory:)) }
public func IOSurfaceLookup(_ csid: IOSurfaceID) -> IOSurfaceRef? { IOSurface.Memory.find(csid).map(IOSurface.init(memory:)) }
public func IOSurfaceGetID(_ buffer: IOSurfaceRef) -> IOSurfaceID { buffer.surfaceID }

@discardableResult
public func IOSurfaceLock(_ buffer: IOSurfaceRef, _ options: IOSurfaceLockOptions, _ seed: UnsafeMutablePointer<UInt32>?) -> kern_return_t {
    buffer.lock(options: options, seed: seed)
}
@discardableResult
public func IOSurfaceUnlock(_ buffer: IOSurfaceRef, _ options: IOSurfaceLockOptions, _ seed: UnsafeMutablePointer<UInt32>?) -> kern_return_t {
    buffer.unlock(options: options, seed: seed)
}

public func IOSurfaceGetAllocSize(_ buffer: IOSurfaceRef) -> Int { buffer.allocationSize }
public func IOSurfaceGetWidth(_ buffer: IOSurfaceRef) -> Int { buffer.width }
public func IOSurfaceGetHeight(_ buffer: IOSurfaceRef) -> Int { buffer.height }
public func IOSurfaceGetBytesPerElement(_ buffer: IOSurfaceRef) -> Int { buffer.bytesPerElement }
public func IOSurfaceGetBytesPerRow(_ buffer: IOSurfaceRef) -> Int { buffer.bytesPerRow }
public func IOSurfaceGetBaseAddress(_ buffer: IOSurfaceRef) -> UnsafeMutableRawPointer { buffer.baseAddress }
public func IOSurfaceGetElementWidth(_ buffer: IOSurfaceRef) -> Int { buffer.elementWidth }
public func IOSurfaceGetElementHeight(_ buffer: IOSurfaceRef) -> Int { buffer.elementHeight }
public func IOSurfaceGetPixelFormat(_ buffer: IOSurfaceRef) -> OSType { buffer.pixelFormat }
public func IOSurfaceGetSeed(_ buffer: IOSurfaceRef) -> UInt32 { buffer.seed }
public func IOSurfaceAllowsPixelSizeCasting(_ buffer: IOSurfaceRef) -> Bool { buffer.allowsPixelSizeCasting }

public func IOSurfaceGetPlaneCount(_ buffer: IOSurfaceRef) -> Int { buffer.planeCount }
public func IOSurfaceGetWidthOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.widthOfPlane(at: planeIndex) }
public func IOSurfaceGetHeightOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.heightOfPlane(at: planeIndex) }
public func IOSurfaceGetBytesPerElementOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.bytesPerElementOfPlane(at: planeIndex) }
public func IOSurfaceGetBytesPerRowOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.bytesPerRowOfPlane(at: planeIndex) }
public func IOSurfaceGetBaseAddressOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> UnsafeMutableRawPointer { buffer.baseAddressOfPlane(at: planeIndex) }
public func IOSurfaceGetElementWidthOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.elementWidthOfPlane(at: planeIndex) }
public func IOSurfaceGetElementHeightOfPlane(_ buffer: IOSurfaceRef, _ planeIndex: Int) -> Int { buffer.elementHeightOfPlane(at: planeIndex) }

/// A value that can't be sent between threads is kept too: a page only has one.
private struct Value: @unchecked Sendable { let value: Any }
public func IOSurfaceSetValue(_ buffer: IOSurfaceRef, _ key: CFString, _ value: Any) { buffer.setAttachment(Value(value: value), forKey: key) }
public func IOSurfaceCopyValue(_ buffer: IOSurfaceRef, _ key: CFString) -> Any? {
    let value = buffer.attachment(forKey: key)
    return (value as? Value)?.value ?? value
}
public func IOSurfaceRemoveValue(_ buffer: IOSurfaceRef, _ key: CFString) { buffer.removeAttachment(forKey: key) }
public func IOSurfaceSetValues(_ buffer: IOSurfaceRef, _ keysAndValues: CFDictionary) {
    for (key, value) in keysAndValues { IOSurfaceSetValue(buffer, key, value) }
}
public func IOSurfaceCopyAllValues(_ buffer: IOSurfaceRef) -> CFDictionary? { buffer.allAttachments()?.mapValues { ($0 as? Value)?.value ?? $0 } }
public func IOSurfaceRemoveAllValues(_ buffer: IOSurfaceRef) { buffer.removeAllAttachments() }

public func IOSurfaceIncrementUseCount(_ buffer: IOSurfaceRef) { buffer.incrementUseCount() }
public func IOSurfaceDecrementUseCount(_ buffer: IOSurfaceRef) { buffer.decrementUseCount() }
public func IOSurfaceGetUseCount(_ buffer: IOSurfaceRef) -> Int32 { buffer.localUseCount }
public func IOSurfaceIsInUse(_ buffer: IOSurfaceRef) -> Bool { buffer.isInUse }

@discardableResult
public func IOSurfaceSetPurgeable(_ buffer: IOSurfaceRef, _ newState: UInt32, _ oldState: UnsafeMutablePointer<UInt32>?) -> kern_return_t {
    var old = IOSurfacePurgeabilityState()
    defer { oldState?.pointee = old.rawValue }
    return buffer.setPurgeable(IOSurfacePurgeabilityState(rawValue: newState), oldState: &old)
}

public func IOSurfaceGetPropertyAlignment(_ property: CFString) -> Int {
    switch property {
    case kIOSurfaceBytesPerRow, kIOSurfacePlaneBytesPerRow, kIOSurfaceOffset, kIOSurfacePlaneOffset, kIOSurfacePlaneBase: 64
    case kIOSurfaceAllocSize, kIOSurfacePlaneSize: 16384
    default: 1
    }
}
public func IOSurfaceAlignProperty(_ property: CFString, _ value: Int) -> Int {
    let alignment = IOSurfaceGetPropertyAlignment(property)
    return value > Int.max - alignment ? value : (value + alignment - 1) / alignment * alignment
}
public func IOSurfaceGetPropertyMaximum(_ property: CFString) -> Int {
    [kIOSurfaceWidth, kIOSurfaceHeight, kIOSurfacePlaneWidth, kIOSurfacePlaneHeight].contains(property) ? 16384 : Int.max
}

// MARK: - Properties

public let kIOSurfaceWidth: CFString = "IOSurfaceWidth"
public let kIOSurfaceHeight: CFString = "IOSurfaceHeight"
public let kIOSurfaceBytesPerRow: CFString = "IOSurfaceBytesPerRow"
public let kIOSurfaceBytesPerElement: CFString = "IOSurfaceBytesPerElement"
public let kIOSurfaceElementWidth: CFString = "IOSurfaceElementWidth"
public let kIOSurfaceElementHeight: CFString = "IOSurfaceElementHeight"
public let kIOSurfaceOffset: CFString = "IOSurfaceOffset"
public let kIOSurfaceAllocSize: CFString = "IOSurfaceAllocSize"
public let kIOSurfacePixelFormat: CFString = "IOSurfacePixelFormat"
public let kIOSurfaceCacheMode: CFString = "IOSurfaceCacheMode"
public let kIOSurfacePixelSizeCastingAllowed: CFString = "IOSurfacePixelSizeCastingAllowed"
public let kIOSurfaceIsGlobal: CFString = "IOSurfaceIsGlobal"
public let kIOSurfaceName: CFString = "IOSurfaceName"
public let kIOSurfaceColorSpace: CFString = "IOSurfaceColorSpace"
public let kIOSurfaceICCProfile: CFString = "IOSurfaceICCProfile"
public let kIOSurfaceContentHeadroom: CFString = "IOSurfaceContentHeadroom"
public let kIOSurfaceSubsampling: CFString = "IOSurfaceSubsampling"
public let kIOSurfacePlaneInfo: CFString = "IOSurfacePlaneInfo"
public let kIOSurfacePlaneWidth: CFString = "IOSurfacePlaneWidth"
public let kIOSurfacePlaneHeight: CFString = "IOSurfacePlaneHeight"
public let kIOSurfacePlaneBytesPerRow: CFString = "IOSurfacePlaneBytesPerRow"
public let kIOSurfacePlaneBytesPerElement: CFString = "IOSurfacePlaneBytesPerElement"
public let kIOSurfacePlaneBitsPerElement: CFString = "IOSurfacePlaneBitsPerElement"
public let kIOSurfacePlaneElementWidth: CFString = "IOSurfacePlaneElementWidth"
public let kIOSurfacePlaneElementHeight: CFString = "IOSurfacePlaneElementHeight"
public let kIOSurfacePlaneOffset: CFString = "IOSurfacePlaneOffset"
public let kIOSurfacePlaneBase: CFString = "IOSurfacePlaneBase"
public let kIOSurfacePlaneSize: CFString = "IOSurfacePlaneSize"

public let kIOSurfaceSuccess: Int32 = 0
public let kIOSurfaceDefaultCache = 0
public let kIOSurfaceInhibitCache = 1
public let kIOSurfaceWriteThruCache = 2
public let kIOSurfaceCopybackCache = 3
public let kIOSurfaceWriteCombineCache = 4
public let kIOSurfaceCopybackInnerCache = 5
public let kIOSurfaceMapCacheShift = 8
public let kIOSurfaceMapDefaultCache = kIOSurfaceDefaultCache << kIOSurfaceMapCacheShift
public let kIOSurfaceMapInhibitCache = kIOSurfaceInhibitCache << kIOSurfaceMapCacheShift
public let kIOSurfaceMapWriteThruCache = kIOSurfaceWriteThruCache << kIOSurfaceMapCacheShift
public let kIOSurfaceMapCopybackCache = kIOSurfaceCopybackCache << kIOSurfaceMapCacheShift
public let kIOSurfaceMapWriteCombineCache = kIOSurfaceWriteCombineCache << kIOSurfaceMapCacheShift
public let kIOSurfaceMapCopybackInnerCache = kIOSurfaceCopybackInnerCache << kIOSurfaceMapCacheShift
