# Aster's look

Aster uses the design system's `noir` preset (`design/theme.json`), with no roles changed.

- **Colour:** near-black ground, cream ink, and one gold accent. The gold is kept for the charts, the proposal dot and the tip's icon.
- **Type:** the brand's display face for the wordmark and the page titles; tabular figures for money.
- **Light and dark:** the preset is dark in both, and in immersive the ground lets the frame show through.

The layout is shadcn/ui's dashboard block, in the catalogue's shadcn components:

- a sidebar with the wordmark, the one filled button (Add deal) and a menu of three sections;
- a page header: an eyebrow, the title in the display face, and one line;
- four section cards, each a label, a large figure, a badge saying how the last request moved it, a sparkline and two lines of footer;
- a chart card whose toggle group chooses the series;
- tables in a container with a muted head, and a dot beside each stage, never a coloured pill;
- one icon per meaning (the wordmark, the three sections, the trend in a badge, search, add, restore, proved), never decoration.
