import SwiftUI

extension Label where Title == Text, Icon == SlipGlyphView {
    init(_ title: LocalizedStringKey, slipSymbol: String) {
        self.init { Text(title) } icon: { SlipGlyphView(name: slipSymbol) }
    }

    init<S: StringProtocol>(_ title: S, slipSymbol: String) {
        self.init { Text(title) } icon: { SlipGlyphView(name: slipSymbol) }
    }
}

extension Button where Label == SwiftUI.Label<Text, SlipGlyphView> {
    init(_ title: LocalizedStringKey, slipSymbol: String, role: ButtonRole? = nil, action: @escaping () -> Void) {
        self.init(role: role, action: action) { SwiftUI.Label(title, slipSymbol: slipSymbol) }
    }

    init<S: StringProtocol>(_ title: S, slipSymbol: String, role: ButtonRole? = nil, action: @escaping () -> Void) {
        self.init(role: role, action: action) { SwiftUI.Label(title, slipSymbol: slipSymbol) }
    }
}

extension Menu where Label == SwiftUI.Label<Text, SlipGlyphView> {
    init(_ title: LocalizedStringKey, slipSymbol: String, @ViewBuilder content: () -> Content) {
        self.init(content: content) { SwiftUI.Label(title, slipSymbol: slipSymbol) }
    }

    init<S: StringProtocol>(_ title: S, slipSymbol: String, @ViewBuilder content: () -> Content) {
        self.init(content: content) { SwiftUI.Label(title, slipSymbol: slipSymbol) }
    }
}

extension Toggle where Label == SwiftUI.Label<Text, SlipGlyphView> {
    init(_ title: LocalizedStringKey, slipSymbol: String, isOn: Binding<Bool>) {
        self.init(isOn: isOn) { SwiftUI.Label(title, slipSymbol: slipSymbol) }
    }
}

struct SlipEmptyState: View {
    private let title: Text
    private let symbol: String
    private let detail: Text?

    init(_ title: LocalizedStringKey, slipSymbol: String, description: Text? = nil) {
        self.title = Text(title)
        self.symbol = slipSymbol
        self.detail = description
    }

    init<S: StringProtocol>(_ title: S, slipSymbol: String, description: Text? = nil) {
        self.title = Text(title)
        self.symbol = slipSymbol
        self.detail = description
    }

    var body: some View {
        ContentUnavailableView {
            Label { title } icon: { SlipGlyphView(name: symbol, size: 38) }
        } description: {
            if let detail { detail }
        }
    }
}
