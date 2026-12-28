// A browser stand-in for Apple's FamilyControls. There is no Screen Time in a browser, so asking for
// access succeeds and the picker offers made-up apps.
import Combine
import Foundation
import ManagedSettings
import SwiftUI

public enum AuthorizationStatus: Int, Hashable, Codable, Sendable {
    case notDetermined, denied, approved
}

public enum FamilyControlsMember: Hashable, Sendable { case child, individual }

public enum FamilyControlsError: Error, Hashable {
    case restricted, unavailable, invalidAccountType, invalidArgument
    case authorizationConflict, authorizationCanceled, networkError, authenticationMethodUnavailable
}

public final class AuthorizationCenter: ObservableObject, @unchecked Sendable {
    public static let shared = AuthorizationCenter()
    @Published public private(set) var authorizationStatus: AuthorizationStatus = .notDetermined
    private init() {}

    public func requestAuthorization(for member: FamilyControlsMember) async throws { authorizationStatus = .approved }
    public func revokeAuthorization(completionHandler: @escaping (Result<Void, any Error>) -> Void) {
        authorizationStatus = .notDetermined
        completionHandler(.success(()))
    }
}

public struct FamilyActivitySelection: Codable, Hashable, Sendable {
    public var applicationTokens: Set<ApplicationToken> = []
    public var categoryTokens: Set<ActivityCategoryToken> = []
    public var webDomainTokens: Set<WebDomainToken> = []
    public let includeEntireCategory: Bool
    public init(includeEntireCategory: Bool = false) { self.includeEntireCategory = includeEntireCategory }
    public var applications: Set<Application> { Set(applicationTokens.map(Application.init(token:))) }
    public var categories: Set<ActivityCategory> { Set(categoryTokens.map(ActivityCategory.init(token:))) }
    public var webDomains: Set<WebDomain> { Set(webDomainTokens.map(WebDomain.init(token:))) }
}

extension Label where Title == Text, Icon == Image {
    public init<Value>(_ token: Token<Value>) { self.init(token.demoName, systemImage: token.demoSymbol) }
}

private let sampleApps: [ApplicationToken] = [
    ApplicationToken(demoName: "Chatter", demoSymbol: "message.fill"),
    ApplicationToken(demoName: "Clips", demoSymbol: "video.fill"),
    ApplicationToken(demoName: "Headlines", demoSymbol: "newspaper.fill"),
    ApplicationToken(demoName: "Photo Feed", demoSymbol: "camera.fill"),
    ApplicationToken(demoName: "Puzzle Rush", demoSymbol: "gamecontroller.fill"),
    ApplicationToken(demoName: "Shop", demoSymbol: "cart.fill"),
]

public struct FamilyActivityPicker: View {
    private let headerText: String?, footerText: String?
    @Binding private var selection: FamilyActivitySelection

    public init(headerText: String? = nil, footerText: String? = nil, selection: Binding<FamilyActivitySelection>) {
        self.headerText = headerText
        self.footerText = footerText
        _selection = selection
    }

    public var body: some View {
        List {
            Section {
                ForEach(sampleApps, id: \.self) { app in
                    Button { toggle(app) } label: {
                        HStack {
                            Label(app)
                            Spacer()
                            if selection.applicationTokens.contains(app) { Image(systemName: "checkmark") }
                        }
                    }
                    .foregroundStyle(.primary)
                }
            } header: {
                if let headerText { Text(headerText).textCase(nil).fixedSize(horizontal: false, vertical: true) }
            } footer: {
                if let footerText { Text(footerText) }
            }
        }
    }

    private func toggle(_ app: ApplicationToken) {
        if selection.applicationTokens.remove(app) == nil { selection.applicationTokens.insert(app) }
    }
}

private struct PickerSheet: View {
    let headerText: String?, footerText: String?
    @Binding var isPresented: Bool
    @Binding var selection: FamilyActivitySelection
    @State private var draft: FamilyActivitySelection

    init(headerText: String?, footerText: String?, isPresented: Binding<Bool>, selection: Binding<FamilyActivitySelection>) {
        self.headerText = headerText
        self.footerText = footerText
        _isPresented = isPresented
        _selection = selection
        _draft = State(initialValue: selection.wrappedValue)
    }

    var body: some View {
        NavigationStack {
            FamilyActivityPicker(headerText: headerText, footerText: footerText, selection: $draft)
                .navigationTitle("Choose Activities")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { isPresented = false } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { selection = draft; isPresented = false }
                    }
                }
        }
    }
}

extension View {
    public func familyActivityPicker(
        headerText: String? = nil, footerText: String? = nil,
        isPresented: Binding<Bool>, selection: Binding<FamilyActivitySelection>
    ) -> some View {
        sheet(isPresented: isPresented) {
            PickerSheet(headerText: headerText, footerText: footerText, isPresented: isPresented, selection: selection)
        }
    }
}
