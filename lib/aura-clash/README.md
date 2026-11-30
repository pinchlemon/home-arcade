# Aura Clash UI: the progress meter

`meter.js` is `meter/meter.js` from [finktheartist/aura-clash-ui](https://github.com/finktheartist/aura-clash-ui) (commit 5097316240b75a64fe9958ef4700c2f141d59bc3), by Justin Finkelman, MIT licence (`LICENSE`).

Changed here: its list of sound files keeps only the four the meter plays (LV.1, LV.2, LV.3 and the LV.3 hit), as `.m4a` files in `sounds/`, cut down from the repo's `.wav` files with ffmpeg (AAC, 96 kbps), so the game stays small offline. Its two WebGL2 canvases are also made with `preserveDrawingBuffer: true`, so the game can copy what they drew into its own picture (the Aura meter's IN GAME style). Nothing else in it is changed.

Used by Void Wizard's Lab, Screen shelf (`void-wizard/lab/hud.js`, Aura meter): it shows the Solid's resonance (0 to 5) as the meter's 0 to 100.
