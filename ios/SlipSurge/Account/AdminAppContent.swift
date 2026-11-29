import SwiftUI

struct AdminAppContent: View {
    private struct Snapshot: Decodable {
        let revision: UUID
        let draft: NativeAppContent
        let published: NativeAppContent
        let hasPrevious: Bool
        let publishedAt: Date?
    }

    private enum Operation: String, Encodable, Identifiable {
        case saveDraft, publish, restorePrevious
        var id: Self { self }
    }

    private struct Change: Encodable {
        let operation: Operation
        let revision: UUID
        let content: NativeAppContent?
    }

    let account: AccountStore
    let userID: UUID
    @Environment(\.refreshAppContent) private var refreshAppContent
    @State private var snapshot: Snapshot?
    @State private var draft = NativeAppContent()
    @State private var error: (any Error)?
    @State private var status: String?
    @State private var pending: Operation?
    @State private var reloading = false
    @State private var busy = false
    @State private var conflicted = false
    @State private var showingTour = false
    @State private var retry = 0
    @State private var loadedRequest: Int?

    private static let path = "/api/mobile/admin/app-content"
    private let tour: [NativeAppContent.CopySlot] = [.tourGames, .tourResearch, .tourScan, .tourCommunity, .tourCreators, .tourInbox]
    private let setup: [NativeAppContent.CopySlot] = [.signIn, .setupProfile, .setupTeams, .setupPrivacy, .setupAlerts]

