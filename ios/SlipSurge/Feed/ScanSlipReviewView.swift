import PhotosUI
import SwiftUI

struct ScanSlipReviewView: View {
    let api: TrackedPickAPI
    let existing: [TrackedPickAPI.Leg]
    let preferredSport: String
    let allowMLB: Bool
    let onAdd: ([TrackedPickAPI.Leg], TrackedPickAPI.Slate?) -> Void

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
        var exact: TrackedPickAPI.Leg?
        var duplicate = false

        var selection: TrackedPickAPI.Leg? { confirmed ?? exact }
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
    private var book: String { scanned?.book ?? selectedBook }
    private var draftBook: String? { existing.first.map { Sportsbook.normalized($0.book) } }
    private var differentBook: Bool { draftBook.map { !book.isEmpty && $0 != book } ?? false }
    private var differentLeague: Bool {
        guard let draftLeague = existing.first?.sport, let scannedLeague = scanned?.league else { return false }
        return draftLeague != scannedLeague
    }
    private var request: Request? { scanned.map { _ in .init(league: league, date: date, retry: retry) } }
    private var approved: [TrackedPickAPI.Leg] { entries.compactMap(\.selection) }
    private var maxLegs: Int { max(0, 30 - existing.count) }
    private var canAdd: Bool {
        !differentBook && !differentLeague && !book.isEmpty && !approved.isEmpty &&
            entries.count == approved.count && approved.count <= maxLegs &&
            Set((existing + approved).map(\.book)).count == 1 && !scanning
    }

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
                        Text(scanMessage ?? "Match player selections from a screenshot and add them together. The image stays on this device.")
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
                        onAdd(approved, slate)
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
                PickBuilderView(api: api, existing: existing + entries.filter { $0.id != entry.id }.compactMap(\.selection),
                    preferredSport: league, allowMLB: allowMLB,
                    review: .init(source: entry.source, suggestion: entry.selection ?? entry.suggestion,
                        date: date ?? (completedRequest == request ? slate.flatMap { SlateDate.fromKey($0.date) } : nil),
                        book: book)) { leg in
                    guard let index = entries.firstIndex(where: { $0.id == entry.id }) else { return }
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
                    })).disabled(scan.book != nil)
                Button(dateLabel, slipSymbol: "calendar") { showDate = true }
                    .accessibilityLabel("Slate date")
                    .accessibilityValue(dateLabel)
                if differentBook {
                    Text("This screenshot is from \(Sportsbook.name(book)). Start a separate draft for that sportsbook.")
                        .foregroundStyle(.secondary)
                } else if differentLeague {
                    Text("Start a separate draft for this screenshot’s league.").foregroundStyle(.secondary)
                } else if book.isEmpty {
                    Text("Choose the sportsbook shown on the screenshot.").foregroundStyle(.secondary)
                } else if completedRequest != request {
                    ProgressView("Loading available picks…")
                } else if let marketMessage {
                    Text(marketMessage).foregroundStyle(.secondary)
                    Button("Retry loading markets") { retry += 1 }
                } else if slate?.games.allSatisfy({ $0.players.isEmpty }) != false {
                    Text("No open picks on this slate.").foregroundStyle(.secondary)
                }
            }
            Section(approved.isEmpty ? "Selections" : "\(approved.count) of \(entries.count) ready") {
                if entries.isEmpty {
                    Text("No player selections were recognized. Add a leg manually or choose another screenshot.")
                        .foregroundStyle(.secondary)
                }
                ForEach(entries) { entry in
                    HStack(spacing: 8) {
                        VStack(alignment: .leading, spacing: 2) {
                            legRow(entry).disabled(book.isEmpty || differentBook || differentLeague)
                            if let leg = entry.selection, leg.market_side == TrackedPickAPI.Offer.Side.milestone.rawValue {
                                let rungs = TrackedPickRungs(for: leg, in: slate, excluding: existing + approved)
                                if rungs.lower != nil || rungs.higher != nil {
                                    TrackedPickRungControls(leg: leg, rungs: rungs) { next in
                                        guard let index = entries.firstIndex(where: { $0.id == entry.id }) else { return }
                                        entries[index].confirmed = next
                                        suggest()
                                    }
                                }
                            }
                        }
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
                        .accessibilityHint(entry.selection?.player_name ?? entry.suggestion?.player_name ?? entry.source?.text ?? "Manual leg")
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
                }.disabled(entries.count >= maxLegs || book.isEmpty || differentBook || differentLeague)
                if Set((existing + approved).map(\.book)).count > 1 {
                    Text("Some selections use a different sportsbook listing. Review those legs before adding the slip.")
                        .foregroundStyle(.secondary)
                }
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
        suggest()
    }

    private func legRow(_ entry: Entry) -> some View {
        Button {
            editing = entry
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                if let leg = entry.selection ?? entry.suggestion {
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
                if entry.selection == nil {
                    Label(entry.duplicate ? "Already in this draft" : (entry.suggestion == nil ? "Find a matching pick" : "Check player name"),
                          slipSymbol: entry.duplicate ? "exclamationmark.circle" : "pencil")
                        .font(.caption.weight(.semibold)).foregroundStyle(slipPalette.accent)
                }
            }
            .padding(.vertical, 5)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(.rect)
        }
        .buttonStyle(SlipSurgePressStyle())
        .accessibilityHint(entry.selection == nil ? "Opens the market picker" : "Edits this leg")
    }

    private var bookOptions: [String] {
        if let identified = scanned?.book { return [identified] }
        if let draftBook { return [draftBook] }
        let available = slate?.games.flatMap(\.players).flatMap(\.markets).flatMap(\.offers)
            .map { Sportsbook.normalized($0.vendor) } ?? []
        return Sportsbook.common + Set(available).subtracting(Sportsbook.common).filter { !$0.isEmpty }.sorted()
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
            entries[index].exact = nil
            entries[index].duplicate = false
        }
    }

    private func suggest() {
        guard let slate, completedRequest == request, !differentBook, !differentLeague else { return }
        var used = Set((existing + entries.compactMap(\.confirmed)).map(\.id))
        for index in entries.indices where entries[index].confirmed == nil {
            let match = entries[index].source.flatMap { SlipScanCatalog.resolve($0, slate: slate, book: book, requiredVendor: existing.first?.book) }
            entries[index].exact = nil
            entries[index].suggestion = nil
            entries[index].duplicate = false
            guard let match else { continue }
            if used.contains(match.leg.id) {
                entries[index].duplicate = true
            } else if match.exactPlayer {
                entries[index].exact = match.leg
                used.insert(match.leg.id)
            } else {
                entries[index].suggestion = match.leg
            }
        }
    }
}
