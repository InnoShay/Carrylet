#!/bin/bash
# Builds, signs and packages the Mac app and the extension. It publishes nothing.
# scripts/appcast.sh then signs the update feed.
#
#   SIGNING_MODE              free (default) or developer-id
#   SIGNING_IDENTITY          certificate name; "-" signs for this Mac only
#   VERSION                   for example 1.0.0
#   BUILD_NUMBER              must rise with every release
#   SPARKLE_PUBLIC_ED_KEY     put into the app; without it the app cannot update
#   NOTARY_PROFILE            developer-id only, from `notarytool store-credentials`
#   PYTHON_PACKS              folder holding both carrylet-python-*.zip files; without
#                             it the app does not offer the Python add-on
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

# The app is built knowing what each add-on pack must hash to.
python_arm=""
python_intel=""
if [[ -n "${PYTHON_PACKS:-}" ]]; then
  cp "$PYTHON_PACKS/carrylet-python-arm64.zip" "$PYTHON_PACKS/carrylet-python-x86_64.zip" "$OUT/"
  python_arm="$(shasum -a 256 "$OUT/carrylet-python-arm64.zip" | cut -d' ' -f1)"
  python_intel="$(shasum -a 256 "$OUT/carrylet-python-x86_64.zip" | cut -d' ' -f1)"
fi

pnpm --filter @carrylet/web run build
pnpm mac:gen
xcodebuild -project apps/mac/Carrylet.xcodeproj -scheme Carrylet -configuration Release \
  -derivedDataPath "$DERIVED" ONLY_ACTIVE_ARCH=NO \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  SPARKLE_PUBLIC_ED_KEY="$PUBLIC_KEY" \
  CARRYLET_PYTHON_ARM="$python_arm" CARRYLET_PYTHON_INTEL="$python_intel" build -quiet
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

scripts/dmg/make.sh "$app" "$OUT/Carrylet.dmg"

if [[ "$MODE" == developer-id ]]; then
  sign "$OUT/Carrylet.dmg"
  xcrun notarytool submit "$OUT/Carrylet.dmg" --keychain-profile "${NOTARY_PROFILE:?}" --wait
  xcrun stapler staple "$OUT/Carrylet.dmg"
fi

sha="$(shasum -a 256 "$OUT/Carrylet.dmg" | cut -d' ' -f1)"
size="$(stat -f %z "$OUT/Carrylet.dmg")"
echo "$sha  Carrylet.dmg" > "$OUT/Carrylet.dmg.sha256"

pnpm --filter @carrylet/extension run build
cp apps/extension/dist/carrylet-chrome-*.zip "$OUT/carrylet-chrome.zip"
cp apps/extension/dist/carrylet-firefox-*.zip "$OUT/carrylet-firefox.zip"

# For the download page: paste into apps/web/src/release.json after publishing.
printf '{\n  "version": "%s",\n  "bytes": %s,\n  "sha256": "%s"\n}\n' "$VERSION" "$size" "$sha" > "$OUT/release.json"
ls -l "$OUT"
