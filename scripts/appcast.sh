#!/bin/bash
# Signs the DMG and writes the update feed. Run after release.sh, with the same
# VERSION and BUILD_NUMBER. It is a step of its own so that nothing that builds
# the app can see the signing key.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-0.1.0}"
BUILD_NUMBER="${BUILD_NUMBER:-1}"
OUT="dist-release"
: "${SPARKLE_ED_PRIVATE_KEY:?Set the update signing key first.}"

signer="$(find apps/mac/build/Release/SourcePackages/artifacts -path '*/bin/sign_update' -not -path '*old_dsa*' | head -1)"
size="$(stat -f %z "$OUT/Carrylet.dmg")"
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
echo "Wrote $OUT/appcast.xml"
