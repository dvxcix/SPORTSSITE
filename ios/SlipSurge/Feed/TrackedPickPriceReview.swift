import Foundation

struct TrackedPickPriceReview {
    struct Quote: Identifiable {
        let previous: TrackedPickAPI.Leg
        let currentPrice: Int?

        var id: String { previous.id }
        var requiresReview: Bool { currentPrice != previous.odds }
    }

    let quotes: [Quote]

    var changedQuotes: [Quote] { quotes.filter(\.requiresReview) }
    var hasUnavailable: Bool { quotes.contains { $0.currentPrice == nil } }

    static func isPriceConflict(_ message: String) -> Bool {
        ["selected price changed", "selected NBA price changed", "price or line changed"].contains {
            message.localizedCaseInsensitiveContains($0)
        }
    }

    func acceptedLegs(for legs: [TrackedPickAPI.Leg]) -> [TrackedPickAPI.Leg]? {
        guard legs == quotes.map(\.previous), !hasUnavailable, !changedQuotes.isEmpty else { return nil }
        return quotes.compactMap { quote in quote.currentPrice.map(quote.previous.updatingPrice) }
    }

    static func currentPrice(for leg: TrackedPickAPI.Leg, in slate: TrackedPickAPI.Slate) -> Int? {
        guard slate.sport == leg.sport, slate.date == leg.game_date, slate.paused != true,
              let side = TrackedPickAPI.Offer.Side(rawValue: leg.market_side) else { return nil }
        let prices = slate.games.lazy
            .filter { $0.gamePk == leg.game_pk && $0.gameDate == leg.game_date }
            .flatMap(\.players)
            .filter { $0.playerId == leg.player_id }
            .flatMap(\.markets)
            .filter { $0.propType == leg.prop_key && $0.line == leg.numeric_line }
            .flatMap(\.offers)
            .filter { $0.vendor == leg.book && $0.side == side }
            .map(\.odds)
        let unique = Set(prices)
        guard unique.count == 1, let odds = unique.first, odds <= -100 || odds >= 100 else { return nil }
        return odds
    }
}

extension TrackedPickAPI {
    func reviewPrices(for legs: [Leg]) async throws -> TrackedPickPriceReview {
        guard let sport = legs.first?.sport, legs.allSatisfy({ $0.sport == sport }) else {
            throw URLError(.cannotParseResponse)
        }
        var slates: [String: Slate] = [:]
        for day in Set(legs.map(\.game_date)).sorted() {
            try Task.checkCancellation()
            guard let date = SlateDate.fromKey(day) else { continue }
            slates[day] = try await games(sport: sport, date: date)
        }
        return TrackedPickPriceReview(quotes: legs.map { leg in
            let price = slates[leg.game_date].flatMap { TrackedPickPriceReview.currentPrice(for: leg, in: $0) }
            return .init(previous: leg, currentPrice: price)
        })
    }
}
