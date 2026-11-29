enum SlipScanCatalog {
    struct Match {
        let leg: TrackedPickAPI.Leg
        let exactPlayer: Bool
    }

    static func match(_ scan: SlipScanText.Leg, slate: TrackedPickAPI.Slate, book: String) -> TrackedPickAPI.Leg? {
        resolve(scan, slate: slate, book: book)?.leg
    }

    static func resolve(_ scan: SlipScanText.Leg, slate: TrackedPickAPI.Slate, book: String,
                        requiredVendor: String? = nil) -> Match? {
        guard slate.paused != true, !slate.games.isEmpty, !book.isEmpty, let family = SlipScanText.market(in: scan.marketText),
              let side = scan.side, let line = scan.line else { return nil }
        let words = SlipScanText.words(scan.text).split(separator: " ")
        let period = SlipScanText.period(in: scan.text)
        var candidates: [String: (rank: Int, leg: TrackedPickAPI.Leg)] = [:]
        for game in slate.games where matchesMatchup(scan.matchup, game: game) {
            for player in game.players {
                let rank = nameRank(SlipScanText.words(player.name).split(separator: " "), in: words)
                guard rank > 0 else { continue }
                for market in player.markets where market.line == line
                    && SlipScanText.market(in: market.label) == family && SlipScanText.period(in: market.label) == period {
                    for offer in market.offers where Sportsbook.normalized(offer.vendor) == book && offer.side == side
                        && (requiredVendor == nil || offer.vendor == requiredVendor) {
                        let leg = TrackedPickAPI.Leg(sport: slate.sport, game: game, player: player, market: market, offer: offer)
                        if let previous = candidates[leg.id], previous.leg.odds != leg.odds {
                            return nil
                        }
                        candidates[leg.id] = (rank, leg)
                    }
                }
            }
        }
        guard let best = candidates.values.map(\.rank).max() else { return nil }
        let matches = candidates.values.filter { $0.rank == best }
        guard matches.count == 1, let match = matches.first else { return nil }
        return .init(leg: match.leg, exactPlayer: match.rank == 3)
    }

    private static func matchesMatchup(_ text: String?, game: TrackedPickAPI.Game) -> Bool {
        guard let text, let teams = SlipScanText.matchupTeams(in: text) else { return true }
        func matches(_ fragment: String, fullName: String, abbreviation: String) -> Bool {
            let team = SlipScanText.words(fullName)
            let code = SlipScanText.words(abbreviation)
            if fragment.hasPrefix(code + " "),
               team.hasSuffix(" " + fragment.dropFirst(code.count + 1)) { return true }
            return fragment == team || fragment == code || fragment.hasSuffix(" " + team)
                || (fragment.count >= 6 && team.hasPrefix(fragment))
        }
        return matches(teams.0, fullName: game.awayTeam, abbreviation: game.awayAbbr)
            && matches(teams.1, fullName: game.homeTeam, abbreviation: game.homeAbbr)
    }

    private static func nameRank(_ name: [Substring], in words: [Substring]) -> Int {
        guard name.count >= 2 else { return 0 }
        var fuzzyMatch = false
        if words.count >= name.count {
            for index in 0...(words.count - name.count) {
                let pair = Array(zip(name, words[index..<(index + name.count)]))
                if pair.allSatisfy({ $0.0 == $0.1 }) { return 3 }
                let differences = pair.filter { $0.0 != $0.1 }
                if differences.count == 1, let difference = differences.first,
                   difference.0.count >= 4, isSingleEdit(difference.0, difference.1) { fuzzyMatch = true }
            }
        }
        if fuzzyMatch { return 2 }
        let surname = name.dropFirst()
        for index in words.indices where words[index].count == 1 && words[index].first == name.first?.first {
            if words.dropFirst(index + 1).starts(with: surname) { return 1 }
        }
        return 0
    }

    private static func isSingleEdit(_ left: Substring, _ right: Substring) -> Bool {
        guard abs(left.count - right.count) <= 1 else { return false }
        if left.count == right.count {
            return zip(left, right).filter { $0.0 != $0.1 }.count == 1
        }
        let longer = Array(left.count > right.count ? left : right)
        let shorter = Array(left.count > right.count ? right : left)
        let mismatch = zip(longer, shorter).prefix { $0.0 == $0.1 }.count
        return longer.dropFirst(mismatch + 1).elementsEqual(shorter.dropFirst(mismatch))
    }
}
