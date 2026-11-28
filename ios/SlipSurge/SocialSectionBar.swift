import SwiftUI

struct SocialSectionBar<Section: Hashable, Title: View>: View {
    let title: String
    let sections: [Section]
    @Binding var selection: Section
    var fillsWidth = true
    var showsBackground = true
    @ViewBuilder let label: (Section) -> Title
    @Environment(\.slipPalette) private var slipPalette
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        Group {
            if fillsWidth, !typeSize.isAccessibilitySize {
                ViewThatFits(in: .horizontal) {
                    items(fill: true)
                    scrollingItems
                }
            } else {
                scrollingItems
            }
        }
        .background(alignment: .bottom) {
            Rectangle()
                .fill(slipPalette.text.opacity(0.10))
                .frame(height: 1 / displayScale)
                .accessibilityHidden(true)
        }
        .background(showsBackground ? slipPalette.background : .clear)
        .sensoryFeedback(.selection, trigger: selection)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title)
    }

    private var scrollingItems: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal) { items(fill: false) }
                .scrollIndicators(.hidden)
                .onChange(of: selection, initial: true) { _, section in
                    proxy.scrollTo(section, anchor: .center)
                }
        }
    }

    private func items(fill: Bool) -> some View {
        HStack(spacing: 0) {
            ForEach(sections, id: \.self) { section in
                let selected = section == selection
                Button { selection = section } label: {
                    label(section)
                        .font(.subheadline.weight(selected ? .bold : .medium))
                        .foregroundStyle(selected ? slipPalette.text : slipPalette.secondaryText)
                        .fixedSize(horizontal: true, vertical: false)
                        .padding(.horizontal, fill ? 5 : 9)
                        .frame(minWidth: 44, maxWidth: fill ? .infinity : nil, minHeight: 44)
                        .contentShape(.rect)
                        .overlay(alignment: .bottom) {
                            if selected {
                                Capsule().fill(slipPalette.accent)
                                    .frame(width: 26, height: 2)
                                    .allowsHitTesting(false)
                            }
                        }
                }
                .buttonStyle(SlipSurgePressStyle())
                .accessibilityAddTraits(selected ? .isSelected : [])
                .id(section)
            }
        }
        .padding(.horizontal, 7)
    }
}