    var body: some View {
        Group {
            if let snapshot {
                Form {
                    publication(snapshot)
                    Section("Screen cards") {
                        ForEach(NativeAppContent.Surface.allCases) { surface in
                            NavigationLink {
                                AppContentNoticeEditor(surface: surface, notice: notice(surface))
                            } label: {
                                LabeledContent(surface.title, value: draft.notices[surface.rawValue]?.title.nonempty ?? "No card")
                            }
                        }
                    }
                    Section("Walkthrough") {
                        Button("Preview draft walkthrough", systemImage: "play.rectangle") { showingTour = true }
                        copyRows(tour)
                    }
                    Section("Sign-in and setup") { copyRows(setup) }
                    Section("Offers") {
                        NavigationLink {
                            UltimateCampaignEditor(account: account, userID: userID)
                        } label: {
                            Label("Ultimate offer", slipSymbol: "gift.fill")
                        }
                    }
                }
                .disabled(busy)
            } else {
                ResearchToolMessage(title: "App content couldn’t load", error: error, loadingLabel: "Loading app content") { retry += 1 }
            }
        }
        .navigationTitle("App content")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: retry) {
            guard loadedRequest != retry else { return }
            await load(requestID: retry)
        }
        .sheet(isPresented: $showingTour) {
            NativeWelcome(isSignedIn: true, followsAccountSetup: true, choose: { _ in showingTour = false })
                .environment(\.nativeAppContent, draft)
                .presentationDragIndicator(.visible)
        }
        .confirmationDialog("Publish to SlipSurge?", isPresented: Binding(
            get: { pending == .publish }, set: { if !$0 { pending = nil } }), titleVisibility: .visible) {
            Button("Publish app content") { Task { await update(.publish) } }
        } message: {
            Text("Published copy updates when the app refreshes. Scheduled cards appear at their start time.")
        }
        .confirmationDialog("Restore the previous version?", isPresented: Binding(
            get: { pending == .restorePrevious }, set: { if !$0 { pending = nil } }), titleVisibility: .visible) {
            Button("Restore version") { Task { await update(.restorePrevious) } }
        } message: {
            Text("Published content changes. Your draft stays available.")
        }
        .alert("Reload app content?", isPresented: $reloading) {
            Button("Reload", role: .destructive) { retry += 1 }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Reloading replaces unsaved edits on this device with the current server draft.")
        }
    }

    private func publication(_ snapshot: Snapshot) -> some View {
        Section {
            if let date = snapshot.publishedAt {
                LabeledContent("Last published") { Text(date, format: .dateTime.month().day().hour().minute()) }
            } else {
                Text("Using bundled content").foregroundStyle(.secondary)
            }
            if busy {
                ProgressView("Updating app content")
            } else {
                if draft != snapshot.draft {
                    Button("Save draft") { Task { await update(.saveDraft) } }
                        .disabled(!isValid || conflicted)
                }
                Button("Publish changes") { pending = .publish }
                    .disabled(!isValid || conflicted || draft == snapshot.published)
                if snapshot.hasPrevious {
                    Button("Restore previous version") { pending = .restorePrevious }
                        .disabled(conflicted)
                }
            }
            if let status {
                Text(status).font(.footnote).foregroundStyle(.secondary)
                    .accessibilityAddTraits(.updatesFrequently)
            }
            if conflicted { Button("Reload latest draft") { reloading = true } }
        } header: {
            Text("Publishing")
        } footer: {
            if !isValid {
                Text("Check required card fields, text limits, and the order of scheduled dates.")
            } else if draft != snapshot.published {
                Text("You have changes that are unpublished.")
            }
        }
    }

    private var isValid: Bool {
        let copyIsValid = draft.copy.values.allSatisfy {
            ($0.title?.utf16.count ?? 0) <= 64 && ($0.message?.utf16.count ?? 0) <= 220
        }
        return copyIsValid && draft.notices.values.allSatisfy(\.validForPublication)
    }

    private func notice(_ surface: NativeAppContent.Surface) -> Binding<NativeAppContent.Notice?> {
        Binding(get: { draft.notices[surface.rawValue] }, set: { draft.notices[surface.rawValue] = $0 })
    }

    private func copyRows(_ slots: [NativeAppContent.CopySlot]) -> some View {
        ForEach(slots) { slot in
            NavigationLink {
                AppContentCopyEditor(slot: slot, copy: Binding(
                    get: { draft.copy[slot.rawValue] ?? .init() },
                    set: { draft.copy[slot.rawValue] = $0.title == nil && $0.message == nil ? nil : $0 }
                ))
            } label: {
                LabeledContent(slot.label, value: draft.copy[slot.rawValue] == nil ? "Bundled" : "Custom")
            }
        }
    }

    private func load(requestID: Int) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            let response = try await SlipSurgeHTTP.memberData(Self.path, account: account, userID: userID, timeout: 20)
            let latest = try NativeAppContent.decoder().decode(Snapshot.self, from: response)
            guard !Task.isCancelled, account.memberID == userID else { return }
            snapshot = latest
            draft = latest.draft
            loadedRequest = requestID
            conflicted = false
            status = nil
            error = nil
        } catch {
            guard !Task.isCancelled else { return }
            if snapshot == nil { self.error = error }
            else { status = "The latest draft couldn’t load. Your edits are still here." }
        }
    }

    private func update(_ operation: Operation) async {
        guard !busy, !conflicted, let snapshot, operation == .restorePrevious || isValid else { return }
        busy = true
        status = nil
        defer { busy = false }
        do {
            var request = try SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: Self.path, timeout: 20)
            request.httpMethod = "PATCH"
            request.setValue("Bearer \(try await account.accessToken(for: userID))", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try NativeAppContent.encoder().encode(Change(
                operation: operation, revision: snapshot.revision, content: operation == .restorePrevious ? nil : draft
            ))
            let data = try await SlipSurgeHTTP.send(request)
            let latest = try NativeAppContent.decoder().decode(Snapshot.self, from: data)
            guard !Task.isCancelled, account.memberID == userID else { return }
            self.snapshot = latest
            if operation != .restorePrevious { draft = latest.draft }
            switch operation {
            case .saveDraft: status = "Draft saved."
            case .publish: status = "App content published."
            case .restorePrevious: status = "Previous version restored."
            }
            if operation != .saveDraft { await refreshAppContent?() }
        } catch let response as SlipSurgeHTTP.Status where response.code == 409 {
            status = "Someone updated app content. Your edits are still here."
            conflicted = true
        } catch {
            if !Task.isCancelled { status = "The change couldn’t save. Your edits are still here." }
        }
    }
}

private struct AppContentCopyEditor: View {
    let slot: NativeAppContent.CopySlot
    @Binding var copy: NativeAppContent.Copy

