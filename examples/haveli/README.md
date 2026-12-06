# Kesar Mahal: an example to try Brushup on

A small, realistic site (React, Vite, Tailwind CSS v4) for a made-up heritage hotel, drawn in the same halftone print style as the Brushup website. It is here so you can try Brushup on something that looks like a real project: components, design tokens, real layout.

```bash
cd examples/haveli
npm install
npm run dev
```

Open the address Vite prints. The Brushup panel is on the page (it is wired in `vite.config.ts` with one line).

## Things to try

- **Double-click the headline** and rewrite it. Open the **Changes** tab to see the one line it changed in `Hero.tsx`.
- **Select "See the rooms"** and change its height or padding in the Style tab. Brushup writes Tailwind classes.
- **Select a room card** and press **Alt+Up / Alt+Down** to reorder it, **Ctrl/Cmd+D** to copy it, **Delete** to remove it. All undoable.
- **Pick a text size** from the chips in the Style tab, or a **theme colour** from the swatches. The colours come from the `@theme` block in `src/index.css`.
- Open the **Checks** tab. A few small problems were left in on purpose so there is something to find:
  - the line under the booking bar is too faint (low contrast),
  - the camel photo in Experiences has no alt text (select it and use **Image** in the Style tab),
  - one margin in Our story is 15px, which is off the 4px grid.

Everything you do is written into `src/`. Run `git diff` to see exactly what changed, or `git checkout src` to put it all back.

The artwork is in `public/art`. Kesar Mahal, its rooms and prices are made up.
