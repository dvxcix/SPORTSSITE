import Foundation

struct SlipScanText {
    struct Leg: Identifiable {
        let id = UUID()
        let text: String
        let marketText: String
        let matchup: String?
        let side: TrackedPickAPI.Offer.Side?
        let line: Double?
        let price: Int?
    }

    private static let bookNames = ["fanduel", "draftkings", "bet365", "betmgm", "betrivers", "caesars", "fanatics"]

    let text: String
    let book: String?
    let league: String?
    let legs: [Leg]

    init(rows: [String]) {
        let rows = rows.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        text = rows.joined(separator: "\n")
        let all = Self.words(text)
        let tokens = all.split(separator: " ")
        let joined = tokens.joined()
        let books = Self.bookNames.filter {
            joined.contains($0)
        }
        book = books.count == 1 ? books.first : nil
        if tokens.contains("nfl") || all.contains("touchdown") || all.contains("rushing yards")
            || all.contains("receiving yards") || all.contains("passing yards") {
            league = "NFL"
        } else if tokens.contains("nba") || all.contains("rebounds") || all.contains("three pointers") || all.contains("threes") {
            league = "NBA"
        } else if tokens.contains("mlb") || all.contains("strikeouts") || all.contains("home run") {
            league = "MLB"
        } else {
            league = nil
        }

        var occupied = Set<Int>()
        var detected: [Leg] = []
        var matchup: String?
        for index in rows.indices {
            if Self.matchupTeams(in: rows[index]) != nil { matchup = rows[index] }
            guard Self.market(in: rows[index]) != nil else { continue }
            let market = rows[index]
            var first = index
            var last = index
            var context = market
            if index >= 2, !occupied.contains(index - 2), !occupied.contains(index - 1),
               !Self.containsNameLikeWords(market), Self.isBookRow(rows[index - 1]),
               Self.isSelectionContext(rows[index - 2]), Self.containsNameLikeWords(rows[index - 2]) {
                first = index - 2
                context = rows[first...index].joined(separator: " ")
            } else if index > 0, !occupied.contains(index - 1), Self.isSelectionContext(rows[index - 1]),
                      !Self.containsNameLikeWords(market) ||
                        (Self.sideAndLine(in: market).1 == nil && Self.sideAndLine(in: rows[index - 1]).1 != nil) {
                first = index - 1
                context = rows[first] + " " + context
            }
            if index + 1 < rows.count, Self.isSelectionContext(rows[index + 1]) {
                let following = rows[index + 1]
                let needsLine = Self.sideAndLine(in: context).1 == nil
                let hasSelectionDetail = Self.price(in: following) != nil || (needsLine && Self.sideAndLine(in: following).1 != nil)
                if !Self.containsNameLikeWords(context) || (!Self.containsNameLikeWords(following) && hasSelectionDetail) {
                    last = index + 1
                    context += " " + following
                }
            }
            let (side, line) = Self.sideAndLine(in: context)
            let touchdown = ["anytime touchdown", "first touchdown", "first basket", "home runs"]
                .contains(Self.market(in: market) ?? "")
            let leg = Leg(text: rows[first...last].joined(separator: "\n"), marketText: market, matchup: matchup,
                          side: side ?? (touchdown ? .milestone : nil),
                          line: line ?? (touchdown ? 0.5 : nil), price: Self.price(in: context))
            detected.append(leg)
            occupied.formUnion(first...last)
        }
        legs = detected
    }

    static func words(_ text: String) -> String {
        let folded = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
        return folded.split(whereSeparator: { !$0.isLetter && !$0.isNumber }).joined(separator: " ")
    }

    static func market(in text: String) -> String? {
        let value = " " + words(text) + " "
        return markets.first { rule in rule.1.contains { value.contains(" " + $0 + " ") } }?.0
    }

