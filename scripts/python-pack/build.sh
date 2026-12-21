#!/bin/bash
# Builds the Python add-on: a self-contained Python with MarkItDown and docxcompose.
#
#   scripts/python-pack/build.sh arm64|x86_64 OUTPUT.zip
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
arch="${1:?arm64 or x86_64}"
out="${2:?where to write the zip}"
[[ "$out" == /* ]] || out="$PWD/$out"

# Official builds, pinned by the SHA-256 their release lists.
RELEASE=20261215
VERSION=3.12.16
case "$arch" in
  arm64) target=aarch64; sha=608715a9847420a9928bdf8d2fb8138b85fdd688880a5f957c25513160597255 ;;
  x86_64) target=x86_64; sha=c6383b7e07bfda82bde259e716b1a66b57e794601bc883c4a60a14d5685fa995 ;;
  *) echo "arm64 or x86_64" >&2; exit 1 ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
file="cpython-$VERSION+$RELEASE-$target-apple-darwin-install_only_stripped.tar.gz"
curl --fail --silent --show-error --location --output "$work/$file" \
  "https://github.com/astral-sh/python-build-standalone/releases/download/$RELEASE/$file"
echo "$sha  $work/$file" | shasum -a 256 -c - >/dev/null

mkdir "$work/pack"
tar -xzf "$work/$file" -C "$work/pack"
# Wheels only, so nothing from a package runs while it is being installed.
"$work/pack/python/bin/python3" -I -m pip install --quiet --only-binary :all: \
  --no-compile -r "$here/requirements.txt"
"$work/pack/python/bin/python3" -I -m pip freeze
/usr/bin/ditto -c -k --norsrc "$work/pack" "$out"
ls -l "$out"
