// A browser stand-in for Apple's MediaToolbox. The browser plays sound by itself and doesn't hand it out, so a tap
// can be made, but the player never prepares it or passes it any sound.
@_exported import CoreAudioTypes
@_exported import CoreMedia
@_exported import Foundation

public typealias MTAudioProcessingTapCreationFlags = UInt32
public let kMTAudioProcessingTapCreationFlag_PreEffects: MTAudioProcessingTapCreationFlags = 1 << 0
public let kMTAudioProcessingTapCreationFlag_PostEffects: MTAudioProcessingTapCreationFlags = 1 << 1

public typealias MTAudioProcessingTapFlags = UInt32
public let kMTAudioProcessingTapFlag_StartOfStream: MTAudioProcessingTapFlags = 1 << 8
public let kMTAudioProcessingTapFlag_EndOfStream: MTAudioProcessingTapFlags = 1 << 9

public typealias MTAudioProcessingTapInitCallback = (MTAudioProcessingTap, UnsafeMutableRawPointer?, UnsafeMutablePointer<UnsafeMutableRawPointer?>) -> Void
public typealias MTAudioProcessingTapFinalizeCallback = (MTAudioProcessingTap) -> Void
public typealias MTAudioProcessingTapPrepareCallback = (MTAudioProcessingTap, CMItemCount, UnsafePointer<AudioStreamBasicDescription>) -> Void
public typealias MTAudioProcessingTapUnprepareCallback = (MTAudioProcessingTap) -> Void
public typealias MTAudioProcessingTapProcessCallback = (
    MTAudioProcessingTap, CMItemCount, MTAudioProcessingTapFlags, UnsafeMutablePointer<AudioBufferList>,
    UnsafeMutablePointer<CMItemCount>, UnsafeMutablePointer<MTAudioProcessingTapFlags>
) -> Void

public let kMTAudioProcessingTapCallbacksVersion_0: Int32 = 0

public struct MTAudioProcessingTapCallbacks {
    public var version: Int32
    public var clientInfo: UnsafeMutableRawPointer?
    public var `init`: MTAudioProcessingTapInitCallback?
    public var finalize: MTAudioProcessingTapFinalizeCallback?
    public var prepare: MTAudioProcessingTapPrepareCallback?
    public var unprepare: MTAudioProcessingTapUnprepareCallback?
    public var process: MTAudioProcessingTapProcessCallback
    public init(
        version: Int32, clientInfo: UnsafeMutableRawPointer?, `init`: MTAudioProcessingTapInitCallback?,
        finalize: MTAudioProcessingTapFinalizeCallback?, prepare: MTAudioProcessingTapPrepareCallback?,
        unprepare: MTAudioProcessingTapUnprepareCallback?, process: @escaping MTAudioProcessingTapProcessCallback
    ) {
        self.version = version
        self.clientInfo = clientInfo
        self.`init` = `init`
        self.finalize = finalize
        self.prepare = prepare
        self.unprepare = unprepare
        self.process = process
    }
}

public final class MTAudioProcessingTap: Hashable {
    private let callbacks: MTAudioProcessingTapCallbacks
    fileprivate var storage: UnsafeMutableRawPointer?

    fileprivate init(_ callbacks: MTAudioProcessingTapCallbacks) {
        self.callbacks = callbacks
        callbacks.`init`?(self, callbacks.clientInfo, &storage)
    }
    deinit { callbacks.finalize?(self) }

    public static func == (a: MTAudioProcessingTap, b: MTAudioProcessingTap) -> Bool { a === b }
    public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
}

@discardableResult
public func MTAudioProcessingTapCreate(
    _ allocator: CFAllocator?, _ callbacks: UnsafePointer<MTAudioProcessingTapCallbacks>, _ flags: MTAudioProcessingTapCreationFlags,
    _ tapOut: UnsafeMutablePointer<MTAudioProcessingTap?>
) -> OSStatus {
    tapOut.pointee = MTAudioProcessingTap(callbacks.pointee)
    return noErr
}

