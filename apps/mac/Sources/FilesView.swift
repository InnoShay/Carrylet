import AppKit
import CarryletCore
import SwiftUI
import UniformTypeIdentifiers

struct FilesView: View {
  @Bindable var model: FilesModel
  /// For each JSON key that differs, the file to keep.
  @State private var picks: [String: String] = [:]

  var body: some View {
    HStack(alignment: .top, spacing: 0) {
      VStack(spacing: 0) {
        list
        Divider()
        jobs
      }
      Divider()
      choices.frame(width: 300)
    }
    .frame(minWidth: 760, minHeight: 520)
    .dropDestination(for: URL.self) { urls, _ in
      model.add(urls.filter(\.isFileURL))
      return true
    }
  }

  private var list: some View {
    VStack(alignment: .leading) {
      HStack {
        Text("Your files").font(.headline)
        Spacer()
        Button("Add files…", action: pick)
        Button("Remove all", action: model.clear).disabled(model.files.isEmpty)
      }
      if model.files.isEmpty {
        ContentUnavailableView(
          "Drop files here", systemImage: "doc.badge.plus",
          description: Text("They are only read. Every result is a new file, and nothing is uploaded."))
      } else {
        List(model.files) { file in
          HStack {
            Image(nsImage: NSWorkspace.shared.icon(forFile: file.url.path)).resizable().frame(width: 20, height: 20)
            Text(file.name).lineLimit(1).truncationMode(.middle)
            if file.locked { Image(systemName: "lock").accessibilityLabel("Locked") }
            Spacer()
            Button { model.move(file, by: -1) } label: { Image(systemName: "arrow.up") }
              .accessibilityLabel("Move \(file.name) up")
            Button { model.move(file, by: 1) } label: { Image(systemName: "arrow.down") }
              .accessibilityLabel("Move \(file.name) down")
            Button { model.remove(file) } label: { Image(systemName: "xmark") }
              .accessibilityLabel("Remove \(file.name)")
          }
          .buttonStyle(.borderless)
        }
      }
    }
    .padding()
  }

  private var choices: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        if let action = model.action {
          Picker("Job", selection: $model.job) {
            ForEach(model.jobs, id: \.self) { Text($0.title).tag($0) }
          }
          .pickerStyle(.segmented)
          .labelsHidden()
          ForEach(model.offers(model.job)) { offer in
            row(offer, chosen: offer.id == action.id)
          }
          if model.job == .compress, action.id != "mac-zip" {
            Picker("How small", selection: $model.level) {
              Text("Light").tag(Level.light)
              Text("Balanced").tag(Level.balanced)
              Text("Small").tag(Level.small)
            }
          }
          if model.needsPassword { passwords(lock: action.job == .lock) }
          Button(action.job.title) { model.start() }
            .buttonStyle(.borderedProminent)
            .keyboardShortcut(.defaultAction)
            .disabled(model.problem != nil)
        }
        if !model.message.isEmpty { Text(model.message).foregroundStyle(.secondary) }
        if model.action == nil, let problem = model.problem {
          Text(problem).foregroundStyle(.secondary)
        }
      }
      .padding()
    }
  }

  private func row(_ offer: FileAction, chosen: Bool) -> some View {
    Button {
      model.actionID = offer.id
    } label: {
      HStack(alignment: .firstTextBaseline) {
        Image(systemName: chosen ? "largecircle.fill.circle" : "circle")
        VStack(alignment: .leading, spacing: 2) {
          HStack {
            Text(offer.title)
            Text(offer.label.rawValue).font(.caption2)
              .padding(.horizontal, 6)
              .background(Capsule().fill(.quaternary))
          }
          if let note = offer.note {
            Text(note).font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
          }
        }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(chosen ? .isSelected : [])
  }

  @ViewBuilder private func passwords(lock: Bool) -> some View {
    if lock {
      Text("At least 8 characters. Type it twice.").font(.caption)
    }
    SecureField("Password", text: $model.password)
    if lock {
      SecureField("Password again", text: $model.again)
      Toggle("Save in Keychain", isOn: $model.saveInKeychain)
      Text("If you forget this password, nobody can open the file.").font(.caption)
    }
    if !model.password.isEmpty, let problem = model.problem {
      Text(problem).font(.caption).foregroundStyle(.secondary)
    }
  }

  private var jobs: some View {
    Group {
      if model.queue.jobs.isEmpty {
        Text("Results appear here. Drag them from here to anywhere.")
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, minHeight: 80)
      } else {
        List(model.queue.jobs) { job in
          VStack(alignment: .leading, spacing: 4) {
            Text(job.title).font(.headline).lineLimit(1)
            state(job)
          }
        }
        .frame(minHeight: 200)
      }
    }
  }

  @ViewBuilder private func state(_ job: JobQueue.Job) -> some View {
    switch job.state {
    case .waiting:
      HStack {
        Text("Waiting")
        Button("Cancel") { model.queue.cancel(job.id) }
      }
    case .running(let done):
      HStack {
        if done > 0 { ProgressView(value: done) } else { ProgressView().controlSize(.small) }
        Button("Cancel") { model.queue.cancel(job.id) }
      }
    case .cancelled:
      Text("Cancelled. Nothing was changed.")
    case .failed(let why):
      Text(why)
    case .done(let output):
      ForEach(output.files, id: \.self) { file in
        HStack {
          Image(nsImage: NSWorkspace.shared.icon(forFile: file.path)).resizable().frame(width: 20, height: 20)
          Text(file.lastPathComponent).lineLimit(1).truncationMode(.middle)
          Spacer()
          Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([file]) }
        }
        .onDrag { NSItemProvider(contentsOf: file) ?? NSItemProvider() }
      }
      if output.isBeside(model.extras[job.id]?.request ?? []) {
        Text("Saved beside the original. Drag it from here.").font(.caption).foregroundStyle(.secondary)
      }
      ForEach(output.notes, id: \.self) { Text($0).font(.caption).foregroundStyle(.secondary) }
      extra(job.id)
    }
  }

  @ViewBuilder private func extra(_ id: UUID) -> some View {
    if let extra = model.extras[id] {
      if !extra.checked.isEmpty {
        HStack {
          Text("The locked copy opens. This does not erase the original securely.").font(.caption)
          Button("Move original to Trash") { model.trashOriginals(of: id) }
        }
      }
      if !extra.clashes.isEmpty {
        Text("These keys differ between files. Choose which to keep, then join again.").font(.caption)
        ForEach(extra.clashes, id: \.self) { key in
          Picker(key, selection: Binding(get: { picks[key] ?? "" }, set: { picks[key] = $0 })) {
            Text("The last file").tag("")
            ForEach(extra.request, id: \.self) { Text($0.lastPathComponent).tag($0.lastPathComponent) }
          }
        }
        Button("Join again") { model.start(picks: picks) }.disabled(model.action?.id != "merge-json")
      }
    }
  }

  private func pick() {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = true
    panel.canChooseDirectories = true
    NSApp.activate()
    if panel.runModal() == .OK { model.add(panel.urls) }
  }
}
