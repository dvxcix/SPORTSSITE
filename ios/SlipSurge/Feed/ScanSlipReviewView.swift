import PhotosUI
import SwiftUI

struct ScanSlipReviewView: View {
    let api: TrackedPickAPI
    let existing: [TrackedPickAPI.Leg]
    let preferredSport: String
    let allowMLB: Bool
    let onAdd: ([TrackedPickAPI.Leg]) -> Void

    private struct Request: Equatable {
        let league: String
        let date: Date?
        let retry: Int
    }

    private struct Entry: Identifiable {
        let id = UUID()
        let source: SlipScanText.Leg?
        var suggestion: TrackedPickAPI.Leg?
        var confirmed: TrackedPickAPI.Leg?
    }

    @Environment(\.dismiss) private var dismiss
    @Environment(\.slipPalette) private var slipPalette
    @State private var photo: PhotosPickerItem?
    @State private var scanned: SlipScanText?
    @State private var entries: [Entry] = []
    @State private var editing: Entry?
    @State private var scanning = false
    @State private var scanMessage: String?
    @State private var selectedLeague: String?
    @State private var selectedBook = ""
    @State private var date: Date?
    @State private var showDate = false
    @State private var slate: TrackedPickAPI.Slate?
    @State private var completedRequest: Request?
    @State private var marketMessage: String?
    @State private var retry = 0

    private var leagues: [String] { allowMLB ? ["NFL", "NBA", "MLB"] : ["NFL", "NBA"] }
    private var league: String {
        existing.first?.sport ?? selectedLeague ?? (leagues.contains(preferredSport) ? preferredSport : "NFL")
    }
    private var book: String { existing.first.map { Sportsbook.normalized($0.book) } ?? selectedBook }
    private var request: Request? { scanned.map { _ in .init(league: league, date: date, retry: retry) } }
    private var approved: [TrackedPickAPI.Leg] { entries.compactMap(\.confirmed) }
    private var maxLegs: Int { max(0, 30 - existing.count) }
    private var canAdd: Bool { !approved.isEmpty && entries.count == approved.count && approved.count <= maxLegs && !scanning }

