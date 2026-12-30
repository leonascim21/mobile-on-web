import SwiftUI
import TodoKit

struct TodoScreen: View {
    @Bindable var list: TodoList
    @State private var draft = ""
    @Environment(\.layoutDirection) private var direction

    var body: some View {
        NavigationStack {
            List {
                Section {
                    TextField("New to-do", text: $draft).onSubmit(add)
                }
                Section {
                    ForEach($list.items) { $item in
                        Toggle(item.title, isOn: $item.isDone)
                    }
                } header: {
                    Text(Shared.summary(left: list.left))
                } footer: {
                    Text(.listHint)
                }
            }
            .navigationTitle("To-dos")
            .toolbar { Button("Add", systemImage: "plus", action: add).disabled(draft.isEmpty) }
            // For test/build.slow.ts, which can't read a picture.
            .onAppear {
                print("app", String(localized: "Add"), Shared.summary(left: list.left), Shared.summary(left: 1), String(localized: .listHint), separator: " | ")
                print("kit", TodoList.add, list.things, direction, separator: " | ")
            }
        }
    }

    private func add() {
        guard !draft.isEmpty else { return }
        withAnimation { list.items.insert(Todo(title: draft), at: 0) }
        draft = ""
    }
}
