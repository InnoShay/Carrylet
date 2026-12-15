#!/bin/bash
# Builds, signs and packages the Mac app and the extension. It publishes nothing.
#
#   SIGNING_MODE              free (default) or developer-id
#   SIGNING_IDENTITY          certificate name; "-" signs for this Mac only
#   VERSION                   for example 1.0.0
#   BUILD_NUMBER              must rise with every release
#   SPARKLE_PUBLIC_ED_KEY     put into the app; without it the app cannot update
#   SPARKLE_ED_PRIVATE_KEY    signs the update; without it no appcast is written
#   NOTARY_PROFILE            developer-id only, from `notarytool store-credentials`
set -euo pipefail
cd "$(dirname "$0")/.."

MODE="${SIGNING_MODE:-free}"
IDENTITY="${SIGNING_IDENTITY:--}"
VERSION="${VERSION:-0.1.0}"
BUILD_NUMBER="${BUILD_NUMBER:-1}"
PUBLIC_KEY="${SPARKLE_PUBLIC_ED_KEY:-}"
OUT="dist-release"
DERIVED="apps/mac/build/Release"

case "$MODE" in
  free) entitlements=(--entitlements apps/mac/Carrylet.entitlements); stamp=(--timestamp=none) ;;
  developer-id) entitlements=(); stamp=(--timestamp) ;;
  *) echo "SIGNING_MODE must be free or developer-id" >&2; exit 1 ;;
esac
if [[ "$MODE" == developer-id && "$IDENTITY" == "-" ]]; then
  echo "developer-id needs SIGNING_IDENTITY" >&2
  exit 1
fi

rm -rf "$OUT" "$DERIVED"
mkdir -p "$OUT"

pnpm --filter @carrylet/web run build
pnpm mac:gen
xcodebuild -project apps/mac/Carrylet.xcodeproj -scheme Carrylet -configuration Release \
  -derivedDataPath "$DERIVED" ONLY_ACTIVE_ARCH=NO \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  SPARKLE_PUBLIC_ED_KEY="$PUBLIC_KEY" build -quiet
app="$DERIVED/Build/Products/Release/Carrylet.app"

# Nested code first and the app last, never with --deep.
sign() { codesign --force --sign "$IDENTITY" --options runtime "${stamp[@]}" "$@"; }
sparkle="$app/Contents/Frameworks/Sparkle.framework"
sign "$sparkle/Versions/B/XPCServices/Installer.xpc"
sign --preserve-metadata=entitlements "$sparkle/Versions/B/XPCServices/Downloader.xpc"
sign "$sparkle/Versions/B/Autoupdate"
sign "$sparkle/Versions/B/Updater.app"
sign "$sparkle"
sign ${entitlements[@]+"${entitlements[@]}"} "$app"
codesign --verify --deep --strict "$app"

staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT
cp -R "$app" "$staging/"
ln -s /Applications "$staging/Applications"
hdiutil create -quiet -volname Carrylet -srcfolder "$staging" -format UDZO "$OUT/Carrylet.dmg"

if [[ "$MODE" == developer-id ]]; then
  sign "$OUT/Carrylet.dmg"
  xcrun notarytool submit "$OUT/Carrylet.dmg" --keychain-profile "${NOTARY_PROFILE:?}" --wait
  xcrun stapler staple "$OUT/Carrylet.dmg"
fi

sha="$(shasum -a 256 "$OUT/Carrylet.dmg" | cut -d' ' -f1)"
size="$(stat -f %z "$OUT/Carrylet.dmg")"
echo "$sha  Carrylet.dmg" > "$OUT/Carrylet.dmg.sha256"

if [[ -n "${SPARKLE_ED_PRIVATE_KEY:-}" ]]; then
  signer="$(find "$DERIVED/SourcePackages/artifacts" -path '*/bin/sign_update' -not -path '*old_dsa*' | head -1)"
  # The key goes in on standard input, never as an argument.
  signature="$(printf '%s' "$SPARKLE_ED_PRIVATE_KEY" | "$signer" --ed-key-file - -p "$OUT/Carrylet.dmg")"
  cat > "$OUT/appcast.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Carrylet</title>
    <item>
      <title>$VERSION</title>
      <sparkle:version>$BUILD_NUMBER</sparkle:version>
      <sparkle:shortVersionString>$VERSION</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>14.0</sparkle:minimumSystemVersion>
      <sparkle:releaseNotesLink>https://github.com/InnoShay/Carrylet/releases/tag/v$VERSION</sparkle:releaseNotesLink>
      <enclosure url="https://github.com/InnoShay/Carrylet/releases/download/v$VERSION/Carrylet.dmg"
        length="$size" type="application/octet-stream" sparkle:edSignature="$signature"/>
    </item>
  </channel>
</rss>
XML
else
  echo "No SPARKLE_ED_PRIVATE_KEY: no appcast written."
fi

pnpm --filter @carrylet/extension run build
cp apps/extension/dist/carrylet-chrome-*.zip "$OUT/carrylet-chrome.zip"
cp apps/extension/dist/carrylet-firefox-*.zip "$OUT/carrylet-firefox.zip"

# For the download page: paste into apps/web/src/release.json after publishing.
printf '{\n  "version": "%s",\n  "bytes": %s,\n  "sha256": "%s"\n}\n' "$VERSION" "$size" "$sha" > "$OUT/release.json"
ls -l "$OUT"
