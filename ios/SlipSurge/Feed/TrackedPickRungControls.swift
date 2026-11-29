import SwiftUI

struct TrackedPickRungControls: View {
    let leg: TrackedPickAPI.Leg
    let rungs: TrackedPickRungs
    let onSelect: (TrackedPickAPI.Leg) -> Void

    var body: some View {
        HStack(spacing: 0) {
            button("minus", next: rungs.lower, direction: "Lower")
            button("plus", next: rungs.higher, direction: "Raise")
        }
        .font(.subheadline.weight(.semibold))
        .background(.thinMaterial, in: .capsule)
        .sensoryFeedback(.selection, trigger: leg.numeric_line)
        .fixedSize()
    }

    private func button(_ symbol: String, next: TrackedPickAPI.Leg?, direction: String) -> some View {
        Button {
            if let next { onSelect(next) }
        } label: {
            Image(systemName: symbol)
                .frame(width: 44, height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.borderless)
        .disabled(next == nil)
        .accessibilityLabel("\(direction) \(leg.player_name)’s \(leg.prop_label) line")
        .accessibilityValue(next?.displayLine ?? "Unavailable")
    }
}
