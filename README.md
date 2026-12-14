# Carrylet

Small tools for the things you move between apps. Your content stays on your device.

In early development. There is nothing to download yet.

## What is here so far

The engine, in [packages/engine](packages/engine), with tests:

- cleaning a copied answer for the place you are pasting it;
- finding keys, passwords and personal details, and swapping them for stand-ins;
- putting the real values back into a reply.

The screens for these are not on `main` yet.

## Development

Needs Node 24 or newer and pnpm.

```sh
pnpm install
pnpm exec playwright install chromium firefox webkit
pnpm dev       # web app on your machine
pnpm verify    # checks, tests, build, size limit, browser tests, licences
```

Licence: [MIT](LICENSE). Shipped packages: [THIRD_PARTY_LICENCES.md](THIRD_PARTY_LICENCES.md).
