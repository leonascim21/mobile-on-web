import Combine
import CoreData
import ShelfKit
import SwiftUI

func check(_ name: String, _ isRight: Bool) { print("\(isRight ? "ok" : "WRONG") \(name)") }

@main struct ShelfApp: App {
    let stack = Stack.open("Shelf")

    init() {
        ValueTransformer.setValueTransformer(ColorTransformer(), forName: NSValueTransformerName("ColorTransformer"))
        stack.loadPersistentStores { _, error in if let error { fatalError("\(error)") } }
        let context = stack.viewContext
        context.mergePolicy = NSMergePolicy.mergeByPropertyObjectTrump
        let old = (try? context.fetch(Book.fetchRequest())) ?? []
        print("found \(old.count) books")
        if old.isEmpty { fill(context) } else { compare(old, context) }
        models(context)
        let notes = try? Notes().add("a")
        print("shelf done with \(notes ?? 0) notes")
    }

    func fill(_ context: NSManagedObjectContext) {
        let book = Book(context: context), novel = Novel(context: context), author = Author(context: context)
        check("defaults", book.pages == 100 && book.price == 0 && author.name == "Unknown" && author.mood == "calm")
        var titles: [String?] = [], pages = 0
        let watching = [book.publisher(for: \.title).sink { titles.append($0) }, book.publisher(for: \.pages).sink { _ in pages += 1 }]
        check("nothing in it yet", book.authors?.count == 0 && book.chapters?.count == 0 && book.shown == "No title")
        book.title = "Élan"
        watching.forEach { $0.cancel() }
        check("publisher(for:)", titles == [nil, "Élan"] && pages == 1)
        book.isbn = "1"
        book.pages = 320
        novel.title = "Zest"
        novel.genre = "crime"
        novel.price = NSDecimalNumber(string: "12.34")
        novel.added = Date(timeIntervalSinceReferenceDate: 0.25)
        novel.words = ["quick", "short"]
        novel.color = UIColor(red: 0.5, green: 0.25, blue: 1, alpha: 1)
        novel.sticker = UIColor(red: 1, green: 0, blue: 0, alpha: 1)
        author.books = [book, novel]
        author.shout()
        for number in 1...3 {
            let chapter = Chapter(context: context)
            chapter.number = Int16(number)
            book.addToChapters(chapter)
        }
        if let last = book.chapters?.lastObject as? Chapter { book.removeFromChapters(last); book.insertIntoChapters(last, at: 0) }
        book.moveChapter(from: 0, to: 2)
        check("an ordered set of its own", labels(book) == ["Chapter 1", "Chapter 2", "Chapter 3"])
        book.moveChapter(from: 2, to: 0)
        check("numbers by name", book.value(forKey: "pages") as? Int32 == 320 && (book.value(forKey: "pages") as? NSNumber)?.intValue == 320 && book.value(forKey: "pages") as? Int == 320)
        check("accessors", labels(book) == ["Chapter 3", "Chapter 1", "Chapter 2"] && book.authors?.count == 1 && (book.authors?.anyObject() as? Author) === author)
        check("NSObject", (book as Any) is NSObject && novel.isKind(of: Book.self) && book.isEqual(book) && book != novel)
        check("before the save", book.objectID.isTemporaryID && book.plainTitle == nil)
        do { try context.save() } catch { check("saves: \(error)", false) }
        check("after the save", !book.objectID.isTemporaryID && !context.hasChanges && book.plainTitle == "elan")

        let again = Book(context: context)
        again.isbn = "1"
        again.title = "Again"
        again.pages = 5
        do { try context.save() } catch { check("merges: \(error)", false) }
        check("one book for one number", book.title == "Again" && (try? context.count(for: Book.fetchRequest())) == 2)
        context.mergePolicy = NSErrorMergePolicy
        let refused = Book(context: context)
        refused.isbn = "1"
        do { try context.save(); check("refuses", false) } catch { check("refuses", (error as NSError).code == NSManagedObjectConstraintMergeError) }
        context.rollback()
        requests(context)
    }

