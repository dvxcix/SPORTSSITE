import SwiftUI

struct SlipSymbol: View {
    let name: String
    private var scalesToFrame = false
    @Environment(\.slipPalette) private var palette
    @Environment(\.slipFilledControlIcon) private var usesControlForeground

    init(_ name: String) {
        self.name = name
    }

    // Preserve the original sizing of symbol views that fill an artwork slot.
    func resizable() -> Self {
        var symbol = self
        symbol.scalesToFrame = true
        return symbol
    }

    var body: some View {
        let image = Image(systemName: name)
        let sized = scalesToFrame ? image.resizable() : image
        if usesControlForeground {
            sized.symbolRenderingMode(.monochrome)
        } else if palette == .color {
            let paint = SlipSymbolPaint.paint(for: name)
            sized.symbolRenderingMode(.palette)
                .foregroundStyle(paint.main, paint.detail, paint.detail.opacity(0.7))
        } else {
            sized
        }
    }
}

private struct SlipSymbolPaint {
    let main: Color
    let detail: Color

    private init(_ main: UInt32, _ detail: UInt32) {
        self.main = Color(rgb: main)
        self.detail = Color(rgb: detail)
    }

    private static let steel = Self(0xCFD9E3, 0x8298AA)
    private static let paper = Self(0xF0DBC1, 0xBB925D)
    private static let brass = Self(0xFFDA8B, 0xB98742)
    private static let coral = Self(0xFF9D9F, 0xD5566D)
    private static let blue = Self(0x9ED0FF, 0x518ECB)
    private static let violet = Self(0xD7B9FA, 0x9477C4)
    private static let green = Self(0xA9E2B6, 0x579572)
    private static let orange = Self(0xFFB37B, 0xBE6E4D)
    private static let leather = Self(0xDC9E75, 0xEAD2B4)
    private static let ball = Self(0xF2E8DD, 0xE57D82)
    private static let aqua = Self(0x8EDBCF, 0x4B9F9C)

    private static let objects: [(prefixes: [String], paint: Self)] = [
        (["football"], leather),
        (["basketball", "flame"], orange),
        (["baseball"], ball),
        (["sportscourt", "soccerball", "figure", "field"], green),
        (["heart", "suit.heart", "hand.thumbsdown", "hand.raised.slash", "trash", "flag", "pin",
          "mappin", "stop", "nosign", "person.badge.minus", "person.crop.circle.badge.xmark",
          "xmark.circle"], coral),
        (["medal", "trophy", "rosette", "star", "crown", "bell", "key", "lock", "exclamationmark",
          "bolt", "sun", "lightbulb", "ticket", "pause", "face.smiling", "wand"], brass),
        (["photo", "camera", "film", "video", "play", "music", "microphone", "paint", "cube",
          "sparkles", "swatch", "wand.and", "gift", "shippingbox"], violet),
        (["doc", "note", "list.clipboard", "pencil", "square.and.pencil", "book", "bookmark",
          "newspaper", "text.document", "text.below.photo", "tray", "archivebox", "folder",
          "calendar", "envelope", "briefcase", "suitcase", "tag", "receipt"], paper),
        (["checkmark.circle", "checkmark.shield", "checkmark.square", "plus.circle", "wallet",
          "dollarsign", "creditcard", "banknote", "cart", "storefront", "bag", "leaf", "tree",
          "chart.line.uptrend", "hand.thumbsup", "hand.raised"], green),
        (["bubble", "text.bubble", "person", "at", "link", "checkmark.seal", "globe", "network",
          "wifi", "paperplane", "icloud", "square.and.arrow.up", "square.and.arrow.down", "info",
          "magnifyingglass", "safari", "location", "map", "moon", "questionmark"], blue),
        (["chart", "waveform", "gauge", "slider", "switch", "tablecells", "scope", "target",
          "dial", "antenna", "dot.radiowaves", "eye", "binoculars", "battery", "laptop", "ipad",
          "iphone", "display", "rectangle.split", "rectangle.on.rectangle", "square.grid", "number"], aqua),
    ]

    private static let byName = Dictionary(uniqueKeysWithValues: objects.flatMap { group in
        group.prefixes.map { ($0, group.paint) }
    })

    static func paint(for symbol: String) -> Self {
        var name = symbol[...]
        while true {
            if let color = byName[String(name)] { return color }
            guard let component = name.lastIndex(of: ".") else { return steel }
            name = name[..<component]
        }
    }
}

private struct SlipNativeActionTint: ViewModifier {
    let symbol: String
    @Environment(\.slipPalette) private var palette

    func body(content: Content) -> some View {
        if palette == .color {
            content.tint(SlipSymbolPaint.paint(for: symbol).main)
        } else {
            content
        }
    }
}

extension View {
    /// Bars and system pop-ups keep their native image, role and layout.
    func slipNativeIcon(_ symbol: String) -> some View {
        modifier(SlipNativeActionTint(symbol: symbol))
    }

    func slipFilledControlIcon() -> some View {
        environment(\.slipFilledControlIcon, true)
    }
}

extension EnvironmentValues {
    @Entry var slipFilledControlIcon = false
}
