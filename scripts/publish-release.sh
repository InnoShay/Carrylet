#!/bin/bash
# Makes a draft release from the files the release workflow built for a tag.
# It publishes nothing: you open the draft, check it and press Publish.
#
#   scripts/publish-release.sh v1.0.0
set -euo pipefail

tag="${1:-}"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Give a version tag, for example v1.0.0" >&2; exit 1; }

# The build must be of the commit the tag points to now, not of an earlier tag of that name.
commit="$(gh api "repos/{owner}/{repo}/commits/$tag" --jq .sha)"
run="$(gh run list --workflow release.yml --commit "$commit" --status success --limit 1 --json databaseId --jq '.[0].databaseId // empty')"
[[ -n "$run" ]] || { echo "No successful release build of $tag as it is now." >&2; exit 1; }

folder="$(mktemp -d)"
trap 'rm -rf "$folder"' EXIT
gh run download "$run" --name carrylet-release --dir "$folder"

# A release missing one of these breaks the download links or the updates.
for name in Carrylet.dmg Carrylet.dmg.sha256 appcast.xml carrylet-chrome.zip carrylet-firefox.zip release.json \
  carrylet-python-arm64.zip carrylet-python-x86_64.zip; do
  [[ -s "$folder/$name" ]] || { echo "The build has no $name. Nothing was made." >&2; exit 1; }
done
(cd "$folder" && shasum -a 256 -c Carrylet.dmg.sha256 >/dev/null) || { echo "The DMG does not match its checksum. Nothing was made." >&2; exit 1; }

gh release create "$tag" --draft --verify-tag --title "Carrylet ${tag#v}" --generate-notes \
  "$folder/Carrylet.dmg" "$folder/Carrylet.dmg.sha256" "$folder/appcast.xml" \
  "$folder/carrylet-chrome.zip" "$folder/carrylet-firefox.zip" \
  "$folder/carrylet-python-arm64.zip" "$folder/carrylet-python-x86_64.zip"

cp "$folder/release.json" "$(dirname "$0")/../apps/web/src/release.json.next"
echo "Draft made. After you publish it, rename apps/web/src/release.json.next to release.json and deploy."
