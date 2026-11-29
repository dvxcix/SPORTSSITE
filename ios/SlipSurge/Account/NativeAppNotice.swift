import SwiftUI

struct NativeAppNoticeSlot: View {
    let surface: NativeAppContent.Surface
    @Environment(\.nativeAppContent) private var content
    @Environment(\.openAppContentDestination) private var open
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage private var dismissed: String

    init(_ surface: NativeAppContent.Surface) {
        self.surface = surface
        _dismissed = AppStorage(wrappedValue: "", "nativeAppContent.dismissed.\(surface.rawValue)")
    }

    var body: some View {
        if let notice = content.notices[surface.rawValue], dismissed != notice.id.uuidString {
            TimelineView(.everyMinute) { context in
                if notice.isVisible(at: context.date) {
                    NativeAppNotice(notice: notice, open: open, dismiss: {
                        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.18)) {
                            dismissed = notice.id.uuidString
                        }
                    })
                    .transition(.opacity)
                }
            }
            .id(notice.id)
        }
    }
}

struct NativeAppNotice: View {
    let notice: NativeAppContent.Notice
    var open: ((NativeAppContent.Destination) -> Void)?
    var dismiss: (() -> Void)?
    @Environment(\.slipPalette) private var palette
    @Environment(\.dynamicTypeSize) private var textSize

    private var accent: Color { notice.accent.color(palette) }
    private var isCard: Bool { notice.layout == .card }

    var body: some View {
        let layout = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        layout {
            SlipSymbol(notice.icon.symbol)
                .font(.system(size: isCard ? 20 : 15, weight: .semibold))
                .foregroundStyle(accent)
                .frame(width: isCard ? 42 : 34, height: isCard ? 42 : 34)
                .background(accent.opacity(0.13), in: .rect(cornerRadius: 11))
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: notice.title)
                    .font(isCard ? .headline : .subheadline.weight(.semibold))
                    .foregroundStyle(palette.text)
                    .accessibilityAddTraits(.isHeader)
                Text(verbatim: notice.message).font(.subheadline).foregroundStyle(palette.secondaryText)
                if let destination = notice.destination, let open {
                    Button {
                        open(destination)
                    } label: {
                        HStack(spacing: 6) {
                            Text(destination.title)
                            Image(systemName: "arrow.forward").accessibilityHidden(true)
                        }
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 44, alignment: .leading)
                    }
                    .foregroundStyle(accent)
                    .buttonStyle(SlipSurgePressStyle())
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)

            if let dismiss {
                Button("Dismiss announcement", systemImage: "xmark", action: dismiss)
                    .labelStyle(.iconOnly)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(palette.secondaryText)
                    .frame(minWidth: 44, minHeight: 44)
                    .buttonStyle(SlipSurgePressStyle())
            }
        }
        .padding(isCard ? 14 : 10)
        .background {
            RoundedRectangle(cornerRadius: isCard ? 20 : 15)
                .fill(LinearGradient(colors: [accent.opacity(isCard ? 0.13 : 0.06), .clear],
                    startPoint: .topLeading, endPoint: .bottomTrailing))
                .background(palette.surface, in: .rect(cornerRadius: isCard ? 20 : 15))
        }
        .overlay {
            RoundedRectangle(cornerRadius: isCard ? 20 : 15).strokeBorder(accent.opacity(0.22))
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .contain)
    }
}
