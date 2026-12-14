# Carrylet for Mac

A menu bar app. Rest the pointer at the top centre of the screen, or press
Control Option V, and pick a tool. Drag a text, JSON, log or CSV file there to open it.

```sh
pnpm mac:test    # tests
pnpm mac:build   # apps/mac/build/DerivedData/Build/Products/Release/Carrylet.app
```

Needs Xcode and XcodeGen (`brew install xcodegen`). macOS 14 or later.

The app is not signed with an Apple developer account and is not released.

## Layout

- `Core/`: logic with its own tests, no windows.
- `Sources/`: menu bar, panel, tool window, settings, and the view that shows the web tools.
- The tool screens are the web app's build, served from inside the app. Nothing is loaded
  from the internet.
