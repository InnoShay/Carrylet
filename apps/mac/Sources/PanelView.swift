import CarryletCore
import SwiftUI

private let lapis = Color(red: 0.36, green: 0.44, blue: 0.95)

struct PanelView: View {
  let model: PanelModel

  var body: some View {
    Group {
      switch model.state {
      case .closed: closed
      case .open: surface { open }
      case .drag: surface { drag }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .environment(\.colorScheme, .dark)
  }

  @ViewBuilder private var closed: some View {
    if let count = model.collected {
      collecting(count)
    } else if let job = model.working.first {
      busy(job)
    } else if model.hasNotch {
      // Nothing is drawn over the camera housing; this only catches the pointer.
      Color.black.opacity(0.001)
    } else {
      Capsule().fill(Color.black.opacity(0.7)).overlay(Capsule().stroke(.white.opacity(0.35)))
    }
  }

  private func thumbnail(_ shot: Shot, height: CGFloat) -> some View {
    Group {
      if let image = DroppedFile.isPicture(shot.file)
        ? NSImage(contentsOf: shot.file) : NSWorkspace.shared.icon(forFile: shot.path)
      {
        Image(nsImage: image).resizable().scaledToFill()
      } else {
        Color.white.opacity(0.1)
      }
    }
    .frame(width: height * 1.6, height: height)
    .clipShape(RoundedRectangle(cornerRadius: 5))
  }

  /// The last shot on the left and the count on the right of the notch.
  private func collecting(_ count: Int) -> some View {
    HStack {
      if count > 0, let last = model.recent.first {
        thumbnail(last, height: 18)
      } else {
        Circle().fill(lapis).frame(width: 8, height: 8)
      }
      Spacer()
      Text("\(count)").font(.caption.bold()).monospacedDigit().foregroundStyle(.white)
    }
    .padding(.horizontal, 18)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(NotchShape(bottom: 16, shoulder: 8).fill(Color.black))
    .accessibilityLabel("Collecting screenshots, \(count) so far")
  }

  @ViewBuilder private func ring(_ job: JobQueue.Job) -> some View {
    Group {
      if case .running(let done) = job.state, done > 0 {
        ProgressView(value: done)
      } else {
        ProgressView()
      }
    }
    .progressViewStyle(.circular)
    .controlSize(.small)
  }

  /// A ring on the left of the notch and how many are left on the right.
  private func busy(_ job: JobQueue.Job) -> some View {
    HStack {
      ring(job)
      Spacer()
      Text("\(model.working.count)").font(.caption.bold()).monospacedDigit().foregroundStyle(.white)
    }
    .padding(.horizontal, 18)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(NotchShape(bottom: 16, shoulder: 8).fill(Color.black))
    .accessibilityElement(children: .combine)
    .accessibilityLabel("Working on \(job.title), \(model.working.count) to do")
  }

  private var shots: some View {
    HStack(spacing: 8) {
      ForEach(model.recent.prefix(3)) { shot in
        thumbnail(shot, height: 28)
          .onDrag { NSItemProvider(contentsOf: shot.file) ?? NSItemProvider() }
          .accessibilityLabel("Recent shot \(shot.file.lastPathComponent)")
      }
      Spacer()
      Button(model.collected.map { "Done (\($0))" } ?? "Start a set", action: model.onCollect)
      Button("Shelf", action: model.onShelf)
      Button("File Tools", action: model.onFiles)
    }
    .buttonStyle(.bordered)
  }

  private func surface(@ViewBuilder _ content: () -> some View) -> some View {
    content()
      .padding(.top, model.safeTop + 12)
      .padding([.horizontal, .bottom], 24)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .background(NotchShape(bottom: 34).fill(Color.black))
      .foregroundStyle(.white)
  }

  private var open: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 10) {
        Text("Clipboard: \(ClipboardRules.describe(model.clipboard))")
        if model.clipboard == .text && model.text == nil {
          Button("Read", action: model.onRead)
        }
        if let text = model.text {
          Text(text.prefix(48).replacingOccurrences(of: "\n", with: " "))
            .lineLimit(1).foregroundStyle(.secondary)
        }
        Spacer()
        Button(action: model.onPin) {
          Image(systemName: model.pinned ? "pin.fill" : "pin")
        }
        .accessibilityLabel(model.pinned ? "Unpin the panel" : "Keep the panel open")
        Button(action: model.onSettings) { Image(systemName: "gearshape") }
          .accessibilityLabel("Settings")
      }
      .buttonStyle(.bordered)
      tiles
      shots
      if let job = model.working.first {
        HStack(spacing: 10) {
          ring(job)
          Text(job.title).font(.caption).lineLimit(1).truncationMode(.middle)
          if model.working.count > 1 {
            Text("and \(model.working.count - 1) more").font(.caption).foregroundStyle(.secondary)
          }
          Spacer()
          Button("Cancel") { model.onCancelJob(job.id) }.buttonStyle(.bordered)
        }
      }
      if !model.message.isEmpty {
        Text(model.message).font(.caption).foregroundStyle(.secondary)
      }
    }
  }

  private var drag: some View {
    VStack(spacing: 12) {
      Text(model.dragTitle)
      tiles
      Text(model.message).font(.caption).foregroundStyle(.secondary)
      if !model.choices.isEmpty {
        Spacer(minLength: 0)
        HStack(spacing: 6) {
          ForEach(Array(model.choices.enumerated()), id: \.element) { index, choice in
            Text(choice.title).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
              .frame(maxWidth: .infinity, minHeight: 30)
              .background(
                RoundedRectangle(cornerRadius: 10)
                  .fill(index == model.choice ? lapis.opacity(0.55) : .white.opacity(0.1)))
          }
        }
      }
    }
  }

  private var tiles: some View {
    HStack(spacing: 8) {
      ForEach(Array(model.tiles.enumerated()), id: \.element) { index, tile in
        Button {
          if case .tool(let tool) = tile { model.onOpen(tool) }
        } label: {
          VStack(spacing: 6) {
            Image(systemName: tile.symbol).font(.title2)
            Text(tile.name).font(.caption).lineLimit(1).minimumScaleFactor(0.8)
          }
          .frame(maxWidth: .infinity, minHeight: 64)
          .background(
            RoundedRectangle(cornerRadius: 14)
              .fill(index == model.selected ? lapis.opacity(0.55) : .white.opacity(0.1)))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tile.name)
      }
    }
  }
}