    var body: some View {
        NavigationStack {
            Group {
                if let scanned {
                    reviewList(scanned)
                } else if scanning {
                    ProgressView("Reading screenshot…").frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ContentUnavailableView {
                        Label("Scan a sportsbook slip", slipSymbol: "text.viewfinder")
                    } description: {
                        Text(scanMessage ?? "Review each selection before adding it to your draft. Your screenshot stays on this device.")
                    } actions: {
                        photoButton("Choose screenshot").buttonStyle(SlipSurgePrimaryButtonStyle())
                    }
                }
            }
            .background(slipPalette.background)
            .foregroundStyle(slipPalette.text)
            .navigationTitle("Scan Slip")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add to draft") {
                        guard canAdd else { return }
                        onAdd(approved)
                        dismiss()
                    }.disabled(!canAdd)
                }
            }
            .task(id: photo) { await readPhoto(photo) }
            .task(id: request) { await loadMarkets(request) }
            .sheet(isPresented: $showDate) {
                DatePicker("Slate date", selection: Binding(
                    get: { date ?? slate.flatMap { SlateDate.fromKey($0.date) } ?? .now },
                    set: { newDate in
                        if date != newDate { date = newDate; resetReviews() }
                        showDate = false
                    }), displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .environment(\.timeZone, SlateDate.zone)
                    .padding()
                    .presentationDetents([.medium, .large])
            }
            .sheet(item: $editing) { entry in
                PickBuilderView(api: api, existing: existing + entries.filter { $0.id != entry.id }.compactMap(\.confirmed),
                    preferredSport: league, allowMLB: allowMLB,
                    review: .init(source: entry.source, suggestion: entry.confirmed ?? entry.suggestion,
                        date: date ?? (completedRequest == request ? slate.flatMap { SlateDate.fromKey($0.date) } : nil),
                        book: book)) { leg in
                    guard let index = entries.firstIndex(where: { $0.id == entry.id }) else { return }
                    if book.isEmpty { selectedBook = Sportsbook.normalized(leg.book) }
                    entries[index].confirmed = leg
                    suggest()
                }
            }
        }
    }

    private func reviewList(_ scan: SlipScanText) -> some View {
        List {
            Section {
                photoButton("Choose another screenshot")
                if scanning { ProgressView("Reading screenshot…") }
                if let scanMessage { Text(scanMessage).foregroundStyle(.secondary) }
                if !scan.text.isEmpty {
                    DisclosureGroup("Recognized text") {
                        Text(verbatim: scan.text).font(.caption).textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            Section("Match against") {
                ResearchArtworkPicker(title: "League", options: leagues.map {
                    .init(id: $0, title: $0, url: LeagueArtwork.logo($0), icon: "sportscourt")
                }, selection: Binding(get: { league }, set: { value in
                    guard value != league else { return }
                    selectedLeague = value
                    resetReviews()
                })).disabled(!existing.isEmpty)
                ResearchArtworkPicker(title: "Sportsbook", options: bookOptions.map(ResearchArtworkPicker.Option.sportsbook),
                    selection: Binding(get: { book }, set: { value in
                        guard value != book else { return }
                        selectedBook = value
                        resetReviews()
                        suggest()
                    })).disabled(!existing.isEmpty)
                Button(dateLabel, slipSymbol: "calendar") { showDate = true }
                    .accessibilityLabel("Slate date")
                    .accessibilityValue(dateLabel)
                if completedRequest != request {
                    ProgressView("Loading available picks…")
                } else if let marketMessage {
                    Text(marketMessage).foregroundStyle(.secondary)
                    Button("Retry loading markets") { retry += 1 }
                } else if slate?.games.allSatisfy({ $0.players.isEmpty }) != false {
                    Text("No open picks on this slate.").foregroundStyle(.secondary)
                }
            }
            Section("Review each leg") {
                if entries.isEmpty {
                    Text("No player selections were recognized. Add a leg manually or choose another screenshot.")
                        .foregroundStyle(.secondary)
                }
                ForEach(entries) { entry in
                    HStack(spacing: 8) {
                        legRow(entry)
                        Button(role: .destructive) {
                            remove(entry)
                        } label: {
                            SlipSymbol("xmark.circle")
                                .font(.body)
                                .foregroundStyle(.secondary)
                                .frame(width: 44, height: 44)
                                .contentShape(.rect)
                        }
                        .buttonStyle(.borderless)
                        .accessibilityLabel("Remove leg")
                        .accessibilityHint(entry.confirmed?.player_name ?? entry.suggestion?.player_name ?? entry.source?.text ?? "Manual leg")
                    }
                    .swipeActions {
                        Button("Remove", systemImage: "trash", role: .destructive) {
                            remove(entry)
                        }
                    }
                }
                Button("Add a leg manually", slipSymbol: "plus.circle") {
                    let entry = Entry(source: nil, suggestion: nil)
                    entries.append(entry)
                    editing = entry
                }.disabled(entries.count >= maxLegs)
                if entries.count > maxLegs {
                    Text("Remove selections to fit the \(maxLegs) legs available in this draft.").foregroundStyle(.secondary)
                }
            }
            .disabled(scanning)
        }
        .scrollContentBackground(.hidden)
        .accessibilityIdentifier("scan-slip-review-list")
    }

    private func remove(_ entry: Entry) {
        entries.removeAll { $0.id == entry.id }
    }

    private func legRow(_ entry: Entry) -> some View {
        Button {
            editing = entry
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                if let leg = entry.confirmed ?? entry.suggestion {
                    Text(leg.player_name).font(.subheadline.weight(.semibold))
                    Text(leg.displayLine).font(.subheadline)
                    if let game = slate?.games.first(where: { $0.id == leg.game_pk }) {
                        Text("\(game.awayAbbr) at \(game.homeAbbr) · \(leg.game_date)")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    ResearchToolBook(book: leg.book, price: leg.odds)
                } else if let source = entry.source {
                    Text(verbatim: source.text).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                    if let matchup = source.matchup {
                        Text(verbatim: matchup).font(.caption).foregroundStyle(.secondary)
                    }
                } else {
                    Text("Manual leg").font(.subheadline.weight(.semibold))
                }
                if let price = entry.source?.price {
                    Text("Screenshot \(ResearchFormat.price(price))").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
                Label(entry.confirmed == nil ? (entry.suggestion == nil ? "Find a matching pick" : "Review leg") : "Edit confirmed leg",
                      slipSymbol: entry.confirmed == nil ? "pencil" : "checkmark.circle.fill")
                    .font(.caption.weight(.semibold)).foregroundStyle(slipPalette.accent)
            }
            .padding(.vertical, 5)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(.rect)
        }
        .buttonStyle(SlipSurgePressStyle())
    }

    private var bookOptions: [String] {
        let candidates = ["fanduel", "draftkings"] + (book.isEmpty ? [] : [book])
        return Array(Set(candidates)).sorted { Sportsbook.name($0) < Sportsbook.name($1) }
    }

    private var dateLabel: String {
        (date ?? (completedRequest == request ? slate.flatMap { SlateDate.fromKey($0.date) } : nil))
            .map { SlateDate.label($0, year: true) } ?? "Choose slate date"
    }

    private func photoButton(_ title: String) -> some View {
        PhotosPicker(selection: $photo, matching: .images, preferredItemEncoding: .current) {
            Label(title, slipSymbol: "photo.on.rectangle")
        }.disabled(scanning)
    }

    private func readPhoto(_ selection: PhotosPickerItem?) async {
        guard let selection else { return }
        scanning = true
        scanMessage = nil
        defer { if photo == selection { scanning = false; photo = nil } }
        do {
            guard let data = try await selection.loadTransferable(type: Data.self) else {
                throw URLError(.cannotDecodeContentData)
            }
            let result = SlipScanText(rows: try await SlipScanRecognition.read(data))
            guard !Task.isCancelled else { return }
            if result.text.isEmpty {
                scanMessage = "No readable text found. Try a screenshot with the selections visible."
                return
            }
            if existing.isEmpty {
                selectedLeague = result.league.flatMap { leagues.contains($0) ? $0 : nil }
            }
            selectedBook = result.book ?? ""
            date = nil
            entries = result.legs.map { .init(source: $0, suggestion: nil) }
            scanned = result
            suggest()
        } catch {
            if !Task.isCancelled { scanMessage = "Couldn’t read this screenshot. Choose another image." }
        }
    }

    private func loadMarkets(_ requested: Request?) async {
        guard let requested else { return }
        completedRequest = nil
        marketMessage = nil
        slate = nil
        do {
            let result = try await api.games(sport: requested.league, date: requested.date)
            guard !Task.isCancelled, request == requested else { return }
            slate = result
            completedRequest = requested
            if result.paused == true { marketMessage = "Tracked picks are paused for this league." }
            suggest()
        } catch {
            guard !Task.isCancelled, request == requested else { return }
            completedRequest = requested
            if let status = error as? SlipSurgeHTTP.Status, status.code == 403 {
                marketMessage = "This league’s picks are unavailable for your account."
            } else {
                marketMessage = "Couldn’t load available picks."
            }
        }
    }

    private func resetReviews() {
        for index in entries.indices {
            entries[index].suggestion = nil
            entries[index].confirmed = nil
        }
    }

    private func suggest() {
        guard let slate, completedRequest == request else { return }
        for index in entries.indices where entries[index].confirmed == nil {
            entries[index].suggestion = entries[index].source.flatMap { SlipScanCatalog.match($0, slate: slate, book: book) }
        }
    }
}
