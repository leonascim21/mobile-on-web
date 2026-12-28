import SwiftUI
import TodoKit

struct TodoScreen: View {
    @Bindable var list: TodoList
    @State private var draft = ""

    var body: some View {
        NavigationStack {
            List {
                Section {
                    TextField("New to-do", text: $draft).onSubmit(add)
                }
                Section(Shared.summary(left: list.left)) {
                    ForEach($list.items) { $item in
                        Toggle(item.title, isOn: $item.isDone)
                    }
                }
            }
            .navigationTitle("To-dos")
            .toolbar { Button("Add", systemImage: "plus", action: add).disabled(draft.isEmpty) }
        }
    }

    private func add() {
        guard !draft.isEmpty else { return }
        withAnimation { list.items.insert(Todo(title: draft), at: 0) }
        draft = ""
    }
}
