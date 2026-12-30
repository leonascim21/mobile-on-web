enum Shared {
    static func summary(left: Int) -> String { left == 0 ? String(localized: "All done") : String(localized: "\(left) left") }
}
