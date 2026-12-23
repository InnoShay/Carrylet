#!/bin/bash
# Makes the installer disk image, with the background that says where to drag.
#
#   scripts/dmg/make.sh Carrylet.app OUTPUT.dmg
#
# dmgbuild writes the window's layout itself, so Finder is not scripted and this
# works on a build machine with no one signed in.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="${1:?the app}"
out="${2:?where to write the disk image}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  python3 -m venv "$work/venv"
  "$work/venv/bin/pip" install --quiet --only-binary :all: \
    dmgbuild==1.6.7 ds_store==1.3.1 mac_alias==2.2.2
  APP="$app" BACKGROUND="$here/background.png" \
    "$work/venv/bin/python" -m dmgbuild -s "$here/settings.py" Carrylet "$out"
else
  echo "Python 3.10 or newer is not here: the disk image gets a plain window." >&2
  mkdir "$work/staging"
  cp -R "$app" "$work/staging/"
  ln -s /Applications "$work/staging/Applications"
  hdiutil create -quiet -volname Carrylet -srcfolder "$work/staging" -format UDZO "$out"
fi
