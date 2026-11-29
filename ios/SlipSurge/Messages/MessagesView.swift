import SwiftUI

struct MessagesView: View {
    let api: MessagesAPI
    var startsComposing = false
    var inInbox = false
    var inboxQuery: Binding<String>? = nil
    var initialInbox: (() -> MessageInbox?)? = nil
    var sharedInbox: InboxUnread? = nil
    var onUnreadChange: (Int) -> Void = { _ in }
    @Environment(\.slipPalette) private var slipPalette
    @State private var inbox: MessageInbox?
    @State private var error: (any Error)?
    @State private var localQuery = ""
    @State private var showingRequests = false
    @State private var revision = 0
    @State private var composing = false
    @State private var selection: MessageDestination?
    @State private var pending = Set<UUID>()
    @State private var actionError = false
    @State private var activeRequest: UUID?
    @FocusState private var searching: Bool
    private var search: Binding<String> { inboxQuery ?? $localQuery }
    private var query: String { search.wrappedValue }

    private enum Conversation: Identifiable {
        case direct(MessageInbox.Direct)
        case group(MessageInbox.Group)

        var id: MessageDestination {
            switch self {
            case .direct(let item): .init(kind: .direct, id: item.id)
            case .group(let item): .init(kind: .group, id: item.id)
            }
        }

        var date: String {
            switch self {
            case .direct(let item): item.createdAt
            case .group(let item): item.updatedAt
            }
        }
    }

