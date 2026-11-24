# Design: Starboard, in Deep Space

This file describes the look of the app in words. Its tokens are in `design/theme.json`. Re-read this before changing the page.

- **Product.** Starboard. The toolbar holds the wordmark: a crown icon on the accent, then the name in the display face.
- **Theme.** Deep Space, written by hand rather than from the `midnight` preset. Midnight's navy, gold and serif read as a club room. The brief asked for a sci-fi look, and the cool navy with one cyan accent does that better.
- **Ground.** Dark only. The ground is deep navy (`#050a17`); cards and the toolbar sit on slightly lifted navy. There is no light mode. In immersive mode the navy surfaces stay and the frame's photo shows through.
- **One accent.** Cyan (`#3ddcff`), as both `primary` and `brand`. It marks the wordmark, the one default button, focus, the selected square and the last move, and nothing else. Status colour is semantic: green for "to move" and play, red for check and mate, amber for stalemate.
- **Pieces.** These are the catalogue's paper and ink (`data-piece`), each outlined in the other, so they read the same in every theme.
- **Type.** The display face is squared and technical: Orbitron where installed, then Bahnschrift, Eurostile, DIN Alternate, Segoe UI. It is used for the wordmark and the large status line ("White to move"), with a small uppercase eyebrow above that line. Body text keeps the brand's sans.
- **Icons.** There are four, each with a job:
  - crown, the mark;
  - undo-2, Undo;
  - rotate-ccw, New game;
  - trophy, the result.
- **Shape and rhythm.** Radii are tighter than the brand's (0.25 to 0.75 rem). Spacing is generous (gaps of 1.5 to 2 rem). The board is the largest thing on every screen. Its coordinates sit beside it on the ground, not inside the squares, where they could not reach 4.5:1.
- **Restraint.** No glow, no gradients and no colour outside the theme's roles. Every pair of text and surface passes 4.5:1.
