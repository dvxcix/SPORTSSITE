import SwiftUI

struct ActivityView: View {
    let api: ActivityAPI
    var inInbox = false
    var selection: Binding<Filter>? = nil
    var initialActivity: (() -> [ActivityNotification]?)? = nil
    var sharedInbox: InboxUnread? = nil
    var onUnreadChange: (Int) -> Void = { _ in }
    @Environment(\.slipPalette) private var slipPalette
    @State private var localSelection = Filter.all
    @State private var destination: ActivityNotification.Destination?
    @State private var rows: [ActivityNotification] = []
    @State private var state = State.loading
    @State private var busy = false
    @State private var showClear = false
    @State private var mutationFailed = false
    @State private var refreshFailed = false
    @State private var revision = 0
    @State private var activeRequest: UUID?

    private enum State {
        case loading, ready, unavailable, denied
    }

    enum Filter: String, CaseIterable {
        case all = "All"
        case unread = "Unread"
        case mentions = "Mentions"
    }

    private enum Period: String, CaseIterable {
        case today = "Today"
        case earlier = "Earlier"
    }

    private func period(of row: ActivityNotification) -> Period {
        guard let date = SidelineBoard.timestamp(row.createdAt), Calendar.current.isDateInToday(date) else { return .earlier }
        return .today
    }

    private var filtered: [ActivityNotification] {
        switch filter.wrappedValue {
        case .all: rows
        case .unread: rows.filter { !$0.read }
        case .mentions: rows.filter { $0.type == "mention" }
        }
    }

    private var visibleUnreadIDs: [UUID] { filtered.filter { !$0.read }.map(\.id) }
    private var filter: Binding<Filter> { selection ?? $localSelection }

