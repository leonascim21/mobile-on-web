// CoreLocationUI for the browser: a tap on the button asks the browser for the location and then runs the action.
@_exported import CoreLocation
import SwiftUI
@_exported import UIKit

public struct LocationButton: View, Sendable {
    public struct Title: Sendable {
        let text: String
        public static let currentLocation = Title(text: "Current Location")
        public static let sendCurrentLocation = Title(text: "Send Current Location")
        public static let sendMyCurrentLocation = Title(text: "Send My Current Location")
        public static let shareCurrentLocation = Title(text: "Share Current Location")
        public static let shareMyCurrentLocation = Title(text: "Share My Current Location")
    }

    private let title: Title?
    private nonisolated(unsafe) let action: () -> Void

    public nonisolated init(_ title: Title? = .currentLocation, action: @escaping () -> Void) {
        self.title = title
        self.action = action
    }

    public var body: some View {
        Button {
            CLLocationManager().requestWhenInUseAuthorization()
            action()
        } label: {
            if let title {
                Label(title.text, systemImage: "location")
            } else {
                Image(systemName: "location").accessibilityLabel(Title.currentLocation.text)
            }
        }
        .buttonStyle(.borderedProminent)
    }
}

public enum CLLocationButtonIcon: Int, Sendable { case none = 0, arrowFilled, arrowOutline }

public enum CLLocationButtonLabel: Int, Sendable {
    case none = 0, currentLocation, sendCurrentLocation, sendMyCurrentLocation, shareCurrentLocation, shareMyCurrentLocation
    var text: String? {
        switch self {
        case .none: nil
        case .currentLocation: "Current Location"
        case .sendCurrentLocation: "Send Current Location"
        case .sendMyCurrentLocation: "Send My Current Location"
        case .shareCurrentLocation: "Share Current Location"
        case .shareMyCurrentLocation: "Share My Current Location"
        }
    }
}

@preconcurrency @MainActor
open class CLLocationButton: UIControl {
    open var icon: CLLocationButtonIcon = .arrowFilled { didSet { update() } }
    open var label: CLLocationButtonLabel = .currentLocation { didSet { update() } }
    open var fontSize: CGFloat = 17 { didSet { update() } }
    open var cornerRadius: CGFloat = 5 { didSet { update() } }
    private let image = UIImageView()
    private let title = UILabel()

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }
    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        backgroundColor = .systemBlue
        tintColor = .white
        let row = UIStackView(arrangedSubviews: [image, title])
        row.alignment = .center
        row.spacing = 6
        row.isUserInteractionEnabled = false
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            row.centerXAnchor.constraint(equalTo: centerXAnchor),
            row.centerYAnchor.constraint(equalTo: centerYAnchor),
            row.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 10),
            row.topAnchor.constraint(greaterThanOrEqualTo: topAnchor, constant: 8),
        ])
        // The first action, so the browser is asked before the app's own actions want the location.
        addAction(UIAction { _ in CLLocationManager().requestWhenInUseAuthorization() }, for: .touchUpInside)
        isAccessibilityElement = true
        accessibilityTraits = .button
        update()
    }

    private func update() {
        image.image = icon == .none ? nil : UIImage(systemName: icon == .arrowFilled ? "location.fill" : "location")
        image.isHidden = icon == .none
        image.tintColor = tintColor
        title.text = label.text
        title.isHidden = label == .none
        title.font = .systemFont(ofSize: fontSize, weight: .medium)
        title.textColor = tintColor
        layer.cornerRadius = cornerRadius
        accessibilityLabel = label.text ?? CLLocationButtonLabel.currentLocation.text
        invalidateIntrinsicContentSize()
    }
    open override func tintColorDidChange() {
        super.tintColorDidChange()
        update()
    }
    open override var intrinsicContentSize: CGSize {
        let text = title.isHidden ? .zero : title.intrinsicContentSize, picture = image.isHidden ? .zero : image.intrinsicContentSize
        let gap: CGFloat = title.isHidden || image.isHidden ? 0 : 6
        return CGSize(width: text.width + picture.width + gap + 20, height: max(text.height, picture.height) + 16)
    }
}
