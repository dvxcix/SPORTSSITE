import SwiftUI

enum Sportsbook {
    static let common = ["fanduel", "draftkings", "bet365", "betmgm", "betrivers", "caesars", "fanatics"]

    private static let slipPalettes: [String: [String]] = {
        guard let url = Bundle.main.url(forResource: "SportsbookSlipPalettes", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: [String]].self, from: data)) ?? [:]
    }()

    static func slipPalette(_ vendor: String?) -> (primary: Color, secondary: Color)? {
        guard let vendor, let palette = slipPalettes[normalized(vendor)], palette.count == 2,
              let primary = Color(hex: palette[0]), let secondary = Color(hex: palette[1]) else { return nil }
        return (primary, secondary)
    }

    static func normalized(_ vendor: String) -> String {
        let name = vendor.lowercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        switch name {
        case "fd": return "fanduel"
        case "dk": return "draftkings"
        case "mgm": return "betmgm"
        case "cz", "williamhill", "williamhillus": return "caesars"
        case "fan": return "fanatics"
        case "br": return "betrivers"
        case "ballys", "bally": return "ballybet"
        case "parx": return "betparx"
        case "kal": return "kalshi"
        case "poly", "pm": return "polymarket"
        default: return name
        }
    }

    static func name(_ key: String) -> String {
        switch key {
        case "fanduel": "FanDuel"
        case "draftkings": "DraftKings"
        case "bet365": "bet365"
        case "betmgm": "BetMGM"
        case "betrivers": "BetRivers"
        case "betparx": "betPARX"
        case "ballybet": "Bally Bet"
        case "betway": "Betway"
        case "espnbet": "ESPN BET"
        default: key.replacingOccurrences(of: "_", with: " ").capitalized
        }
    }

    static func artwork(_ key: String) -> String? {
        switch key {
        case "ballybet", "betmgm", "betparx", "betrivers", "betway", "caesars",
             "draftkings", "fanduel", "fanatics", "kalshi", "pinnacle", "polymarket": "book-\(key)"
        default: nil
        }
    }

    static func isKnown(_ key: String) -> Bool {
        artwork(normalized(key)) != nil
    }
}

struct SportsbookPicker: View {
    let books: [String]
    @Binding var selection: String

    var body: some View {
        ResearchArtworkPicker(title: "Sportsbook", options: books.map(ResearchArtworkPicker.Option.sportsbook), selection: $selection)
    }
}
