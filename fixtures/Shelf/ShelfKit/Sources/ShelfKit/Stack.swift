import CoreData

/// A container of the app's own model, made in here.
public final class Stack: NSPersistentContainer, @unchecked Sendable {
    public static func open(_ name: String) -> Stack { Stack(name: name) }
}

/// Notes with a data model of the package's own.
public struct Notes {
    public let container: NSPersistentContainer?
    public init() {
        let model = Bundle.module.url(forResource: "Notes", withExtension: "momd").flatMap { NSManagedObjectModel(contentsOf: $0) }
        container = model.map { NSPersistentContainer(name: "Notes", managedObjectModel: $0) }
        container?.loadPersistentStores { _, _ in }
    }
    public func add(_ text: String) throws -> Int {
        guard let context = container?.viewContext else { return 0 }
        Note(context: context).text = text
        try context.save()
        return try context.count(for: Note.fetchRequest())
    }
}
