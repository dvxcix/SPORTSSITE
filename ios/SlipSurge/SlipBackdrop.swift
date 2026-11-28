import SwiftUI

struct SlipBackdrop: View {
    @Environment(\.slipPalette) private var palette

    var body: some View {
        palette.background
            .ignoresSafeArea()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
