import SwiftUI

enum SlipGlyph: String {
    case feed = "ss-icon-feed"
    case research = "ss-icon-research"
    case community = "ss-icon-community"
    case inbox = "ss-icon-inbox"
    case you = "ss-icon-you"
    case oddsBoard = "ss-icon-odds-board"
    case mismatch = "ss-icon-mismatch"
    case cheatsheets = "ss-icon-cheatsheets"
    case slateEdge = "ss-icon-slate-edge"
    case compareBooks = "ss-icon-compare-books"
    case firstBasket = "ss-icon-first-basket"
    case marketStory = "ss-icon-market-story"

    static func image(_ name: String, filled: Bool = false) -> Image {
        guard let glyph = Self(rawValue: name) else { return Image(systemName: name) }
        return Image(filled ? "\(glyph.rawValue)-filled" : glyph.rawValue).renderingMode(.template)
    }

    static func view(_ name: String, size: CGFloat) -> SlipGlyphView {
        SlipGlyphView(name: name, size: size)
    }
}

extension Label where Title == Text, Icon == SlipGlyphView {
    init(_ title: String, glyph: String, filled: Bool = false) {
        self.init(title: { Text(title) }, icon: { SlipGlyphView(name: glyph, filled: filled) })
    }
}

struct SlipGlyphView: View {
    let name: String
    var size: CGFloat? = nil
    var filled = false
    @Environment(\.slipPalette) private var palette
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.slipFilledControlIcon) private var usesControlForeground
    @ScaledMetric(relativeTo: .body) private var labelSize = 17.0

    var body: some View {
        let extent = size ?? labelSize
        let image = SlipGlyph.image(name, filled: filled)
        Group {
            if palette == .color, !usesControlForeground, let artwork = Self.artwork[name] {
                Text(artwork).font(.system(size: extent * 0.93)).fixedSize()
            } else if palette == .color, !usesControlForeground, SlipGlyph(rawValue: name) == nil {
                if size != nil { SlipSymbol(name).resizable().scaledToFit() }
                else { SlipSymbol(name) }
            } else if size != nil {
                image.resizable().scaledToFit().symbolRenderingMode(.monochrome)
            } else {
                image.symbolRenderingMode(.monochrome)
            }
        }
        .frame(width: size, height: size)
        .opacity(palette == .color && !isEnabled ? 0.62 : 1)
        .accessibilityHidden(true)
    }

    private static let artwork: [String: String] = [
        SlipGlyph.feed.rawValue: "📰",
        SlipGlyph.research.rawValue: "📊",
        SlipGlyph.community.rawValue: "👥",
        SlipGlyph.inbox.rawValue: "📬",
        SlipGlyph.you.rawValue: "👤",
        SlipGlyph.oddsBoard.rawValue: "📋",
        SlipGlyph.mismatch.rawValue: "🎯",
        SlipGlyph.cheatsheets.rawValue: "📝",
        SlipGlyph.slateEdge.rawValue: "🧭",
        SlipGlyph.compareBooks.rawValue: "⚖️",
        SlipGlyph.firstBasket.rawValue: "🏀",
        SlipGlyph.marketStory.rawValue: "📈",
        "football": "🏈", "basketball": "🏀", "baseball": "⚾️", "sportscourt": "🏟️",
        "bell": "🔔", "bubble.left.and.bubble.right": "💬", "bubble.left": "💬", "text.bubble": "💬",
        "storefront": "🏪", "storefront.fill": "🏪", "square.grid.2x2": "🗂️", "list.clipboard": "📋",
        "person.badge.checkmark": "🤝", "person.crop.circle.badge.plus": "🌱", "person.2": "👥", "person.2.fill": "👥",
        "calendar": "📅", "tray": "📥", "square.and.pencil": "📝", "safari": "🧭",
        "suitcase": "💼", "bookmark": "🔖", "trophy": "🏆", "ticket": "🎟️", "photo": "🖼️",
        "photo.on.rectangle": "🖼️", "play.rectangle": "🎞️", "face.smiling": "🙂", "number": "#️⃣",
        "megaphone": "📣", "dot.radiowaves.left.and.right": "📡", "star.fill": "⭐️", "pin.fill": "📌",
        "person.text.rectangle": "🪪", "clock.arrow.circlepath": "🕒", "paintpalette": "🎨", "paintpalette.fill": "🎨",
        "sun.max": "☀️", "moon": "🌙", "person.crop.circle.badge.checkmark": "🪪", "lock": "🔒",
        "gearshape": "⚙️", "gearshape.fill": "⚙️", "lock.fill": "🔒", "mappin": "📍",
        "person.badge.plus": "👋", "heart": "❤️", "cross.case.fill": "🩹", "chart.line.uptrend.xyaxis": "📈",
        "arrow.left.arrow.right": "🔁", "arrow.2.squarepath": "🔁", "at": "📣", "checkmark.seal": "✅",
        "hand.raised.fill": "✋", "person.crop.square": "🪪", "chart.bar.xaxis": "📊",
        "magnifyingglass": "🔍", "whistle": "📣", "camera": "📷", "paperplane.fill": "✉️",
        "trash": "🗑️", "briefcase": "💼", "banknote": "💵", "creditcard": "💳", "wallet.bifold": "👛",
        "gift": "🎁", "crown": "👑", "medal": "🏅", "flame.fill": "🔥", "bolt.fill": "⚡️",
        "book.closed": "📕", "folder": "📁", "archivebox": "🗃️", "shippingbox": "📦", "pencil": "✏️",
        "doc.text": "📄", "newspaper": "📰", "party.popper": "🎉", "bell.badge": "🔔", "calendar.badge.clock": "🗓️"
    ]
}
