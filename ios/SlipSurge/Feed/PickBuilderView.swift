import SwiftUI

struct PickBuilderView: View {
    struct Review {
        let source: SlipScanText.Leg?
        let suggestion: TrackedPickAPI.Leg?
        let date: Date?
        let book: String
    }

    let api: TrackedPickAPI
    let existing: [TrackedPickAPI.Leg]
    let preferredSport: String
    var allowMLB = false
    var review: Review? = nil
    let onAdd: (TrackedPickAPI.Leg) -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(\.slipPalette) private var slipPalette
    @State private var selectedSport: String?
    @State private var date: Date?
    @State private var showDate = false
    @State private var slate: TrackedPickAPI.Slate?
    @State private var error: (any Error)?
    @State private var revision = 0
    @State private var gameID = ""
    @State private var playerID = ""
    @State private var marketID = ""
    @State private var side = TrackedPickAPI.Offer.Side.over
    @State private var book = ""
    @State private var watchlistID = UUID()
    @State private var lastSaved: String?
    @State private var saving = false
    @State private var notice: String?
    @State private var appliedSuggestion = false

    private struct Request: Hashable { let sport: String; let date: Date?; let revision: Int }
    private var leagues: [String] { allowMLB ? ["NFL", "NBA", "MLB"] : ["NFL", "NBA"] }
    private var sport: String { existing.first?.sport ?? selectedSport ?? (leagues.contains(preferredSport) ? preferredSport : "NFL") }
    private var request: Request { .init(sport: sport, date: date ?? review?.date, revision: revision) }
    private var game: TrackedPickAPI.Game? { slate?.games.first { $0.id == gameID } }
    private var player: TrackedPickAPI.Player? { game?.players.first { $0.id == playerID } }
    private var market: TrackedPickAPI.Market? { player?.markets.first { $0.id == marketID } }
    private var sides: [TrackedPickAPI.Offer.Side] {
        TrackedPickAPI.Offer.Side.allCases.filter { side in
            market?.offers.contains { offer in offer.side == side && accepts(offer) } == true
        }
    }
    private var offers: [TrackedPickAPI.Offer] {
        (market?.offers ?? []).filter { $0.side == side && accepts($0) }
    }
    private var activeLeg: TrackedPickAPI.Leg? {
        guard let game, let player, let market, let offer = offers.first(where: { $0.vendor == book }) else { return nil }
        let leg = TrackedPickAPI.Leg(sport: sport, game: game, player: player, market: market, offer: offer)
        return existing.contains(where: { $0.id == leg.id }) ? nil : leg
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let source = review?.source {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("From screenshot").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                            Text(verbatim: source.text).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                            if let matchup = source.matchup {
                                Text(verbatim: matchup).font(.caption).foregroundStyle(.secondary)
                            }
                            if let price = source.price {
                                Text("Screenshot price \(ResearchFormat.price(price))").font(.caption.monospacedDigit())
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(slipPalette.surface, in: .rect(cornerRadius: 12))
                    }
                    HStack(spacing: 8) {
                        ResearchArtworkPicker(title: "League", options: leagues.map {
                            .init(id: $0, title: $0, url: LeagueArtwork.logo($0), icon: "sportscourt")
                        }, selection: Binding(get: { sport }, set: { selectedSport = $0 }))
                            .disabled(!existing.isEmpty || review != nil)
                        Button(dateLabel, slipSymbol: "calendar") { showDate = true }
                            .buttonStyle(.bordered).controlSize(.large)
                            .disabled(review != nil)
                    }
                    if slate?.paused == true {
                        SlipEmptyState("MLB picks are paused", slipSymbol: "baseball",
                            description: Text("Tracked MLB picks reopen when the site resumes baseball posting."))
                    } else if let slate {
                        slateContents(slate)
                    } else if let response = error as? SlipSurgeHTTP.Status, response.code == 403 {
                        SlipEmptyState("Access required", slipSymbol: "lock", description: Text(sport == "NBA"
                            ? "The Court is available with Ultimate access." : "This league is unavailable for this account."))
                    } else {
                        ResearchToolMessage(title: "Pick markets couldn’t load", error: error) { revision += 1 }
                    }
                    if let notice { Text(notice).font(.footnote).foregroundStyle(.secondary) }
                }
                .padding(16)
            }
            .navigationTitle(review == nil ? "Add a pick" : "Review leg")
            .navigationBarTitleDisplayMode(.inline)
            .background(slipPalette.background)
            .foregroundStyle(slipPalette.text)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.slipNativeIcon("xmark").labelStyle(.iconOnly) }
            }
            .sheet(isPresented: $showDate) {
                DatePicker("Slate date", selection: Binding(get: { date ?? slate.flatMap { SlateDate.fromKey($0.date) } ?? .now },
                    set: { date = $0; showDate = false }), displayedComponents: .date)
                    .datePickerStyle(.graphical).environment(\.timeZone, SlateDate.zone)
                    .padding(16).presentationDetents([.medium])
            }
            .task(id: request) { await load(request) }
            .refreshable { await load(request) }
            .onChange(of: activeLeg?.id) { _, _ in watchlistID = UUID(); notice = nil }
        }
    }

    private var dateLabel: String {
        (request.date ?? slate.flatMap { SlateDate.fromKey($0.date) }).map { SlateDate.label($0) } ?? "Slate date"
    }

    @ViewBuilder
    private func slateContents(_ slate: TrackedPickAPI.Slate) -> some View {
        let games = slate.games.filter { !$0.players.isEmpty }
        if games.isEmpty {
            SlipEmptyState("No open markets on this slate", slipSymbol: "sportscourt",
                description: Text("Choose a date with a pregame matchup and sportsbook prices."))
        } else {
            ResearchArtworkPicker(title: "Matchup", options: games.map { .init(id: $0.id, title: "\($0.awayAbbr) at \($0.homeAbbr)",
                url: $0.awayLogo, secondaryLogo: $0.homeLogo, icon: "shield") },
                selection: Binding(get: { gameID }, set: { value in
                    guard value != gameID else { return }
                    gameID = value
                    playerID = ""
                    marketID = ""
                }))
            if let game {
                let players = game.players.filter { player in
                    player.markets.contains { $0.offers.contains(where: accepts) }
                }
                ResearchArtworkPicker(title: "Player", options: players.map(playerOption),
                    selection: Binding(get: { playerID }, set: { value in
                        guard value != playerID else { return }
                        playerID = value
                        marketID = ""
                    }))
            }
            if let player {
                let options = player.markets.filter { $0.offers.contains(where: accepts) }
                ResearchArtworkPicker(title: "Market", options: options.map { option in
                    .init(id: option.id, title: option.line.map { "\(option.label) · \($0.formatted())" } ?? option.label, icon: "chart.bar")
                }, selection: Binding(get: { marketID }, set: selectMarket))
            }
            if market != nil {
                if sides.count > 1 {
                    Picker("Line side", selection: Binding(get: { side }, set: selectSide)) {
                        ForEach(sides, id: \.self) { Text($0.label).tag($0) }
                    }.pickerStyle(.segmented)
                }
                ResearchArtworkPicker(title: "Sportsbook", options: Set(offers.map(\.vendor)).sorted().map { vendor in
                    let normalized = Sportsbook.normalized(vendor)
                    let price = offers.first { $0.vendor == vendor }?.odds
                    return .init(id: vendor, title: "\(Sportsbook.name(normalized)) · \(ResearchFormat.price(price))",
                        asset: Sportsbook.artwork(normalized), icon: "chart.bar")
                }, selection: $book)
            }
            if let activeLeg {
                VStack(alignment: .leading, spacing: 9) {
                    if review != nil {
                        Text(activeLeg.displayLine)
                            .font(.subheadline.weight(.semibold))
                            .accessibilityIdentifier("pick-review-line")
                    }
                    if let sourcePrice = review?.source?.price, sourcePrice != activeLeg.odds {
                        Label("Current price \(ResearchFormat.price(activeLeg.odds))", slipSymbol: "arrow.trianglehead.clockwise")
                            .font(.subheadline.weight(.semibold))
                    }
                    Button(review == nil ? "Add \(activeLeg.player_name) pick" : "Confirm leg", slipSymbol: "plus.circle.fill") {
                        onAdd(activeLeg)
                        dismiss()
                    }
                    .buttonStyle(.borderedProminent).slipFilledControlIcon().controlSize(.large)
                    if review == nil {
                        Button(lastSaved == activeLeg.id ? "Saved to Watchlist" : "Save to Watchlist", slipSymbol: lastSaved == activeLeg.id ? "star.fill" : "star") {
                            Task { await watch(activeLeg) }
                        }
                        .buttonStyle(.bordered).disabled(saving || lastSaved == activeLeg.id)
                    }
                }
            }
        }
    }

    private func accepts(_ offer: TrackedPickAPI.Offer) -> Bool {
        if let first = existing.first { return first.book == offer.vendor }
        if let book = review?.book, !book.isEmpty { return book == Sportsbook.normalized(offer.vendor) }
        return true
    }

    private func selectMarket(_ value: String) {
        guard value != marketID, let nextMarket = player?.markets.first(where: { $0.id == value }) else { return }
        let available = nextMarket.offers.filter(accepts)
        let marketSides = TrackedPickAPI.Offer.Side.allCases.filter { candidate in
            available.contains { $0.side == candidate }
        }
        let nextSide = marketSides.contains(.over) ? .over : (marketSides.first ?? .milestone)
        marketID = value
        side = nextSide
        book = available.first { $0.side == nextSide }?.vendor ?? ""
    }

    private func selectSide(_ value: TrackedPickAPI.Offer.Side) {
        side = value
        book = market?.offers.first { $0.side == value && accepts($0) }?.vendor ?? ""
    }

    private func playerOption(_ player: TrackedPickAPI.Player) -> ResearchArtworkPicker.Option {
        let url = player.headshotUrl.flatMap { FeedPostCard.allowedMedia($0) ? $0 : nil }
        let colors = (player.colors ?? []).compactMap { Color(hex: $0) }
        return .init(id: player.id, title: [player.name, player.team, player.position].compactMap { $0 }.joined(separator: " · "),
            url: url ?? player.teamLogo, playerTeamLogo: url == nil ? nil : player.teamLogo, playerColors: colors, icon: "person.fill")
    }

    private func load(_ selection: Request) async {
        slate = nil
        error = nil
        gameID = ""
        playerID = ""
        marketID = ""
        do {
            let value = try await api.games(sport: selection.sport, date: selection.date)
            guard !Task.isCancelled, request == selection else { return }
            slate = value
            if !appliedSuggestion, let suggestion = review?.suggestion,
               let game = value.games.first(where: { $0.id == suggestion.game_pk }),
               let player = game.players.first(where: { $0.id == suggestion.player_id }),
               let side = TrackedPickAPI.Offer.Side(rawValue: suggestion.market_side),
               let market = player.markets.first(where: {
                   $0.propType == suggestion.prop_key && $0.line == suggestion.numeric_line &&
                       $0.offers.contains { $0.side == side && $0.vendor == suggestion.book && accepts($0) }
               }) {
                appliedSuggestion = true
                gameID = game.id
                playerID = player.id
                marketID = market.id
                self.side = side
                book = suggestion.book
            }
        } catch {
            if !Task.isCancelled, request == selection { self.error = error }
        }
    }

    private func watch(_ leg: TrackedPickAPI.Leg) async {
        guard !saving else { return }
        saving = true
        defer { saving = false }
        let id = watchlistID
        do {
            let library = ResearchLibraryAPI(account: api.account, userID: api.userID)
            try await library.mutate(.init(kind: "watchlist-save", id: id.uuidString.lowercased(), market: leg))
            lastSaved = leg.id
        } catch let response as SlipSurgeHTTP.Status where (400...429).contains(response.code) {
            struct Failure: Decodable { let error: String? }
            notice = (try? JSONDecoder().decode(Failure.self, from: response.data))?.error ?? "The market couldn’t be saved."
        } catch { notice = "The market couldn’t be confirmed. Retry to keep from saving it twice." }
    }
}
