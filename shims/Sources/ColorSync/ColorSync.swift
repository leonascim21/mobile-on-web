// A browser stand-in for Apple's ColorSync. A profile that is read from data or a file tells what is in it. No profiles
// are installed in a web page, and the ones with a name have no data.
@_exported import CoreGraphics
@_exported import Foundation

/// What a Copy or Create function hands back, for the values that `Unmanaged` can't hold because they are Swift's here.
public struct _ColorSyncReturn<Value> {
    let value: Value
    public func takeRetainedValue() -> Value { value }
    public func takeUnretainedValue() -> Value { value }
}
extension _ColorSyncReturn: Sendable where Value: Sendable {}

private func name(_ value: String) -> _ColorSyncReturn<CFString> { _ColorSyncReturn(value: value) }

public let kColorSyncSRGBProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.sRGB")
public let kColorSyncDisplayP3Profile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.DisplayP3")
public let kColorSyncDCIP3Profile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.DCIP3")
public let kColorSyncAdobeRGB1998Profile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.AdobeRGB1998")
public let kColorSyncGenericRGBProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.GenericRGB")
public let kColorSyncGenericGrayProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.GenericGray")
public let kColorSyncGenericCMYKProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.GenericCMYK")
public let kColorSyncGenericLabProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.GenericLab")
public let kColorSyncGenericXYZProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.GenericXYZ")
public let kColorSyncITUR709Profile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.ITUR709")
public let kColorSyncITUR2020Profile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.ITUR2020")
public let kColorSyncROMMRGBProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.ROMMRGB")
public let kColorSyncACESCGLinearProfile: _ColorSyncReturn<CFString>! = name("com.apple.ColorSync.ACESCGLinear")

public let kColorSyncProfile: _ColorSyncReturn<CFString>! = name("kColorSyncProfile")
public let kColorSyncProfileURL: _ColorSyncReturn<CFString>! = name("kColorSyncProfileURL")
public let kColorSyncProfileDescription: _ColorSyncReturn<CFString>! = name("kColorSyncProfileDescription")
public let kColorSyncProfileClass: _ColorSyncReturn<CFString>! = name("kColorSyncProfileClass")
public let kColorSyncProfileColorSpace: _ColorSyncReturn<CFString>! = name("kColorSyncProfileColorSpace")
public let kColorSyncProfilePCS: _ColorSyncReturn<CFString>! = name("kColorSyncProfilePCS")
public let kColorSyncProfileHeader: _ColorSyncReturn<CFString>! = name("kColorSyncProfileHeader")

public let kColorSyncSigRgbData: _ColorSyncReturn<CFString>! = name("RGB ")
public let kColorSyncSigGrayData: _ColorSyncReturn<CFString>! = name("GRAY")
public let kColorSyncSigCmykData: _ColorSyncReturn<CFString>! = name("CMYK")
public let kColorSyncSigLabData: _ColorSyncReturn<CFString>! = name("Lab ")
public let kColorSyncSigXYZData: _ColorSyncReturn<CFString>! = name("XYZ ")
public let kColorSyncSigInputClass: _ColorSyncReturn<CFString>! = name("scnr")
public let kColorSyncSigDisplayClass: _ColorSyncReturn<CFString>! = name("mntr")
public let kColorSyncSigOutputClass: _ColorSyncReturn<CFString>! = name("prtr")
public let kColorSyncSigColorSpaceClass: _ColorSyncReturn<CFString>! = name("spac")
public let kColorSyncSigProfileDescriptionTag: _ColorSyncReturn<CFString>! = name("desc")
public let kColorSyncSigCopyrightTag: _ColorSyncReturn<CFString>! = name("cprt")
public let kColorSyncSigMediaWhitePointTag: _ColorSyncReturn<CFString>! = name("wtpt")
public let kColorSyncSigRedColorantTag: _ColorSyncReturn<CFString>! = name("rXYZ")
public let kColorSyncSigGreenColorantTag: _ColorSyncReturn<CFString>! = name("gXYZ")
public let kColorSyncSigBlueColorantTag: _ColorSyncReturn<CFString>! = name("bXYZ")
public let kColorSyncSigRedTRCTag: _ColorSyncReturn<CFString>! = name("rTRC")
public let kColorSyncSigGreenTRCTag: _ColorSyncReturn<CFString>! = name("gTRC")
public let kColorSyncSigBlueTRCTag: _ColorSyncReturn<CFString>! = name("bTRC")

// MARK: - Profiles

/// An ICC profile: a header of 128 bytes, a table of its parts, and the parts.
public class ColorSyncProfile: Hashable, @unchecked Sendable {
    let name: String
    let data: Data
    let tags: [String: Range<Int>]
    init(name: String) {
        self.name = name
        data = Data()
        tags = [:]
    }
    init?(_ given: Data) {
        let bytes = [UInt8](given)
        func number(_ at: Int) -> Int { (0..<4).reduce(0) { $0 << 8 | Int(bytes[at + $1]) } & 0x7fffffff }
        guard bytes.count >= 132, bytes[36..<40].elementsEqual("acsp".utf8) else { return nil }
        var found: [String: Range<Int>] = [:]
        for index in 0..<min(number(128), (bytes.count - 132) / 12) {
            let entry = 132 + index * 12, start = number(entry + 4), size = number(entry + 8)
            guard start <= bytes.count, size <= bytes.count - start else { return nil }
            found[String(decoding: bytes[entry..<entry + 4], as: UTF8.self)] = start..<start + size
        }
        name = ""
        data = Data(bytes)
        tags = found
    }
    func tag(_ signature: String) -> Data? { tags[signature].map { Data(data[$0]) } }

