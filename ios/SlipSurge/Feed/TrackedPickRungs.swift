import Foundation

struct TrackedPickRungs {
    let lower: TrackedPickAPI.Leg?
    let higher: TrackedPickAPI.Leg?

    init(for leg: TrackedPickAPI.Leg, in slate: TrackedPickAPI.Slate?, excluding selected: [TrackedPickAPI.Leg]) {
        guard let slate, slate.sport == leg.sport, slate.date == leg.game_date, slate.paused != true,
              leg.market_side == TrackedPickAPI.Offer.Side.milestone.rawValue, let line = leg.numeric_line,
              let game = slate.games.first(where: { $0.gamePk == leg.game_pk && $0.gameDate == leg.game_date }),
              let player = game.players.first(where: { $0.playerId == leg.player_id }) else {
            lower = nil
            higher = nil
            return
        }

        let offers = player.markets.flatMap { market -> [TrackedPickAPI.Leg] in
            guard market.propType == leg.prop_key, market.label == leg.prop_label, market.line != nil else { return [] }
            return market.offers.filter { $0.vendor == leg.book && $0.side == .milestone }.map {
                .init(sport: leg.sport, game: game, player: player, market: market, offer: $0)
            }
        }
        let rungs = Dictionary(grouping: offers) { $0.numeric_line ?? line }
        let previous = rungs.keys.filter { $0 < line }.max()
        let next = rungs.keys.filter { $0 > line }.min()

        func selection(at threshold: Double?) -> TrackedPickAPI.Leg? {
            guard let threshold, let quotes = rungs[threshold], let candidate = quotes.first,
                  quotes.allSatisfy({ $0 == candidate }), !selected.contains(where: { $0.id == candidate.id }) else { return nil }
            return candidate
        }

        lower = selection(at: previous)
        higher = selection(at: next)
    }
}
