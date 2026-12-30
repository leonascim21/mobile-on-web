// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "TodoKit",
    defaultLocalization: "en",
    platforms: [.iOS(.v18)],
    products: [.library(name: "TodoKit", targets: ["TodoKit"])],
    targets: [.target(name: "TodoKit")]
)