    var body: some View {
        searchContent
        .scrollDismissesKeyboard(.interactively)
        .keyboardDone { searching = false }
        .navigationTitle(inInbox ? "Inbox" : "Messages")
        .scrollContentBackground(.hidden)
        .background(inInbox ? slipPalette.background : slipPalette.surface)
        .foregroundStyle(slipPalette.text)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("New message", systemImage: "square.and.pencil") { composing = true }.slipNativeIcon("square.and.pencil")
                    .tint(slipPalette == .color ? Color(rgb: 0xF3D59D) : slipPalette.accent)
            }
        }
        .sheet(isPresented: $composing) {
            MessageRecipientsView(api: api) { destination in
                composing = false
                selection = destination
            }
        }
        .navigationDestination(item: $selection) { destination in
            MessageThreadView(api: api, destination: destination)
        }
        .navigationDestination(isPresented: $showingRequests) { requestsList }
        .onChange(of: selection) { _, destination in
            if destination == nil { revision += 1 }
        }
        .task(id: revision) {
            if inbox == nil { inbox = initialInbox?() }
            await load()
        }
        .onChange(of: sharedInbox?.refreshToken(for: .messages, memberID: api.userID)) {
            guard activeRequest == nil, let refreshed = sharedInbox?.recentMessages(for: api.userID) else { return }
            inbox = refreshed
            error = nil
        }
        .onChange(of: startsComposing, initial: true) { if startsComposing { composing = true } }
        .refreshable { await load() }
        .alert("Request couldn’t be updated", isPresented: $actionError) { Button("OK", role: .cancel) {} }
    }

    @ViewBuilder private var searchContent: some View {
        if inInbox {
            messageList
        } else {
            messageList.searchable(text: search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search conversations")
        }
    }

    private var messageList: some View {
        List {
            if inInbox {
                NativeAppNoticeSlot(.inbox)
                    .listRowBackground(Color.clear)
                    .listRowSeparator(.hidden)
                inboxSearch
            }
            if let inbox {
                if error != nil {
                    Button("Couldn’t refresh messages. Retry", slipSymbol: "arrow.clockwise") { revision += 1 }
                        .font(.subheadline)
                        .frame(minHeight: 44)
                        .listRowBackground(slipPalette.surface)
                }
                if query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { requestsEntry(inbox) }
                conversations(inbox)
            } else {
                ResearchToolMessage(title: "Messages couldn’t load", error: error, loadingLabel: "Loading conversations") { revision += 1 }
                    .listRowBackground(slipPalette.surface)
            }
        }
        .listStyle(.plain)
    }

    private var inboxSearch: some View {
        HStack(spacing: 8) {
            SlipGlyph.view("magnifyingglass", size: 16).foregroundStyle(slipPalette.secondaryText)
            TextField("Search conversations", text: search,
                prompt: Text("Search conversations").foregroundStyle(slipPalette.secondaryText))
                .autocorrectionDisabled()
                .focused($searching)
                .submitLabel(.search)
                .onSubmit { searching = false }
            if !query.isEmpty {
                Button("Clear search", slipSymbol: "xmark.circle.fill") { search.wrappedValue = "" }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.plain)
                    .foregroundStyle(slipPalette.secondaryText)
                    .frame(width: 44, height: 44)
            }
        }
        .padding(.leading, 12).padding(.trailing, query.isEmpty ? 12 : 0)
        .frame(minHeight: 44)
        .background(slipPalette.surface, in: .rect(cornerRadius: 12))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
    }

    private func requestsEntry(_ inbox: MessageInbox) -> some View {
        let count = inbox.conversations.filter(\.isRequest).count
        return Button {
            showingRequests = true
        } label: {
            HStack(spacing: 10) {
                Label("Message requests", glyph: "tray")
                    .font(.subheadline.weight(.semibold))
                Spacer()
                if count > 0 { Text(count.formatted()).font(.caption.monospacedDigit()).foregroundStyle(.secondary) }
                SlipSymbol("chevron.right").font(.caption.weight(.semibold))
                    .foregroundStyle(.tertiary).accessibilityHidden(true)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .listRowBackground(slipPalette.surface)
    }

    private var requestsList: some View {
        let requests = inbox?.conversations.filter(\.isRequest) ?? []
        return List {
            if requests.isEmpty {
                SlipEmptyState("No message requests", slipSymbol: "tray")
                    .listRowSeparator(.hidden)
            }
            ForEach(requests) { item in
                NavigationLink {
                    MessageThreadView(api: api, destination: .init(kind: .direct, id: item.id))
                } label: {
                    directRow(item)
                }
                .swipeActions(allowsFullSwipe: false) {
                    Button("Decline", role: .destructive) { Task { await respond(to: item, status: "declined") } }
                        .disabled(pending.contains(item.id))
                    Button("Accept") { Task { await respond(to: item, status: "accepted") } }
                        .tint(slipPalette.accent).disabled(pending.contains(item.id))
                }
                .listRowBackground(slipPalette.surface)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(slipPalette.surface)
        .navigationTitle("Requests")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .refreshable { await load() }
    }

    @ViewBuilder
    private func conversations(_ inbox: MessageInbox) -> some View {
        let direct = inbox.conversations.filter { !$0.isRequest && matches($0.partner.name, $0.partner.username, $0.content) }
        let groups = inbox.groupConversations.filter { matches($0.name, $0.lastMessage) }
        let recent = (direct.map(Conversation.direct) + groups.map(Conversation.group))
            .map { ($0, SidelineBoard.timestamp($0.date) ?? .distantPast) }
            .sorted { $0.1 > $1.1 }
            .map(\.0)
        if recent.isEmpty {
            SlipEmptyState(query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "No conversations" : "No matching conversations",
                slipSymbol: "bubble.left.and.bubble.right")
                .listRowBackground(slipPalette.surface)
                .listRowSeparator(.hidden)
        }
        ForEach(recent) { conversation in
            Button { selection = conversation.id } label: {
                switch conversation {
                case .direct(let item): directRow(item)
                case .group(let item):
                    row(name: item.name, text: item.lastMessage, date: item.updatedAt, unread: item.unreadCount,
                        people: Array(item.members.filter { $0.id != api.userID }.prefix(2)))
                }
            }
            .buttonStyle(.plain)
            .listRowBackground(slipPalette.surface)
        }
    }

    private func directRow(_ item: MessageInbox.Direct) -> some View {
        row(name: item.partner.name, text: item.lastIsMine && !item.content.isEmpty ? "You: \(item.content)" : item.content,
            date: item.createdAt, unread: item.unreadCount, people: [item.partner])
    }

    private func row(name: String, text: String, date: String, unread: Int, people: [MessagePerson]) -> some View {
        HStack(spacing: 11) {
            if people.count > 1 {
                ZStack(alignment: .bottomTrailing) {
                    MessageAvatar(person: people.first, size: 33).offset(x: -8, y: -8)
                    MessageAvatar(person: people.last, size: 30)
                }
                .frame(width: 43, height: 43)
            } else {
                MessageAvatar(person: people.first)
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline) {
                    Text(verbatim: name).fontWeight(unread > 0 ? .bold : .semibold)
                    Spacer(minLength: 6)
                    if let date = SidelineBoard.timestamp(date) {
                        Text(date, format: Calendar.current.isDateInToday(date) ? .dateTime.hour().minute() : .dateTime.month(.abbreviated).day())
                            .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            .accessibilityLabel(date.formatted(date: .abbreviated, time: .shortened))
                    }
                }
                HStack {
                    Text(verbatim: text.isEmpty ? "Conversation started" : text)
                        .font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                    Spacer()
                    if unread > 0 {
                        Text(unread.formatted()).font(.caption2.bold()).monospacedDigit()
                            .padding(.horizontal, 6).padding(.vertical, 3)
                            .background(slipPalette.accent.opacity(0.2), in: .capsule)
                            .accessibilityLabel("\(unread) unread")
                    }
                }
            }
        }
        .frame(minHeight: 52)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private func matches(_ values: String...) -> Bool {
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return needle.isEmpty || values.contains { $0.localizedStandardContains(needle) }
    }

    private func load() async {
        let request = UUID()
        activeRequest = request
        defer { if activeRequest == request { activeRequest = nil } }
        do {
            let value = try await api.inbox()
            try Task.checkCancellation()
            guard activeRequest == request else { return }
            inbox = value
            error = nil
            onUnreadChange(value.unreadCount)
        } catch {
            if !Task.isCancelled, activeRequest == request {
                if let response = error as? SlipSurgeHTTP.Status, [401, 403, 404].contains(response.code) {
                    inbox = nil
                    onUnreadChange(0)
                }
                self.error = error
            }
        }
    }

    private func respond(to item: MessageInbox.Direct, status: String) async {
        guard pending.insert(item.id).inserted else { return }
        defer { pending.remove(item.id) }
        do { try await api.change(.init(action: "request", status: status), in: .init(kind: .direct, id: item.id)) }
        catch { actionError = true }
        await load()
    }
}

struct MessageAvatar: View {
    let person: MessagePerson?
    var size: CGFloat = 42
    @Environment(\.slipPalette) private var slipPalette

    var body: some View {
        if let person {
            NativeMemberAvatar(url: person.avatarUrl, name: person.name, size: size,
                style: person.avatarRingStyle, color: person.avatarRingColor)
        } else {
            SlipSymbol("person.crop.circle.fill")
                .font(.system(size: size * 0.65))
                .foregroundStyle(slipPalette.accent)
                .frame(width: size, height: size)
                .background(slipPalette.background, in: .circle)
                .accessibilityHidden(true)
        }
    }
}
