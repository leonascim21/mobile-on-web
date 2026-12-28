// UIKit calls that swiftui-web doesn't have yet. This file is compiled into the app itself, because
// the app only imports UIKit.
import UIKit

extension UIFontDescriptor {
    nonisolated static func preferredFontDescriptor(
        withTextStyle style: UIFont.TextStyle, compatibleWith traits: UITraitCollection? = nil
    ) -> UIFontDescriptor {
        UIFont.preferredFont(forTextStyle: style, compatibleWith: traits).fontDescriptor
    }
}
