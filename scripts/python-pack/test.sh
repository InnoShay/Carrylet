#!/bin/bash
# Unpacks a built pack somewhere else and does the two things the app asks of it,
# with the network shut off.
#
#   scripts/python-pack/test.sh PACK.zip
set -euo pipefail
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
/usr/bin/ditto -x -k "${1:?the zip}" "$work/addon"
python="$work/addon/python/bin/python3"
parts="$(cd "$(dirname "$0")" && pwd)/parts.json"
offline() { /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network*)' "$python" -I "$@"; }

cd "$work"
offline -c '
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
for name, word in (("a.docx", "alpha"), ("b.docx", "bravo")):
    d = Document(); d.add_paragraph(word); d.save(name)
book = Workbook(); book.active.append(["city", "count"]); book.active.append(["Pune", 3]); book.save("s.xlsx")
deck = Presentation(); slide = deck.slides.add_slide(deck.slide_layouts[0]); slide.shapes.title.text = "Quarterly plan"; deck.save("t.pptx")
'
offline -m markitdown s.xlsx -o s.md
grep -q Pune s.md
offline -m markitdown t.pptx -o t.md
grep -q "Quarterly plan" t.md
offline -c '
from docx import Document
from docxcompose.composer import Composer
joined = Composer(Document("a.docx")); joined.append(Document("b.docx")); joined.save("j.docx")
words = " ".join(p.text for p in Document("j.docx").paragraphs)
assert "alpha" in words and "bravo" in words, words
'
# Every package and its licence, so the list can be read in the build log.
offline -c '
from importlib.metadata import distributions
for d in sorted(distributions(), key=lambda d: d.metadata["Name"].lower()):
    m = d.metadata
    said = m.get("License-Expression") or "; ".join(c.split(" :: ")[-1] for c in m.get_all("Classifier", []) if c.startswith("License")) or (m.get("License") or "not stated").splitlines()[0]
    print("licence:", m["Name"], d.version, "|", said[:80])
'
# A part that is not listed has had no one look at its licence.
offline -c '
import json, sys
from importlib.metadata import distributions
plain = lambda name: name.lower().replace("_", "-")
listed = {plain(part["name"]) for part in json.load(open(sys.argv[1]))}
unlisted = sorted({plain(d.metadata["Name"]) for d in distributions()} - listed)
sys.exit("not in parts.json: " + ", ".join(unlisted) if unlisted else 0)
' "$parts"
echo "The pack works."