    public static func == (a: ColorSyncProfile, b: ColorSyncProfile) -> Bool { a.name == b.name && a.data == b.data }
    public func hash(into hasher: inout Hasher) {
        hasher.combine(name)
        hasher.combine(data)
    }
}

private func fail(_ error: UnsafeMutablePointer<Unmanaged<CFError>?>?) {
    error?.pointee = .passRetained(CocoaError(.fileReadCorruptFile) as NSError)
}

public func ColorSyncProfileCreate(_ data: CFData!, _ error: UnsafeMutablePointer<Unmanaged<CFError>?>?) -> Unmanaged<ColorSyncProfile>? {
    guard let profile = ColorSyncProfile(data) else {
        fail(error)
        return nil
    }
    return .passRetained(profile)
}
public func ColorSyncProfileCreateWithURL(_ url: CFURL!, _ error: UnsafeMutablePointer<Unmanaged<CFError>?>?) -> Unmanaged<ColorSyncProfile>? {
    guard let data = try? Data(contentsOf: url) else {
        fail(error)
        return nil
    }
    return ColorSyncProfileCreate(data, error)
}
public func ColorSyncProfileCreateWithName(_ name: CFString!) -> Unmanaged<ColorSyncProfile>? {
    name.hasPrefix("com.apple.ColorSync.") ? .passRetained(ColorSyncProfile(name: name)) : nil
}

public func ColorSyncProfileCopyData(_ prof: ColorSyncProfile!, _ error: UnsafeMutablePointer<Unmanaged<CFError>?>?) -> _ColorSyncReturn<CFData>! {
    guard !prof.data.isEmpty else {
        fail(error)
        return nil
    }
    return _ColorSyncReturn(value: prof.data)
}
public func ColorSyncProfileCopyHeader(_ prof: ColorSyncProfile!) -> _ColorSyncReturn<CFData>! {
    prof.data.isEmpty ? nil : _ColorSyncReturn(value: Data(prof.data.prefix(128)))
}
public func ColorSyncProfileCopyTag(_ prof: ColorSyncProfile!, _ signature: CFString!) -> _ColorSyncReturn<CFData>? {
    prof.tag(signature).map(_ColorSyncReturn.init(value:))
}
public func ColorSyncProfileContainsTag(_ prof: ColorSyncProfile!, _ signature: CFString!) -> Bool { prof.tags[signature] != nil }
public func ColorSyncProfileCopyTagSignatures(_ prof: ColorSyncProfile!) -> _ColorSyncReturn<CFArray>? { _ColorSyncReturn(value: prof.tags.keys.sorted()) }

/// The name in the profile, from either of the two ways to write it.
public func ColorSyncProfileCopyDescriptionString(_ prof: ColorSyncProfile!) -> _ColorSyncReturn<CFString>? {
    guard let bytes = prof.tag("desc").map([UInt8].init), bytes.count > 12 else {
        return prof.name.isEmpty ? nil : _ColorSyncReturn(value: String(prof.name.dropFirst("com.apple.ColorSync.".count)))
    }
    func number(_ at: Int) -> Int { at + 4 <= bytes.count ? (0..<4).reduce(0) { $0 << 8 | Int(bytes[at + $1]) } & 0x7fffffff : 0 }
    if bytes.starts(with: "mluc".utf8) {
        let size = number(20), start = number(24)
        guard start <= bytes.count, size <= bytes.count - start else { return nil }
        let units = stride(from: start, to: start + size - 1, by: 2).map { UInt16(bytes[$0]) << 8 | UInt16(bytes[$0 + 1]) }
        return _ColorSyncReturn(value: String(decoding: units, as: UTF16.self))
    }
    return _ColorSyncReturn(value: String(decoding: bytes[12..<12 + min(bytes.count - 12, max(0, number(8) - 1))], as: UTF8.self))
}
public func ColorSyncProfileVerify(
    _ prof: ColorSyncProfile!, _ errors: UnsafeMutablePointer<Unmanaged<CFError>?>?, _ warnings: UnsafeMutablePointer<Unmanaged<CFError>?>?
) -> Bool { true }
public func ColorSyncProfileIsWideGamut(_ prof: ColorSyncProfile!) -> Bool {
    ["DisplayP3", "DCIP3", "AdobeRGB1998", "ITUR2020", "ROMMRGB", "ACESCGLinear"].contains { prof.name.hasSuffix($0) }
}

public typealias ColorSyncProfileIterateCallback = (CFDictionary?, UnsafeMutableRawPointer?) -> Bool

/// None are installed, so the callback is never called.
public func ColorSyncIterateInstalledProfiles(
    _ callBack: ColorSyncProfileIterateCallback?, _ seed: UnsafeMutablePointer<UInt32>?, _ userInfo: UnsafeMutableRawPointer?,
    _ error: UnsafeMutablePointer<Unmanaged<CFError>?>?
) { seed?.pointee = 1 }
