import SwiftUI

struct ResearchSortHeader: View {
    let title: String
    let selected: Bool
    let ascending: Bool
    let action: () -> Void

    @Environment(\.slipPalette) private var slipPalette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var directionIcon: String {
        guard selected else { return "arrow.up.arrow.down" }
        return ascending ? "arrow.up" : "arrow.down"
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Text(title)
                Image(systemName: directionIcon)
                    .symbolRenderingMode(.monochrome)
                    .imageScale(.small)
                    .frame(minWidth: 13)
                    .opacity(selected ? 1 : 0.55)
                    .contentTransition(reduceMotion ? .identity : .symbolEffect(.replace))
                    .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: directionIcon)
                    .accessibilityHidden(true)
            }
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 9)
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(SlipSurgePressStyle())
        .foregroundStyle(selected ? slipPalette.accent : slipPalette.text)
        .accessibilityValue(selected ? (ascending ? "Ascending" : "Descending") : "")
        .accessibilityAddTraits(selected ? [.isHeader, .isSelected] : .isHeader)
        .accessibilityHint("Sort by " + title)
    }
}
