import CoreVideo

/// A page's pixel buffers aren't made from surfaces.
public func CVPixelBufferGetIOSurface(_ pixelBuffer: CVPixelBuffer?) -> Unmanaged<IOSurfaceRef>? { nil }
