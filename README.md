# Carrylet

Small tools for the things you move between apps. Your content stays on your device.

Carrylet is a web app, a browser extension and a Mac app. The web app is live at
<https://carrylet.luckyjournals.workers.dev>. The extension and the Mac app are not
released yet.

![The home page](docs/home.jpg)

| Safe Paste | Clean Copy |
|---|---|
| ![Safe Paste hiding a key, a password and an email](docs/safe-paste.jpg) | ![Clean Copy making an answer ready for WhatsApp](docs/clean-copy.jpg) |

## The tools

| Tool | What it does |
|---|---|
| Clean Copy | Makes a copied answer look right where you paste it |
| Safe Paste | Hides keys, passwords and personal details, then puts them back in the reply |
| What Changed | Shows what differs between two versions of code or writing |
| Fix JSON | Repairs broken JSON and says what it changed |
| Table Mover | Moves a table between apps without losing its shape |
| Log Trim | Cuts a long log to the lines that matter |
| Chat Card | Turns an answer into a picture you can share |
| Screenshot Shelf | Collects screenshots and sends them as one |
| File Tools | Converts, shrinks, joins and locks files without uploading them |

## Use it

Open the [website](https://carrylet.luckyjournals.workers.dev) and paste. There
is nothing to sign up for. To install it, use your browser's "Install" or "Add to
Dock" menu.

## Try it from the source

Needs Node 24 or newer and pnpm.

```sh
pnpm install
pnpm dev
```

The browser extension:

```sh
pnpm --filter @carrylet/extension build
```

Then load `apps/extension/dist/chrome` as an unpacked extension.

The Mac app needs macOS 14 or newer, Xcode and XcodeGen:

```sh
pnpm mac:build
```

The app is at `apps/mac/build/DerivedData/Build/Products/Release/Carrylet.app`.

## Privacy

What you work on is never sent anywhere. The website and the Mac app count which
tool was used, with no content, and you can turn that off. See the privacy page
in the app.

## Development

```sh
pnpm exec playwright install chromium firefox webkit
pnpm verify      # checks, tests, build, size limit, browser tests, licences
pnpm mac:test    # the Mac app
```

Licence: [MIT](LICENSE). Shipped packages: [THIRD_PARTY_LICENCES.md](THIRD_PARTY_LICENCES.md).
Reporting a security problem: [SECURITY.md](SECURITY.md).