    var body: some View {
        List {
            if inInbox {
                NativeAppNoticeSlot(.inbox)
                    .listRowBackground(Color.clear)
                    .listRowSeparator(.hidden)
            }
            switch state {
            case .loading:
                ProgressView("Loading notifications")
                    .listRowBackground(slipPalette.surface)
            case .ready:
                if refreshFailed {
                    Button("Couldn’t refresh activity. Retry", systemImage: "arrow.clockwise") { revision += 1 }.slipNativeIcon("arrow.clockwise")
                        .listRowBackground(slipPalette.surface)
                }
                activityRows
            case .denied:
                SlipEmptyState("Notification access required", slipSymbol: "lock")
                    .listRowBackground(slipPalette.surface)
            case .unavailable:
                ContentUnavailableView {
                    Label("Notifications unavailable", systemImage: "bell.slash").slipNativeIcon("bell.slash")
                } actions: {
                    Button("Retry") { revision += 1 }
                }
                .listRowBackground(slipPalette.surface)
            }
        }
        .navigationTitle(inInbox ? "Inbox" : "Notifications")
        .navigationDestination(item: $destination) { chosen in
            ActivityDestinationView(api: api, destination: chosen)
        }
        .scrollContentBackground(.hidden)
        .background(slipPalette.background)
        .foregroundStyle(slipPalette.text)
        .tint(slipPalette.accent)
        .task(id: revision) {
            if state == .loading, let initial = initialActivity?() {
                rows = initial
                state = .ready
            }
            await load()
        }
        .onChange(of: sharedInbox?.refreshToken(for: .activity, memberID: api.userID)) {
            guard !busy, activeRequest == nil, let refreshed = sharedInbox?.recentActivity(for: api.userID) else { return }
            rows = refreshed
            state = .ready
            refreshFailed = false
        }
        .onReceive(NotificationCenter.default.publisher(for: .slipSurgeActivityChanged)) { _ in
            if !busy { revision += 1 }
        }
        .refreshable { if !busy { await load() } }
        .toolbar {
            if state == .ready, !rows.isEmpty {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button("Mark all visible read", systemImage: "checkmark.circle") {
                            let ids = visibleUnreadIDs
                            Task { await mutate { try await api.markRead(ids) } }
                        }.slipNativeIcon("checkmark.circle")
                        .disabled(visibleUnreadIDs.isEmpty)
                        Button("Clear all notifications", systemImage: "trash", role: .destructive) { showClear = true }.slipNativeIcon("trash")
                    } label: {
                        Label("Actions", systemImage: "ellipsis.circle")
                    }.slipNativeIcon("ellipsis.circle")
                    .disabled(busy)
                }
            }
        }
        .confirmationDialog("Clear all notifications?", isPresented: $showClear, titleVisibility: .visible) {
            Button("Clear all", role: .destructive) {
                Task { await mutate { try await api.clear() } }
            }
        } message: {
            Text("This permanently removes every notification in your inbox.")
        }
        .alert("Notifications couldn’t be updated", isPresented: $mutationFailed) {
            Button("OK", role: .cancel) {}
        }
    }

    @ViewBuilder
    private var activityRows: some View {
        Picker("Filter", selection: filter) {
            ForEach(Filter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
        }
        .pickerStyle(.segmented)
        .listRowBackground(Color.clear)

        if filtered.isEmpty {
            SlipEmptyState("No notifications", slipSymbol: "bell")
                .listRowBackground(slipPalette.surface)
        }
        let grouped = Dictionary(grouping: filtered, by: period)
        ForEach(Period.allCases, id: \.self) { period in
            if let items = grouped[period] {
                Section(period.rawValue) {
                    ForEach(items) { row in
                        Button {
                            open(row)
                        } label: {
                            notification(row)
                        }
                        .disabled(busy)
                        .listRowBackground(slipPalette.surface)
                        .swipeActions(edge: .leading) {
                            if !row.read {
                                Button("Mark as read", systemImage: "checkmark") {
                                    Task { await mutate { try await api.markRead([row.id]) } }
                                }.slipNativeIcon("checkmark")
                                .tint(slipPalette.accent)
                                .disabled(busy)
                            }
                        }
                        .swipeActions(allowsFullSwipe: false) {
                            Button("Remove", role: .destructive) { Task { await mutate { try await api.remove(row.id) } } }
                                .disabled(busy)
                        }
                    }
                }
            }
        }
    }

    private func open(_ row: ActivityNotification) {
        if !row.read { Task { await mutate { try await api.markRead([row.id]) } } }
        if let target = row.destination { destination = target }
    }

    private func notification(_ row: ActivityNotification) -> some View {
        let artwork = row.artworkUrl.flatMap { FeedPostCard.allowedMedia($0) ? $0 : nil }
        let hasImage = row.actor != nil || artwork != nil
        return HStack(alignment: .top, spacing: 12) {
            ZStack(alignment: .bottomTrailing) {
                if let actor = row.actor {
                    NativeMemberAvatar(url: actor.avatarUrl, name: actor.displayName ?? actor.username, size: 40,
                        style: actor.avatarRingStyle, color: actor.avatarRingColor)
                } else if let artwork {
                    ResearchArtwork(urls: [artwork], fallback: row.icon, pointSize: 40, playerPortrait: row.type == "pick_result")
                        .frame(width: 40, height: 40)
                        .background(slipPalette.accent.opacity(0.12), in: .rect(cornerRadius: 12))
                        .clipShape(.rect(cornerRadius: 12))
                } else {
                    Circle().fill(slipPalette.accent.opacity(0.12))
                        .frame(width: 40, height: 40)
                }
                SlipGlyph.view(row.icon, size: hasImage ? 13 : 22)
                    .foregroundStyle(slipPalette.accent)
                    .frame(width: hasImage ? 21 : 40, height: hasImage ? 21 : 40)
                    .background(hasImage ? slipPalette.surface : .clear, in: .circle)
                    .offset(x: hasImage ? 5 : 0, y: hasImage ? 4 : 0)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(row.title).font(.caption.weight(.semibold))
                    Spacer(minLength: 2)
                    if let date = SidelineBoard.timestamp(row.createdAt) {
                        Text(date, format: Calendar.current.isDateInToday(date)
                            ? .dateTime.hour().minute() : .dateTime.month(.abbreviated).day())
                            .font(.caption2).monospacedDigit().lineLimit(1)
                            .accessibilityLabel(date.formatted(date: .abbreviated, time: .shortened))
                    }
                }
                .foregroundStyle(.secondary)
                if let actor = row.actor {
                    let name = actor.displayName?.isEmpty == false ? actor.displayName ?? actor.username : actor.username
                    (Text(verbatim: name).fontWeight(.bold) +
                        Text(verbatim: row.message.map { " " + $0 } ?? ""))
                        .font(.subheadline)
                } else if let message = row.displayMessage {
                    Text(verbatim: message).font(.subheadline.weight(row.read ? .regular : .semibold))
                }
                if let body = row.body { Text(verbatim: body).font(.subheadline).foregroundStyle(.secondary) }
            }
            .foregroundStyle(slipPalette.text)
            if !row.read {
                Circle().fill(slipPalette.accent)
                    .frame(width: 7, height: 7)
                    .padding(.top, 4)
                    .accessibilityLabel("Unread")
            }
        }
        .padding(.vertical, 4)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        let request = UUID()
        activeRequest = request
        defer { if activeRequest == request { activeRequest = nil } }
        refreshFailed = false
        do {
            let loaded = try await api.load()
            try Task.checkCancellation()
            guard activeRequest == request else { return }
            rows = loaded
            state = .ready
            onUnreadChange(loaded.unreadCount)
        } catch let response as SlipSurgeHTTP.Status where [401, 403, 404].contains(response.code) {
            if !Task.isCancelled, activeRequest == request {
                rows = []
                state = .denied
                onUnreadChange(0)
            }
        } catch {
            if !Task.isCancelled, activeRequest == request {
                if rows.isEmpty { state = .unavailable }
                else { refreshFailed = true }
            }
        }
    }

    private func mutate(_ mutation: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do { try await mutation() } catch { mutationFailed = true }
        await load()
    }
}
