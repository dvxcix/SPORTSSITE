import SwiftUI

struct OnboardingStepHero: View {
    let title: String
    let detail: String
    let icon: String
    let index: Int
    let count: Int

    @Environment(\.slipPalette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var appeared = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 5) {
                ForEach(0..<count, id: \.self) { step in
                    Capsule()
                        .fill(step <= index ? palette.accent : palette.text.opacity(0.15))
                        .frame(height: 4)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Setup progress")
            .accessibilityValue("Step \(index + 1) of \(count)")

            SlipSymbol(icon)
                .font(.title2.weight(.semibold))
                .foregroundStyle(palette.accent)
                .frame(width: 48, height: 48)
                .background(palette.accent.opacity(0.15), in: .rect(cornerRadius: 15))
                .scaleEffect(appeared || reduceMotion ? 1 : 0.85)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.largeTitle.weight(.black)).accessibilityAddTraits(.isHeader)
                Text(detail).font(.subheadline).foregroundStyle(palette.secondaryText)
            }
            .fixedSize(horizontal: false, vertical: true)
            .offset(y: appeared || reduceMotion ? 0 : 7)
            .opacity(appeared || reduceMotion ? 1 : 0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background {
            RoundedRectangle(cornerRadius: 22).fill(
                LinearGradient(colors: [palette.accent.opacity(0.12), palette.surface],
                    startPoint: .topLeading, endPoint: .bottomTrailing)
            )
        }
        .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(palette.accent.opacity(0.16)) }
        .task {
            guard !reduceMotion else { return }
            await Task.yield()
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.32)) { appeared = true }
        }
    }
}
