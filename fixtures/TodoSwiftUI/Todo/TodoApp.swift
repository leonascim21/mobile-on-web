import SwiftUI
import TodoKit

@main
struct TodoApp: App {
    @State private var list = TodoList(items: [
        Todo(title: "Buy oat milk"),
        Todo(title: "Call the dentist", isDone: true),
        Todo(title: "Water the plants"),
    ])

    var body: some Scene {
        WindowGroup { TodoScreen(list: list) }
    }
}
