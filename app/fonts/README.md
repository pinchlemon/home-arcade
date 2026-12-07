# Hedron Sans

Hedron's font: **Chakra Petch** by Cadson Demak (SIL Open Font License 1.1, `OFL.txt`), with these edits:

- **Digits**: all one width (the 0's), so counts and values line up and don't shift. Taken out of kerning.
- **Middle dot ·**: Hedron's pentagon face with a round hole, in place of the square dot.
- **R**: a straight diagonal leg from the middle of the bowl.
- **G**: a sharp bottom-right corner.

Under the licence an edited font gets its own name, so it's called Hedron Sans.

## Rebuild

```
python3 app/fonts/build/build.py app/fonts
```

`build/src/` has the original Chakra Petch files (Google Fonts). `build/custom.py` draws each edit from the
font's own measurements (stem width, counters, corner cuts), so every weight matches; `build/build.py` picks the
edits (`EDITS`), names the font and writes the four weights as Latin-only `.woff2`. Needs `pip install fonttools brotli shapely`.

After a rebuild, bump the version (see CLAUDE.md) so phones pick up the new files.
