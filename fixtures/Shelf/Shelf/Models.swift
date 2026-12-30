import CoreData
import UIKit

enum Mood: String { case calm, loud }

@objc(Author)
public final class Author: NSManagedObject {
    @NSManaged var name: String
    @NSManaged private(set) var mood: String?
    @NSManaged
    var books: Set<Book>

    public override func awakeFromInsert() {
        super.awakeFromInsert()
        name = "Unknown"
    }
    func shout() { mood = Mood.loud.rawValue }
}

@objc(Chapter)
public class Chapter: NSManagedObject {
    var label: String { "Chapter \(number)" }
}

/// Xcode makes this class, and the app adds to it.
extension Book {
    var shown: String { title ?? "No title" }

    func moveChapter(from: Int, to: Int) {
        guard let changed = chapters?.mutableCopy() as? NSMutableOrderedSet else { return }
        changed.moveObjects(at: IndexSet(integer: from), to: to)
        chapters = changed
    }
}

/// Keeps a colour as the text of its parts.
final class ColorTransformer: ValueTransformer {
    override class func allowsReverseTransformation() -> Bool { true }
    override class func transformedValueClass() -> AnyClass { NSData.self }
    override func transformedValue(_ value: Any?) -> Any? {
        guard let color = value as? UIColor else { return nil }
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0
        color.getRed(&red, green: &green, blue: &blue, alpha: nil)
        return Data([red, green, blue].map { "\($0)" }.joined(separator: " ").utf8)
    }
    override func reverseTransformedValue(_ value: Any?) -> Any? {
        guard let data = value as? Data else { return nil }
        let parts = String(decoding: data, as: UTF8.self).split(separator: " ").compactMap { Double($0) }
        return UIColor(red: parts[0], green: parts[1], blue: parts[2], alpha: 1)
    }
}