@discardableResult
public func MTAudioProcessingTapCreateWithPreferredFormat(
    _ allocator: CFAllocator?, _ callbacks: UnsafePointer<MTAudioProcessingTapCallbacks>, _ flags: MTAudioProcessingTapCreationFlags,
    _ preferredFormat: CMAudioFormatDescription?, _ tapOut: UnsafeMutablePointer<MTAudioProcessingTap?>
) -> OSStatus { MTAudioProcessingTapCreate(allocator, callbacks, flags, tapOut) }

/// What the tap's init callback stored. If that was nothing, an address that is safe to hold.
public func MTAudioProcessingTapGetStorage(_ tap: MTAudioProcessingTap) -> UnsafeMutableRawPointer {
    tap.storage ?? Unmanaged.passUnretained(tap).toOpaque()
}

/// Only a tap's process callback may call this, and that is never called.
@discardableResult
public func MTAudioProcessingTapGetSourceAudio(
    _ tap: MTAudioProcessingTap, _ numberFrames: CMItemCount, _ bufferListInOut: UnsafeMutablePointer<AudioBufferList>,
    _ flagsOut: UnsafeMutablePointer<MTAudioProcessingTapFlags>?, _ timeRangeOut: UnsafeMutablePointer<CMTimeRange>?,
    _ numberFramesOut: UnsafeMutablePointer<CMItemCount>?
) -> OSStatus {
    numberFramesOut?.pointee = 0
    return -50
}

// MARK: - Names

public func MTCopyLocalizedNameForMediaType(_ mediaType: CMMediaType) -> CFString? {
    switch mediaType {
    case kCMMediaType_Video: "Video"
    case kCMMediaType_Audio: "Audio"
    case kCMMediaType_Muxed: "Muxed"
    case kCMMediaType_Text: "Text"
    case kCMMediaType_ClosedCaption: "Closed Caption"
    case kCMMediaType_Subtitle: "Subtitle"
    case kCMMediaType_TimeCode: "Timecode"
    case kCMMediaType_Metadata: "Metadata"
    default: nil
    }
}

public func MTCopyLocalizedNameForMediaSubType(_ mediaType: CMMediaType, _ mediaSubType: FourCharCode) -> CFString? {
    switch (mediaType, mediaSubType) {
    case (kCMMediaType_Video, kCMVideoCodecType_H264): "H.264"
    case (kCMMediaType_Video, kCMVideoCodecType_HEVC): "HEVC"
    case (kCMMediaType_Video, kCMVideoCodecType_HEVCWithAlpha): "HEVC with Alpha"
    case (kCMMediaType_Video, kCMVideoCodecType_AV1): "AV1"
    case (kCMMediaType_Video, kCMVideoCodecType_VP9): "VP9"
    case (kCMMediaType_Video, kCMVideoCodecType_JPEG): "JPEG"
    case (kCMMediaType_Video, kCMVideoCodecType_MPEG4Video): "MPEG-4 Video"
    case (kCMMediaType_Video, kCMVideoCodecType_AppleProRes4444): "Apple ProRes 4444"
    case (kCMMediaType_Video, kCMVideoCodecType_AppleProRes422HQ): "Apple ProRes 422 HQ"
    case (kCMMediaType_Video, kCMVideoCodecType_AppleProRes422): "Apple ProRes 422"
    case (kCMMediaType_Audio, kAudioFormatMPEG4AAC): "AAC"
    case (kCMMediaType_Audio, kAudioFormatLinearPCM): "Linear PCM"
    case (kCMMediaType_Audio, kAudioFormatAppleLossless): "Apple Lossless"
    case (kCMMediaType_Audio, kAudioFormatMPEGLayer3): "MP3"
    case (kCMMediaType_Audio, kAudioFormatFLAC): "FLAC"
    case (kCMMediaType_Audio, kAudioFormatOpus): "Opus"
    default: nil
    }
}