    func requests(_ context: NSManagedObjectContext) {
        let request = Book.fetchRequest()
        request.sortDescriptors = [NSSortDescriptor(keyPath: \Book.title, ascending: false)]
        check("sorts by a key path", (try? context.fetch(request))?.map(\.title) == ["Zest", "Again"])
        request.predicate = NSPredicate(format: "ANY authors.name == %@ AND %K > 10", "Unknown", #keyPath(Book.pages))
        check("predicate", (try? context.fetch(request))?.map(\.title) == ["Zest"])
        check("key paths", NSSortDescriptor(keyPath: \Novel.title, ascending: true).key == "title" && NSSortDescriptor(keyPath: \Author.name, ascending: true).key == "name" && NSSortDescriptor(keyPath: \Chapter.number, ascending: true).key == "number")
        let insert = NSBatchInsertRequest(entity: Book.entity(), objects: [["isbn": "2", "title": "Batch", "pages": 7], ["isbn": "3", "title": "Batch"]])
        insert.resultType = .count
        check("batch insert", (try? context.execute(insert) as? NSBatchInsertResult)?.result as? Int == 2)
        let update = NSBatchUpdateRequest(entityName: "Book")
        update.predicate = NSPredicate(format: "title == 'Batch'")
        update.propertiesToUpdate = [#keyPath(Book.title): "Changed"]
        _ = try? context.execute(update)
        let changed = Book.fetchRequest()
        changed.predicate = NSPredicate(format: "title == 'Changed'")
        check("batch update", (try? context.fetch(changed))?.map(\.pages).sorted() == [7, 100])
        _ = try? context.execute(NSBatchDeleteRequest(fetchRequest: changed as! NSFetchRequest<NSFetchRequestResult>))
        check("batch delete", (try? context.count(for: Book.fetchRequest())) == 2)
        let long = stack.managedObjectModel.fetchRequestFromTemplate(withName: "LongBooks", substitutionVariables: ["PAGES": 50])
        check("template", long.flatMap { try? context.fetch($0) }?.count == 1)
    }

    /// What a second visit finds.
    func compare(_ old: [Book], _ context: NSManagedObjectContext) {
        guard let book = old.first(where: { $0.isbn == "1" }), let novel = old.first(where: { $0 is Novel }) as? Novel else { return check("the same books", false) }
        check("the same books", book.title == "Again" && book.pages == 5 && novel.genre == "crime" && novel.pages == 100)
        check("ordered", labels(book) == ["Chapter 3", "Chapter 1", "Chapter 2"])
        let author = (try? context.fetch(NSFetchRequest<Author>(entityName: "Author")))?.first
        check("a class of its own", author?.books.count == 2 && author?.mood == "loud")
        check("colors", book.color == nil && novel.color?.cgColor.components?.prefix(3) == [0.5, 0.25, 1] && novel.sticker?.cgColor.components?.first == 1)
        check("words", novel.words == ["quick", "short"])
        check("date", novel.added == Date(timeIntervalSinceReferenceDate: 0.25))
        check("price \(novel.price ?? 0)", novel.price == NSDecimalNumber(string: "12.34"))
    }

    func models(_ context: NSManagedObjectContext) {
        let url = Bundle.main.url(forResource: "Shelf", withExtension: "momd")
        check("the bundle’s model", url.flatMap { NSManagedObjectModel(contentsOf: $0) }?.entitiesByName["Author"] != nil)
        let first = Bundle.main.url(forResource: "Shelf", withExtension: "mom", subdirectory: "Shelf.momd")
        check("an earlier version", first.flatMap { NSManagedObjectModel(contentsOf: $0) }?.entitiesByName["Book"]?.attributesByName.keys.sorted() == ["name"])
        check("all models", Set(NSManagedObjectModel.mergedModel(from: nil)?.entities.compactMap(\.name) ?? []).isSuperset(of: ["Book", "Note"]))
    }

    func labels(_ book: Book) -> [String] { (book.chapters?.array as? [Chapter])?.map(\.label) ?? [] }

    var body: some Scene {
        WindowGroup { ShelfScreen().environment(\.managedObjectContext, stack.viewContext) }
    }
}

struct ShelfScreen: View {
    @Environment(\.managedObjectContext) private var context
    @FetchRequest(sortDescriptors: [SortDescriptor(\Book.title)]) private var books: FetchedResults<Book>

    var body: some View {
        NavigationStack {
            List {
                ForEach(books) { Row(book: $0) }
                    .onDelete { for index in $0 { context.delete(books[index]) } }
            }
            .navigationTitle("Shelf")
            .toolbar { Button("Add") { Book(context: context).title = "Book \(books.count)"; try? context.save(); print("now \(books.count)") } }
        }
    }
}
struct Row: View {
    @ObservedObject var book: Book
    var body: some View { HStack { Text(book.shown); Spacer(); Text("\(book.pages)") } }
}
