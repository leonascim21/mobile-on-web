// A browser stand-in for Apple's DeviceDiscoveryUI. A web page can't find devices nearby, so a picker shows
// what the app has for devices that don't support it.
@_exported import SwiftUI
import WiFiAware

public struct DDDevicePairingAccess: Sendable {
    public static var `default`: DDDevicePairingAccess { DDDevicePairingAccess() }
    public static var permanent: DDDevicePairingAccess { DDDevicePairingAccess() }
}

/// Lets another device pair with this one.
public struct DevicePairingView<Label: View, Fallback: View>: View {
    private let fallback: Fallback
    public init(_ listenerProvider: WAPublisherListener, access: DDDevicePairingAccess = .default, @ViewBuilder label: () -> Label,
                @ViewBuilder fallback: () -> Fallback) {
        self.fallback = fallback()
    }
    public var body: some View { fallback }
}

/// Lets the visitor choose a device to pair with.
public struct DevicePicker<Label: View, Fallback: View>: View {
    private let fallback: Fallback
    public init(_ browserProvider: WASubscriberBrowser, access: DDDevicePairingAccess = .default, onSelect: @escaping (WAEndpoint) -> Void,
                @ViewBuilder label: () -> Label, @ViewBuilder fallback: () -> Fallback) {
        self.fallback = fallback()
    }
    public var body: some View { fallback }
}