    static func matchupTeams(in text: String) -> (String, String)? {
        guard let match = captures(#"(?i)^([\p{L}][^@$]+?)\s+(?:@|at|vs\.?)\s+([\p{L}].+)$"#, in: text),
              !words(text).contains("payout") else { return nil }
        let teams = match[1...2].map { side in
            words(side).split(separator: " ").prefix { $0.first?.isNumber != true }
                .joined(separator: " ")
        }
        guard teams.allSatisfy({ $0.count >= 2 }) else { return nil }
        return (teams[0], teams[1])
    }

    static func period(in text: String) -> String? {
        let words = " " + words(text) + " "
        let periods = [
            ("1H", ["1st half", "first half", "1h"]), ("2H", ["2nd half", "second half", "2h"]),
            ("1Q", ["1st quarter", "first quarter", "1q"]), ("2Q", ["2nd quarter", "second quarter", "2q"]),
            ("3Q", ["3rd quarter", "third quarter", "3q"]), ("4Q", ["4th quarter", "fourth quarter", "4q"])
        ]
        return periods.first { period in period.1.contains { words.contains(" " + $0 + " ") } }?.0
    }

    private static func isSelectionContext(_ text: String) -> Bool {
        let value = words(text)
        return market(in: text) == nil && matchupTeams(in: text) == nil && !["parlay", "payout", "total odds", "stake", "to win", "wager", "singles",
            "clear all", "bet slip", "betslip", "cash out", "place bet", "same game", "balance", "fanduel",
            "draftkings", "betmgm", "bet365", "betrivers", "caesars", "fanatics",
            "add a leg", "add a pick", "add photo", " at "].contains { value.contains($0) }
    }

    private static func isBookRow(_ text: String) -> Bool {
        let normalized = words(text).replacingOccurrences(of: " ", with: "")
        let amount = price(in: text).map { String(abs($0)) } ?? ""
        return bookNames.contains { normalized == $0 + amount }
    }

    private static func containsNameLikeWords(_ text: String) -> Bool {
        var value = " " + words(text) + " "
        for alias in markets.flatMap(\.1).sorted(by: { $0.count > $1.count }) {
            value = value.replacingOccurrences(of: " " + alias + " ", with: " ")
        }
        let words = value.split(separator: " ").filter { $0.allSatisfy(\.isLetter) }
        return words.filter { !["over", "under", "higher", "lower", "more", "less", "o", "u", "td", "half", "quarter"].contains($0) }.count >= 2
    }

    private static func sideAndLine(in text: String) -> (TrackedPickAPI.Offer.Side?, Double?) {
        if let match = captures(#"(?i)(?<![\p{L}])(over|under|higher|lower|more(?:\s+than)?|less(?:\s+than)?|[ou])\s*(\d{1,4}(?:\.\d+)?)\b"#, in: text) {
            let isOver = ["over", "higher", "more", "o"].contains { match[1].lowercased().hasPrefix($0) }
            return (isOver ? .over : .under, Double(match[2]))
        }
        if let match = captures(#"(?<![\p{L}\d+\-])(\d{1,4}(?:\.\d+)?)\s*\+(?!\d)"#, in: text) {
            return (.milestone, Double(match[1]))
        }
        return (nil, nil)
    }

    private static func price(in text: String) -> Int? {
        let clean = text.replacingOccurrences(of: "−", with: "-").replacingOccurrences(of: "–", with: "-")
        guard let match = captures(#"(?<![\p{L}\d.$+\-])([+\-]\s*\d{3,7})(?![\d.])"#, in: clean),
              let value = Int(match[1].filter { !$0.isWhitespace }), abs(value) >= 100 else { return nil }
        return value
    }

    private static func captures(_ pattern: String, in text: String) -> [String]? {
        guard let expression = try? NSRegularExpression(pattern: pattern),
              let match = expression.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (0..<match.numberOfRanges).map { index in
            Range(match.range(at: index), in: text).map { String(text[$0]) } ?? ""
        }
    }

    private static let markets: [(String, [String])] = [
        ("first touchdown", ["first touchdown scorer", "1st touchdown scorer", "first touchdown", "1st touchdown", "first td", "1st td"]),
        ("passing touchdowns", ["passing touchdowns", "passing tds", "pass touchdowns", "pass tds"]),
        ("anytime touchdown", ["any time touchdown scorer", "anytime touchdown scorer", "anytime touchdown", "any time touchdown", "score a touchdown", "record a touchdown", "anytime td", "touchdown scorer"]),
        ("passing yards", ["passing yards", "pass yards", "passing yds", "pass yds"]),
        ("rushing yards", ["rushing yards", "rush yards", "rushing yds", "rush yds"]),
        ("receiving yards", ["receiving yards", "reception yards", "receiving yds", "recv yards", "rec yards", "rec yds"]),
        ("receptions", ["receptions", "catches"]),
        ("tackles and assists", ["tackles and assists", "tackles assists", "combined tackles"]),
        ("interceptions", ["interceptions thrown", "passing interceptions", "interceptions"]),
        ("sacks", ["sacks"]),
        ("points rebounds assists", ["points rebounds assists", "pts reb ast", "pra"]),
        ("points rebounds", ["points rebounds", "pts reb"]),
        ("points assists", ["points assists", "pts ast"]),
        ("rebounds assists", ["rebounds assists", "reb ast"]),
        ("three pointers", ["three pointers made", "3 pointers made", "three pointers", "3 pointers", "threes made", "threes", "3pm"]),
        ("first basket", ["first basket", "1st basket", "first field goal scorer"]),
        ("double double", ["double double"]),
        ("triple double", ["triple double"]),
        ("points", ["points scored", "player points", "points", "pts"]),
        ("rebounds", ["total rebounds", "rebounds", "reb"]),
        ("assists", ["total assists", "assists", "ast"]),
        ("blocks", ["blocks"]),
        ("steals", ["steals"]),
        ("home runs", ["to hit a home run", "home runs", "home run"]),
        ("strikeouts", ["pitcher strikeouts", "strikeouts"]),
        ("total bases", ["total bases"]),
        ("hits", ["hits"]),
        ("runs batted in", ["runs batted in", "rbis", "rbi"]),
        ("moneyline", ["moneyline", "money line"]),
        ("spread", ["point spread", "spread"])
    ]
}
