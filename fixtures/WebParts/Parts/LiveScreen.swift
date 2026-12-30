import SwiftUI
import WebKit

/// Asks a server, which test/build.slow.ts runs.
struct LiveScreen: View {
    let server: String
    var body: some View {
        AsyncImage(url: URL(string: server + "/picture")) { $0.resizable() } placeholder: { Color.gray }
            .frame(width: 80, height: 80)
            .background { Help(address: URL(string: server + "/help")!).frame(width: 300, height: 200) }
            .task {
                await ask("json", "/json")
                await ask("refused", "/refused")
                await ask("saved", "/saved")
                await ask("elsewhere", "https://api.example.com/a")
                var request = URLRequest(url: URL(string: server + "/echo")!)
                request.httpMethod = "POST"
                request.httpBody = Data("over".utf8)
                await say("echo") { String(decoding: try await URLSession.shared.data(for: request).0, as: UTF8.self) }
                await say("at once") { try String(contentsOf: URL(string: server + "/json")!, encoding: .utf8) }
                await say("bytes") { "\(try Array(Data(contentsOf: URL(string: server + "/bytes")!)))" }
                await say("events") {
                    let start = Date()
                    var times: [TimeInterval] = []
                    for try await line in try await URLSession.shared.bytes(from: URL(string: server + "/events")!).0.lines where line.hasPrefix("data:") {
                        times.append(Date().timeIntervalSince(start))
                    }
                    return times.count == 2 && times[1] - times[0] > 0.15 ? "one by one" : "\(times)"
                }
                await say("socket") {
                    let socket = URLSession.shared.webSocketTask(with: URL(string: server.replacingOccurrences(of: "http", with: "ws") + "/socket")!)
                    socket.resume()
                    guard case .string(let text) = try await socket.receive() else { return "data" }
                    return text
                }
                print("asked everything")
            }
    }

    private func ask(_ name: String, _ address: String) async {
        await say(name) { String(decoding: try await URLSession.shared.data(from: URL(string: address.hasPrefix("https:") ? address : server + address)!).0, as: UTF8.self) }
    }
    private func say(_ name: String, _ work: () async throws -> String) async {
        do { print(name, try await work()) } catch { print(name, (error as NSError).code, error.localizedDescription) }
    }
}

/// A page of the server, which the demo has a saved answer for.
struct Help: UIViewRepresentable {
    let address: URL
    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.load(URLRequest(url: address))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
