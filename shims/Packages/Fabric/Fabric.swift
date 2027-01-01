// A browser stand-in for Fabric, which only comes as a finished program for iPhones. Nothing is started or sent.
import Foundation

open class Fabric: NSObject, @unchecked Sendable {
    private static let one = Fabric()

    /// The app's kits, as classes or as objects.
    @discardableResult open class func with(_ kits: [Any]) -> Fabric { one }
    open class func sharedSDK() -> Fabric { one }
    open var debug = false
}
