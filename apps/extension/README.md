# Carrylet browser extension

Checks what you paste into AI chats for keys and personal details, puts real values
back into replies, and copies selected text in the shape another app wants.

## Try it (Chrome or Edge)

```sh
pnpm install
pnpm --filter @carrylet/extension run build
```

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on "Developer mode".
3. Press "Load unpacked" and choose `apps/extension/dist/chrome`.
4. Reload any chat page that was already open.

Firefox: open `about:debugging`, "This Firefox", "Load Temporary Add-on", and choose
`apps/extension/dist/firefox/manifest.json`.

## What has been tested

Automated tests load the extension into Chromium and use stand-in pages for the three
sites. The real sites, Edge and Firefox are not tested.

## Limits

Dragged text and attached files are not checked.
