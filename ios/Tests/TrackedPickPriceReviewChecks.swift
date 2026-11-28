import Foundation

// Compile with TrackedPickAPI.swift, TrackedPickPriceReview.swift and SlateDate.swift.
@main
struct TrackedPickPriceReviewChecks {
    static func main() {
        let original = market([offer("fanduel", .milestone, 450)])
        let oldLeg = TrackedPickAPI.Leg(sport: "NFL", game: game([original]),
            player: player([original]), market: original, offer: original.offers[0])
        let wrongSide = offer("fanduel", .under, 900)
        let wrongBook = offer("draftkings", .milestone, 375)
        let current = market([wrongSide, wrongBook, offer("fanduel", .milestone, 430)])
        let comparable = slate([game([current])])

        precondition(TrackedPickPriceReview.isPriceConflict("A player's selected price changed."))
        precondition(TrackedPickPriceReview.isPriceConflict("A player's selected NBA price changed."))
        precondition(TrackedPickPriceReview.isPriceConflict("That MLB price or line changed."))
        precondition(!TrackedPickPriceReview.isPriceConflict("This draft has already been used"))
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: comparable) == 430)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([market([wrongSide, wrongBook])])])) == nil)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([current], id: "other")])) == nil)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([current], playerID: "other")])) == nil)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([market(current.offers, line: 2)])])) == nil)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([current])], date: "2026-11-30")) == nil)
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([current])], paused: true)) == nil)
        let ambiguous = market([offer("fanduel", .milestone, 430), offer("fanduel", .milestone, 440)])
        precondition(TrackedPickPriceReview.currentPrice(for: oldLeg, in: slate([game([ambiguous])])) == nil)

        let review = TrackedPickPriceReview(quotes: [.init(previous: oldLeg, currentPrice: 430)])
        let updatedLeg = review.acceptedLegs(for: [oldLeg])?.first
        precondition(updatedLeg?.odds == 430 && oldLeg.odds == 450)
        precondition(updatedLeg?.id == oldLeg.id && updatedLeg?.displayLine == oldLeg.displayLine)
        precondition(review.acceptedLegs(for: [oldLeg.updatingPrice(440)]) == nil)
        let unavailable = TrackedPickPriceReview(quotes: [.init(previous: oldLeg, currentPrice: nil)])
        precondition(unavailable.hasUnavailable && unavailable.acceptedLegs(for: [oldLeg]) == nil)
        print("Tracked pick price review checks passed")
    }

    private static func offer(_ vendor: String, _ side: TrackedPickAPI.Offer.Side, _ odds: Int) -> TrackedPickAPI.Offer {
        .init(vendor: vendor, side: side, odds: odds)
    }

    private static func market(_ offers: [TrackedPickAPI.Offer], line: Double = 0.5) -> TrackedPickAPI.Market {
        .init(key: "touchdowns", propType: "touchdowns", label: "Anytime touchdown", line: line, offers: offers)
    }

    private static func player(_ markets: [TrackedPickAPI.Market], id: String = "player") -> TrackedPickAPI.Player {
        .init(playerId: id, mlbId: nil, name: "QA Player", team: "CIN", position: nil,
              headshotUrl: nil, teamLogo: nil, colors: nil, markets: markets)
    }

    private static func game(_ markets: [TrackedPickAPI.Market], id: String = "game",
                             playerID: String = "player") -> TrackedPickAPI.Game {
        .init(gameKey: id, gamePk: id, gameDate: "2026-11-29", gameTime: nil, awayAbbr: "NO", homeAbbr: "CIN",
              awayTeam: "New Orleans Saints", homeTeam: "Cincinnati Bengals", awayLogo: nil, homeLogo: nil,
              status: "Preview", players: [player(markets, id: playerID)])
    }

    private static func slate(_ games: [TrackedPickAPI.Game], date: String = "2026-11-29",
                              paused: Bool = false) -> TrackedPickAPI.Slate {
        .init(date: date, sport: "NFL", games: games, paused: paused)
    }
}

// The standalone checks use the native data models without creating an account or sending a request.
struct AccountStore {
    var memberID: UUID? { fatalError("No account in these checks") }
    func accessToken(for id: UUID) async throws -> String { fatalError("No account in these checks") }
}

enum SlipSurgeHTTP {
    static let site = "www.slipsurge.com"
    static func memberData(_ path: String, query: [URLQueryItem], account: AccountStore, userID: UUID) async throws -> Data {
        fatalError("No requests in these checks")
    }
    static func request(host: String, path: String, timeout: TimeInterval) throws -> URLRequest {
        fatalError("No requests in these checks")
    }
    static func send(_ request: URLRequest) async throws -> Data { fatalError("No requests in these checks") }
}
