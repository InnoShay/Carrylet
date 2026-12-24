import AppKit
import CarryletCore
import SwiftUI

private let recentID = UUID()

struct ShelfView: View {
  let model: ShelfModel
  var onChooseFolder: () -> Void
  @State private var selection: UUID?
  @State private var picked: Set<UUID> = []
  @State private var made: [URL] = []
  @State private var working = false
  @State private var preview: Shot?
  @State private var tidying = false

  private var chosen: ShotSet? {
    model.shelf.sets.first { $0.id == selection } ?? (selection == nil ? model.shelf.sets.first : nil)
  }

  private var recent: ShotSet {
    var set = ShotSet(name: "Recent")
    set.id = recentID
    set.shots = model.shelf.recent
    return set
  }

  /// Recent is chosen by the person, or is all there is to show.
  private var showsRecent: Bool {
    selection == recentID || (selection == nil && model.shelf.sets.isEmpty)
  }

  var body: some View {
    NavigationSplitView {
      List(selection: $selection) {
        Text("Recent (\(model.shelf.recent.count))").tag(recentID as UUID?)
        Section("Sets") {
          ForEach(model.shelf.sets.sorted { $0.pinned && !$1.pinned }) { set in
            Label {
              Text("\(set.name) (\(set.shots.count))")
            } icon: {
              Image(systemName: set.pinned ? "pin.fill" : "circle.fill")
                .foregroundStyle(color(set.color))
            }
            .tag(set.id as UUID?)
            .dropDestination(for: String.self) { dropped, _ in drop(dropped, onSet: set.id) }
          }
        }
      }
      .navigationSplitViewColumnWidth(min: 180, ideal: 210)
      .safeAreaInset(edge: .bottom) {
        Button("Tidy up old sets…") { tidying = true }
          .disabled(model.oldSets.isEmpty)
          .padding(8)
      }
    } detail: {
      VStack(alignment: .leading, spacing: 12) {
        if model.settings.screenshotFolder == nil {
          HStack {
            Text("Choose your screenshot folder to have shots arrive by themselves.")
            Button("Choose folder…", action: onChooseFolder)
          }
        }
        if !model.message.isEmpty { Text(model.message).foregroundStyle(.secondary) }
        detail(showsRecent ? recent : chosen)
      }
      .padding()
    }
    .onChange(of: selection) { picked = [] }
    .confirmationDialog(
      "Move \(model.oldSets.count) sets older than 30 days to the Trash?", isPresented: $tidying
    ) {
      Button("Move to Trash", role: .destructive) { model.tidy() }
    } message: {
      Text("Pinned sets are kept. You can bring the files back from the Trash.")
    }
    .sheet(item: $preview) { shot in
      VStack {
        if DroppedFile.isPicture(shot.file), let image = NSImage(contentsOf: shot.file) {
          Image(nsImage: image).resizable().scaledToFit()
        } else {
          // Other files are not opened here: some would load things from the web.
          Image(nsImage: NSWorkspace.shared.icon(forFile: shot.path))
          Text(shot.file.lastPathComponent)
          Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([shot.file]) }
        }
        Button("Close") { preview = nil }.keyboardShortcut(.cancelAction)
        // Space closes it again, as in Finder.
        Button("") { preview = nil }.keyboardShortcut(.space, modifiers: []).hidden()
      }
      .padding()
      .frame(width: 800, height: 560)
    }
  }

  @ViewBuilder private func detail(_ set: ShotSet?) -> some View {
    if let set, !set.shots.isEmpty {
      if set.id != recentID { header(set) }
      ScrollView {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 170), spacing: 12)], spacing: 12) {
          ForEach(Array(set.shots.enumerated()), id: \.element.id) { index, shot in
            cell(shot, index, in: set)
          }
        }
      }
      .focusable()
      .focusEffectDisabled()
      .onKeyPress(.space) {
        preview = set.shots.first { picked.contains($0.id) }
        return preview == nil ? .ignored : .handled
      }
      .onDeleteCommand { removePicked(from: set) }
      exports(set)
        .onAppear { picked.formIntersection(set.shots.map(\.id)) }
    } else {
      ContentUnavailableView(
        "No shots here", systemImage: "photo.on.rectangle",
        description: Text("Drag pictures to the top of the screen, or collect a set."))
    }
  }

  private func header(_ set: ShotSet) -> some View {
    HStack {
      TextField("Name", text: Binding(get: { set.name }, set: { model.rename(set.id, to: $0) }))
        .textFieldStyle(.roundedBorder)
      Picker("Colour", selection: Binding(get: { set.color }, set: { model.setColor($0, of: set.id) }))
      {
        ForEach(SetColor.allCases, id: \.self) { Text($0.rawValue.capitalized) }
      }
      .fixedSize()
      Button(set.pinned ? "Unpin" : "Pin") { model.togglePin(set.id) }
      Button("Remove set", role: .destructive) {
        model.remove(set: set.id)
        selection = nil
      }
    }
  }

  private func cell(_ shot: Shot, _ index: Int, in set: ShotSet) -> some View {
    VStack(spacing: 6) {
      Group {
        if shot.isMissing {
          Text("Missing: \(shot.file.lastPathComponent)").font(.caption)
        } else if DroppedFile.isPicture(shot.file), let image = NSImage(contentsOf: shot.file) {
          Image(nsImage: image).resizable().scaledToFit()
        } else {
          VStack {
            Image(nsImage: NSWorkspace.shared.icon(forFile: shot.path)).resizable().scaledToFit()
            Text(shot.file.lastPathComponent).font(.caption).lineLimit(1).truncationMode(.middle)
          }
        }
      }
      .frame(maxWidth: .infinity, minHeight: 110, maxHeight: 110)
      .contentShape(Rectangle())
      .onTapGesture(count: 2) { preview = shot }
      .onTapGesture { pick(shot, in: set) }
      .draggable(shot.id.uuidString)
      .dropDestination(for: String.self) { dropped, _ in drop(dropped, before: shot, in: set) }
      .accessibilityLabel(
        "\(DroppedFile.isPicture(shot.file) ? "Picture" : "File") \(index + 1), \(shot.file.lastPathComponent)")
      .accessibilityAddTraits(picked.contains(shot.id) ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { pick(shot, in: set) }
      .accessibilityAction(named: "Preview") { preview = shot }
      if set.id != recentID {
        TextField(
          "Caption",
          text: Binding(
            get: { shot.caption }, set: { model.caption($0, shot: shot.id, in: set.id) }))
      }
      DragOut(label: "Drag") {
        // Dragging one of several picked shots takes them all.
        let shots = picked.contains(shot.id) ? set.shots.filter { picked.contains($0.id) } : [shot]
        return shots.filter { !$0.isMissing }.map(\.file)
      }
      .fixedSize()
    }
    .padding(6)
    .background(
      RoundedRectangle(cornerRadius: 10)
        .fill(picked.contains(shot.id) ? Color.accentColor.opacity(0.2) : .clear)
    )
    .contextMenu {
      Button("Preview") { preview = shot }
      Button("Remove from shelf") {
        picked.insert(shot.id)
        removePicked(from: set)
      }
      Button("Move file to Trash", role: .destructive) { model.trash([shot]) }
        .disabled(shot.isMissing)
    }
  }

  private func pick(_ shot: Shot, in set: ShotSet) {
    let keys = NSEvent.modifierFlags
    if keys.contains(.command) {
      picked.formSymmetricDifference([shot.id])
    } else if keys.contains(.shift),
      let from = set.shots.firstIndex(where: { picked.contains($0.id) }),
      let to = set.shots.firstIndex(where: { $0.id == shot.id })
    {
      picked = Set(set.shots[min(from, to)...max(from, to)].map(\.id))
    } else {
      picked = [shot.id]
    }
  }

  private func removePicked(from set: ShotSet) {
    if set.id == recentID {
      model.removeRecent(picked)
    } else {
      model.remove(picked, from: set.id)
    }
    picked = []
  }

  private func exports(_ set: ShotSet) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        DragOut(
          label: "Drag all \(set.shots.count)",
          files: {
            (try? model.exporter.numbered(set, stamps: model.settings.numberStamps)) ?? []
          }
        )
        .fixedSize()
        ForEach(
          ExportFormat.allCases.filter { $0 == .zip || ($0 != .files && set.allPictures) }, id: \.self
        ) { format in
          Button(format.title) { make(set, format) }
        }
        Button("Copy captions") { model.copyText(ShelfRules.captions(set.shots)) }
          .disabled(ShelfRules.captions(set.shots).isEmpty)
        if working { ProgressView().controlSize(.small) }
      }
      if !made.isEmpty {
        HStack {
          DragOut(label: "Drag \(made.map(\.lastPathComponent).joined(separator: ", "))", files: { made })
            .fixedSize()
          Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting(made) }
        }
      }
    }
    .disabled(working)
  }

  private func make(_ set: ShotSet, _ format: ExportFormat) {
    working = true
    made = []
    Task {
      do {
        made = try await model.exporter.files(set, as: format, stamps: model.settings.numberStamps)
        model.copyFiles(made)
        model.message = "Copied. Paste it, or drag it from below."
      } catch {
        model.message = "That could not be made. Check that every picture is still there."
      }
      working = false
    }
  }

  private func drop(_ dropped: [String], onSet target: UUID) -> Bool {
    guard let id = dropped.first.flatMap(UUID.init) else { return false }
    if model.shelf.recent.contains(where: { $0.id == id }) && source(of: id) == nil {
      model.addRecent(Array(picked.union([id])), to: target)
      return true
    }
    guard let from = source(of: id) else { return false }
    model.move(id, from: from, to: target)
    return true
  }

  private func drop(_ dropped: [String], before shot: Shot, in set: ShotSet) -> Bool {
    guard set.id != recentID, let id = dropped.first.flatMap(UUID.init),
      set.shots.contains(where: { $0.id == id })
    else { return false }
    model.move(id, before: shot.id, in: set.id)
    return true
  }

  private func source(of shot: UUID) -> UUID? {
    model.shelf.sets.first { $0.shots.contains { $0.id == shot } }?.id
  }

  private func color(_ color: SetColor) -> Color {
    switch color {
    case .blue: .blue
    case .gold: .yellow
    case .green: .green
    case .red: .red
    case .plain: .gray
    }
  }
}
