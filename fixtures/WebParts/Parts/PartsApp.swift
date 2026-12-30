// What the app does is written on the screen and in the console: test/build.slow.ts reads it there.
import SwiftUI
import WebKit

@main
struct PartsApp: App {
    @State private var tab = UserDefaults.standard.string(forKey: "tab") ?? "room"
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            TabView(selection: $tab) {
                Tab(value: "room") { RoomScreen() } label: { Label { Text("Room") } icon: { Image(uiImage: ring(.alwaysTemplate)) } }
                Tab(value: "note") { NoteScreen() } label: { Label { Text("Note") } icon: { Image(uiImage: ring(.alwaysOriginal)) } }
                Tab("Live", systemImage: "network", value: "live") { if let server = UserDefaults.standard.string(forKey: "server") { LiveScreen(server: server) } }
            }
            .onAppear(perform: readFiles)
            .onChange(of: phase, initial: true) { print("phase", phase) }
        }
    }

    private func ring(_ mode: UIImage.RenderingMode) -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 24, height: 24)).image { context in
            UIColor.orange.setFill()
            context.cgContext.fillEllipse(in: CGRect(x: 2, y: 2, width: 20, height: 20))
            context.cgContext.setBlendMode(.clear)
            context.cgContext.fillEllipse(in: CGRect(x: 8, y: 8, width: 8, height: 8))
        }.withRenderingMode(mode)
    }

    private func readFiles() {
        let bundle = Bundle.main
        let quotes = bundle.url(forResource: "quotes", withExtension: "json").flatMap { try? JSONDecoder().decode([String].self, from: Data(contentsOf: $0)) }
        print("quotes", quotes ?? [])
        print("welcome", bundle.path(forResource: "welcome", ofType: "txt").flatMap { try? String(contentsOfFile: $0, encoding: .utf8) } ?? "nothing")
        print("missing", bundle.url(forResource: "missing", withExtension: "json") as Any)
        print("listed", bundle.urls(forResourcesWithExtension: "js", subdirectory: "Page")?.map(\.lastPathComponent) ?? [])
        print("version", bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "none", bundle.bundleIdentifier ?? "none")
        print("dice", Double(1 << 40))
        let seed = quotes?.count ?? 0
        print("hash", UInt64(truncatingIfNeeded: seed &* 2654435761 &+ 97), seed > 3_000_000_000)
        print("time", Int(1_781_150_400.0 * Double(seed)) > 0)
    }
}

/// A page that is part of the picture: the app draws over it and takes its touches.
struct RoomScreen: View {
    @State private var said = "Nothing yet"
    var body: some View {
        ZStack(alignment: .top) {
            WebRoom { said = $0 }.padding(20)
            Text(said).padding().background(.white, in: .capsule).padding(40)
        }
    }
}

struct WebRoom: UIViewRepresentable {
    var tell: (String) -> Void
    func makeCoordinator() -> Bridge { Bridge() }
    func makeUIView(context: Context) -> WKWebView { context.coordinator.view }
    func updateUIView(_ view: WKWebView, context: Context) { context.coordinator.tell = tell }

    final class Bridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        let view: WKWebView
        var tell: (String) -> Void = { _ in }
        override init() {
            let configuration = WKWebViewConfiguration()
            view = WKWebView(frame: .zero, configuration: configuration)
            super.init()
            configuration.userContentController.add(self, name: "room")
            configuration.userContentController.addUserScript(WKUserScript(source: "window.early = 7", injectionTime: .atDocumentStart, forMainFrameOnly: true))
            view.isOpaque = false
            view.backgroundColor = .clear
            view.scrollView.isScrollEnabled = false
            view.navigationDelegate = self
            guard let url = Bundle.main.url(forResource: "room", withExtension: "html", subdirectory: "Page") else { fatalError("no page") }
            view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            print("finished")
            webView.evaluateJavaScript("early + 1") { value, _ in print("early", value as? Int ?? -1) }
            webView.evaluateJavaScript("nothing.here") { _, error in print("error", error?.localizedDescription ?? "none") }
            Task {
                let sum = try? await webView.callAsyncJavaScript("return a + b", arguments: ["a": 2, "b": 3.5], contentWorld: .page)
                print("sum", sum as? Double ?? -1)
            }
        }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
            if type == "built" {
                view.evaluateJavaScript("paint('#b5532a')") { value, _ in print("painted", (value as? [String: Any])?["count"] as? Int ?? -1) }
            } else {
                print(type, body["x"] as? Double ?? -1, body["half"] as? Double ?? -1, body["open"] as? Bool ?? false, (body["list"] as? [Any])?.count ?? -1)
                tell("Tapped")
            }
        }
    }
}

/// A page to read, on top of the canvas.
struct NoteScreen: View {
    var body: some View { WebNote().padding(20) }
}

struct WebNote: UIViewRepresentable {
    func makeCoordinator() -> Links { Links() }
    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.navigationDelegate = context.coordinator
        view.loadHTMLString("<p style='font: 20px system-ui'>A note with <a href='https://example.com/more'>a link</a>.</p>", baseURL: nil)
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Links: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            webView.evaluateJavaScript("document.querySelector('a').click()")
        }
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard action.navigationType == .linkActivated else { return decisionHandler(.allow) }
            print("link", action.request.url?.absoluteString ?? "")
            decisionHandler(.cancel)
        }
    }
}
