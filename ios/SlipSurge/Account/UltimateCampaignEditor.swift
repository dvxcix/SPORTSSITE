import SwiftUI

struct UltimateCampaignEditor: View {
    private struct Snapshot: Decodable {
        struct Saved: Decodable {
            let title: String
            let message: String
            let startsAt: String
            let endsAt: String
            let enabled: Bool
            let revision: UUID
        }

        let campaign: Saved?
    }

    private struct Draft {
        var title = ""
        var message = ""
        var startsAt = Date.now
        var endsAt = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
        var enabled = false
        var revision: UUID?

        init(_ source: Snapshot.Saved?) {
            guard let source else { return }
            title = source.title
            message = source.message
            startsAt = SidelineBoard.timestamp(source.startsAt) ?? startsAt
            endsAt = SidelineBoard.timestamp(source.endsAt) ?? endsAt
            enabled = source.enabled
            revision = source.revision
        }
    }

    private struct Change: Encodable {
        let title: String
        let message: String
        let startsAt: Date
        let endsAt: Date
        let enabled: Bool
        let expectedRevision: UUID?
    }

    let account: AccountStore
    let userID: UUID
    @State private var draft: Draft?
    @State private var error: (any Error)?
    @State private var status: String?
    @State private var saving = false
    @State private var showingPreview = false
    @State private var retry = 0

    private static let path = "/api/mobile/admin/ultimate-campaign"

    var body: some View {
        Group {
            if let draft = Binding($draft) {
                Form {
                    Section("Offer announcement") {
                        TextField("Campaign name", text: draft.title)
                        TextField("Message (optional)", text: draft.message, axis: .vertical).lineLimit(2...4)
                        Button("Preview offer") { showingPreview = true }
                            .disabled(draft.title.wrappedValue.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    Section {
                        DatePicker("Start", selection: draft.startsAt)
                        DatePicker("End", selection: draft.endsAt)
                        Toggle("Show to eligible members", isOn: draft.enabled)
                    } footer: {
                        Text("Set the introductory offer and its dates in App Store Connect. Apple supplies the price and eligibility.")
                    }
                    Section {
                        Button {
                            Task { await save(draft.wrappedValue) }
                        } label: {
                            if saving { ProgressView("Saving offer") }
                            else { Text("Save offer") }
                        }
                        .disabled(saving || !isValid(draft.wrappedValue))
                        if let status { Text(status).font(.footnote).foregroundStyle(.secondary) }
                    }
                    .disabled(saving)
                }
                .refreshable { if !saving { await load() } }
                .sheet(isPresented: $showingPreview) {
                    UltimateCampaignSheet(title: draft.title.wrappedValue, message: draft.message.wrappedValue, terms: nil)
                }
            } else {
                ResearchToolMessage(title: "Campaign unavailable", error: error, loadingLabel: "Loading Ultimate offer") {
                    retry += 1
                }
            }
        }
        .navigationTitle("Ultimate offer")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: retry) { await load() }
    }

    private func isValid(_ draft: Draft) -> Bool {
        !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
            draft.title.utf16.count <= 64 && draft.message.utf16.count <= 180 &&
            floor(draft.startsAt.timeIntervalSince1970) < floor(draft.endsAt.timeIntervalSince1970)
    }

    private func load() async {
        do {
            let data = try await SlipSurgeHTTP.memberData(Self.path, account: account, userID: userID, timeout: 20)
            let saved = try JSONDecoder().decode(Snapshot.self, from: data)
            if !Task.isCancelled {
                draft = Draft(saved.campaign)
                status = nil
                error = nil
            }
        } catch {
            if !Task.isCancelled {
                if draft != nil { status = "The offer couldn’t refresh. Try again." }
                else { self.error = error }
            }
        }
    }

    private func save(_ draft: Draft) async {
        guard !saving, isValid(draft) else { return }
        saving = true
        status = nil
        defer { saving = false }
        do {
            var request = try SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: Self.path, timeout: 25)
            request.httpMethod = "PATCH"
            request.setValue("Bearer \(try await account.accessToken(for: userID))", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .iso8601
            request.httpBody = try encoder.encode(Change(title: draft.title, message: draft.message,
                startsAt: draft.startsAt, endsAt: draft.endsAt, enabled: draft.enabled, expectedRevision: draft.revision))
            let result = try JSONDecoder().decode(Snapshot.self, from: await SlipSurgeHTTP.send(request))
            guard account.memberID == userID, !Task.isCancelled else { return }
            self.draft = Draft(result.campaign)
            status = draft.enabled ? "Offer schedule saved." : "Offer saved as a draft."
        } catch let problem as SlipSurgeHTTP.Status where problem.code == 409 {
            status = "This offer changed. Pull to refresh before saving."
        } catch {
            if !Task.isCancelled { status = "The offer couldn’t save. Try again." }
        }
    }
}