    var body: some View {
        Form {
            Section {
                TextField("Title", text: field(\.title), prompt: Text(slot.bundled.title), axis: .vertical)
                    .lineLimit(1...3)
                TextField("Description", text: field(\.message), prompt: Text(slot.bundled.message), axis: .vertical)
                    .lineLimit(3...6)
            } footer: {
                Text("Leave a field empty to use the bundled text. Titles allow 64 characters and descriptions allow 220.")
            }
            if copy.title != nil || copy.message != nil {
                Button("Use bundled text") { copy = .init() }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(slot.label)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func field(_ key: WritableKeyPath<NativeAppContent.Copy, String?>) -> Binding<String> {
        Binding(get: { copy[keyPath: key] ?? "" }, set: { copy[keyPath: key] = $0.isEmpty ? nil : $0 })
    }
}

private struct AppContentNoticeEditor: View {
    let surface: NativeAppContent.Surface
    @Binding var notice: NativeAppContent.Notice?
    @State private var showingPreview = false

    var body: some View {
        Form {
            if let edit = Binding($notice) {
                Section("Content") {
                    TextField("Title", text: edit.title)
                    TextField("Message", text: edit.message, axis: .vertical).lineLimit(2...5)
                    Picker("Action", selection: edit.destination) {
                        Text("None").tag(NativeAppContent.Destination?.none)
                        ForEach(NativeAppContent.Destination.allCases, id: \.self) { destination in
                            Text(destination.title).tag(Optional(destination))
                        }
                    }
                    Button("Preview card") { showingPreview = true }.disabled(!edit.wrappedValue.validForPublication)
                }
                Section("Appearance") {
                    Picker("Layout", selection: edit.layout) {
                        ForEach(NativeAppContent.Notice.Layout.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                    Picker("Accent", selection: edit.accent) {
                        ForEach(NativeAppContent.Notice.Accent.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                    Picker("Icon", selection: edit.icon) {
                        ForEach(NativeAppContent.Notice.Icon.allCases, id: \.self) { icon in
                            Label(icon.title, slipSymbol: icon.symbol).tag(icon)
                        }
                    }
                }
                Section("Schedule") {
                    date("Schedule start", selection: edit.startsAt)
                    date("Schedule end", selection: edit.endsAt, defaultDate: .now.addingTimeInterval(86_400))
                }
                Button("Remove card from draft", role: .destructive) { notice = nil }
            } else {
                Button("Add card", systemImage: "plus") { notice = .init(id: UUID()) }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(surface.title)
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showingPreview) {
            if let notice { AppContentNoticePreview(notice: notice) }
        }
    }

    @ViewBuilder private func date(_ title: String, selection: Binding<Date?>, defaultDate: Date = .now) -> some View {
        Toggle(title, isOn: Binding(get: { selection.wrappedValue != nil },
            set: { enabled in selection.wrappedValue = enabled ? defaultDate : nil }))
        if let date = Binding(selection) {
            DatePicker(title, selection: date).datePickerStyle(.compact)
        }
    }
}

private struct AppContentNoticePreview: View {
    let notice: NativeAppContent.Notice
    @Environment(\.dismiss) private var dismiss
    @State private var dismissed = false
    @State private var previewAction: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                if dismissed {
                    Button("Show card again") { dismissed = false }.padding()
                } else {
                    NativeAppNotice(notice: notice, open: { previewAction = $0.title }, dismiss: { dismissed = true })
                        .padding()
                }
            }
            .background { SlipBackdrop() }
            .navigationTitle("Card preview")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
            .alert("Card action", isPresented: Binding(get: { previewAction != nil }, set: { if !$0 { previewAction = nil } })) {
                Button("OK") { previewAction = nil }
            } message: { Text(previewAction ?? "") }
        }
    }
}

private extension NativeAppContent.Notice {
    var validForPublication: Bool {
        guard title.nonempty != nil, title.utf16.count <= 64, message.nonempty != nil, message.utf16.count <= 160 else { return false }
        if let startsAt, let endsAt { return floor(startsAt.timeIntervalSince1970) < floor(endsAt.timeIntervalSince1970) }
        return true
    }
}

private extension String {
    var nonempty: String? {
        let trimmed = trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}
