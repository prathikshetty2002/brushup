<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/lockup-horizontal-reversed.svg">
    <img src="brand/lockup-horizontal.svg" alt="Brushup" width="340">
  </picture>
</p>

# Brushup

**Small UI fixes. Zero tokens.** A visual canvas that runs next to your coding agent. Click anything on your running app, change it, and the edit is written straight into your source.

**[Website and live demo](https://brushup.site)** · [Guide](docs/GUIDE.md) · [Example project](examples/haveli)

<p align="center">
  <img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/brushup-demo.gif" alt="Brushup on the Kesar Mahal example: retyping a headline, resizing a button, and fixing a contrast problem from the Checks tab" width="860">
</p>
<p align="center"><sub>Brushup on the <a href="examples/haveli">Kesar Mahal example</a> (React, Vite, Tailwind). <a href="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/brushup-demo.mp4">Watch the full 60-second walkthrough</a>.</sub></p>

1. **Trivial changes never touch an LLM.** Drag, resize, retype and re-space elements on the canvas; the edit is written straight into your source (HTML, CSS, JSX, Tailwind). No prompt, no screenshot, no tokens.
2. **Notes make Claude's changes better.** Pin a note on an element, a section or a component. Claude reads `.brushup/notes.md`, which says what you want and exactly which file and line it lives in.

When your agent changes the code, the canvas updates in place.

**New here? Read the [step-by-step guide](docs/GUIDE.md)** (setup, the three workflows with Claude Code, troubleshooting), or run the [Kesar Mahal example](examples/haveli) and try it on a real-looking site in two minutes. You can also [try the panel in your browser](https://brushup.site/#try) without installing anything.

## What it looks like

<p align="center">
  <a href="https://brushup.site"><img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/site.jpg" alt="The Brushup website: Small UI fixes. Zero tokens., over a halftone print of a sandstone palace at sunset" width="900"></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/hero.jpg" alt="A headline selected on the Kesar Mahal example, with the Brushup Style panel showing its size, colour and Tailwind text-size chips" width="900">
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/changes.png" alt="A button retyped to Choose your room, beside the one-line diff in Hero.tsx"><br><sub><b>Edit on the page.</b> Retype a button and Brushup changes that one line in <code>Hero.tsx</code>. Sizes and colours come from your Tailwind theme.</sub></td>
    <td width="50%" valign="top"><img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/checks.png" alt="A faint line under the booking bar and the Checks tab explaining its contrast"><br><sub><b>Checks.</b> Accessibility and design problems, the standard behind each, and a one-click fix.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/notes.png" alt="A note pinned to the booking form asking for a date picker"><br><sub><b>Notes for Claude.</b> Pin work that needs real code; Claude gets the file, line and element.</sub></td>
    <td valign="top"><img src="https://raw.githubusercontent.com/prathikshetty2002/brushup/main/docs/media/layers.png" alt="The Layers tab"><br><sub><b>Layers.</b> The page as a tree, with component names. Search it, reorder, wrap.</sub></td>
  </tr>
</table>

| | Static HTML | Vite (React) | Vite (Vue, Svelte), SvelteKit | Next.js (App Router) |
| --- | --- | --- | --- | --- |
| Edits go to | HTML / linked CSS | JSX: Tailwind classes or `style={{}}` | the template: Tailwind classes or `style=""` | JSX: Tailwind classes or `style={{}}` |
| shadcn/ui | n/a | yes | its Vue and Svelte ports, untested | yes |
| Live updates | Brushup's file watcher | Vite HMR | Vite HMR | Next Fast Refresh |
| Notes | yes | yes | yes | yes |

## Tested on

| | Tested | Notes |
| --- | --- | --- |
| Node | 26 locally; **20.9, 22 and 24 in CI** | Node 22 and 24 run the full test suite; Node 20.9 installs the packed package and exercises the commands, both module formats, the MCP server and the static server (the test tooling itself needs Node 22+) |
| Next.js | 16.4 and 15.5, each with Turbopack and webpack, App Router and Pages Router | `>=15.3` is the lowest version with the stable `turbopack.rules` config; Next 14 is untested |
| Vite | 8 | plugin API is unchanged back to 5, untested |
| React Router | 7 (Vite, server-rendered) with Tailwind 4 | tried by hand: text and style edits write back. The canvas loads from `app/root.tsx`. Remix on Vite also works: tried by hand, the canvas loads and nudge, text and delete edits write back |
| React | 19 | |
| Vue | 3.5 on Vite 8, in a small real app | 3.4 is the lowest version that works (older ones don't give the template's positions) |
| Svelte, SvelteKit | Svelte 5.63 on Vite 8 and SvelteKit 3.7, in small real apps | Svelte 4 isn't supported |
| Tailwind | 4.3 and 3.4 | the installed version decides whether off-scale values become `ml-9.5` (v4) or `ml-[38px]` (v3) |
| shadcn/ui | current Base UI version | Radix-based versions forward props the same way, untested |
| Browser | Chrome by hand; Chromium, Firefox and WebKit (Safari's engine) driven by CI | the CI check selects, edits in the panel, drags, edits text and undoes in each, on Linux; Safari itself and mobile browsers are untested |
| OS | Linux locally; Windows and macOS in CI | CI runs the whole test suite and the packed package on both; the canvas itself has only been driven by hand on Linux |

## Quick start (Next.js + Tailwind + shadcn/ui)

```bash
npx brushup init --mcp         # one command: adds brushup to your project (with your package manager), wires next.config / layout / vite.config, adds Claude instructions + the MCP server, ignores .brushup/ in git (--no-install and --no-wire skip those steps)
```

```ts
// next.config.ts
import { withBrushup } from "brushup/next";
export default withBrushup(nextConfig);
```

```tsx
// app/layout.tsx  (inside <body>)
import { BrushupScript } from "brushup/next/script";
...
<BrushupScript />
```

Run `next dev` as usual. `withBrushup` only acts in `next dev`; in `next build` it does nothing, and `<BrushupScript />` renders nothing (a production build contains no Brushup code or tags; verified on Next 16.4 with Turbopack).

It tags JSX through a build loader that works under both Turbopack (`turbopack.rules`) and webpack. Your own loaders and `webpack()` function keep working. Options: `withBrushup(config, { style: 'auto' | 'tailwind' | 'inline', components: true })`.

## Quick start (Vite + React)

```ts
// vite.config.ts
import brushup from 'brushup/vite'
export default defineConfig({ plugins: [react(), tailwindcss(), brushup()] })
```

## Quick start (Vite + Vue, Svelte or SvelteKit)

```ts
// vite.config.ts: add brushup() after your framework's plugin
import brushup from 'brushup/vite'
export default defineConfig({ plugins: [vue(), brushup()] }) // or svelte(), or sveltekit()
```

`npx brushup init --mcp` adds it for you.

## Quick start (plain HTML)

```bash
npx brushup page.html          # http://127.0.0.1:4321
```

## Using the canvas

| Action | How |
| --- | --- |
| Select | Click an element (`Parent` selects its container, `Esc` deselects) |
| Move the panel | **Drag its header** anywhere; the spot is remembered. The dock button snaps it back to a side (and flips sides) |
| Margin and padding | One nested box in the Style panel: the eight values sit on their sides, and **dragging a cell sideways** scrubs it (a click edits the number). The panel hops to the other side when a newly selected element is under it, and fades while you drag on the page |
| Undo from the toast | Every save shows a toast with **Undo**; errors and warnings stay until dismissed |
| Colour | A swatch plus a **hex box** (`#abc`, `#aabbcc`, `#aabbcc80`) in the Style panel |
| Open in editor | In dev modes the selected element's `file:line` is a link that opens your editor at that line (VS Code by default; `localStorage['brushup:editor'] = 'cursor' \| 'windsurf' \| 'zed' \| 'vscode-insiders'`), with a button that copies the path |
| Scrub a value | **Drag a field's label** sideways in the Style panel (Shift = ×10): the page previews it live and the drop saves it. **↑/↓** in a field steps it (Shift ×10, Alt ×0.1) |
| Rubber-band | Drag a box from empty space (or **Alt+drag** from anywhere) to select everything it fully contains; **Shift** adds to the selection |
| Select several | **Shift+click** to add or remove. Moves, nudges, handle drags and Style-panel changes apply to all of them as **one undo step** |
| Move | Drag (Shift locks to one axis) or arrow keys (Shift = 10px). The element **snaps to the edges and centres of its neighbours** within 5px, with guide lines; hold **Ctrl/Cmd** to move freely |
| Resize | Drag the squares on any edge or corner. The left and top edges (and the corners that include them) also shift the element, by the same amount, with `left`/`top` or margins |
| Padding | Drag the **green** grips just inside each edge inward to grow it (hidden on elements smaller than 48px) |
| Margin | Drag the **orange** grips just outside each edge outward to grow it |
| Snap | Handle drags snap to the 4px grid (Tailwind's spacing step); hold **Shift** for 1px precision. A label shows the value as you drag, and hovering a padding/margin grip shades the area |
| Component looks | Select a component (a shadcn/ui `<Button>`) and click one of the choices its source offers (`variant`, `size`, or `loading` on and off); it is written where the component is used |
| Edit text | Double-click an element that only contains text; Enter commits, Esc cancels |
| Type, spacing, size | Fields in the **Style** tab |
| Add a note | Select an element, press **N** (or Notes tab) |
| Duplicate or delete | **Ctrl/Cmd+D** or **Delete** (or the buttons): written to your source, undoable. Refuses list items, conditionals and component roots, with the reason |
| Swap an image, write alt text | Select an image: the **Image** section in the Style tab. Choose a file (saved into your project) or type a source; write alt text or mark it decorative |
| Reorder or wrap | **Alt+Up / Alt+Down** swaps with the neighbour; **Ctrl/Cmd+Alt+G** wraps in a `<div>` (or the Layers tab buttons). Undoable |
| See the page's structure | **Layers** tab: the elements as a tree with a filter box, folding for big pages, and click to select |
| Check accessibility and design | **Checks** tab: 15 accessibility and 11 design checks (contrast, tap size, alt text, keyboard access, headings; spacing grid, line length, hierarchy, type scale, stretched images, clipped text…). No AI, no tokens. Each says where its number comes from (WCAG, Figma, Material, Apple, Baymard) and links to it; one-click fixes where a style edit can do it, Send to Claude for the rest, and Ignore for the ones that don't fit (saved with the project) |
| Know before it mixes in | The first edit to a file that already has uncommitted changes says so (once per file), so you can commit first |
| Line things up | Shift-click two or more elements: align edges or centres, or space three or more evenly. Written as the same margin or `top`/`left` edit a drag makes |
| Share notes with a team | `npx brushup init --share-notes`, then commit `.brushup/notes/`: one file per note, so teammates' notes merge with `git pull` and never conflict. Off by default; the rest of `.brushup/` stays local |
| Review what changed | **Changes** tab: the git diff against your last commit, files Brushup edited marked, Copy diff |
| See what you saved | **Changes** tab: an estimate of the tokens your canvas edits saved this session and in the project (`brushup stats` in a terminal). It is labelled an estimate, errs low, and [the guide](docs/GUIDE.md#how-the-token-estimate-works) lists its sources |
| Undo / redo | `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` |
| Use the page normally | Switch to **Preview** |

Handles write the same way as every other edit (a Tailwind class, inline style or CSS rule, at the component usage site for shadcn). When several elements are selected and one handle is dragged, every selected element gets the same resulting value. Elements that come from one JSX line (a `.map()`) are patched once.

## Notes for Claude

Press **N** on a selected element, choose what it is, and say what should change:

- **Element**: "this card feels cramped".
- **Section**: name a region ("Hero", "Pricing cards") so you can refer to it later.
- **Component**: "this is the primary button pattern, keep it consistent".

Notes show as numbered pins on the page and in the **Notes** tab (Locate, Edit, Done, Delete). They are saved to:

- `.brushup/notes.md`: what Claude reads. Each open note has your text, the file and line of the element (and, for shadcn components, the place the component is used), its classes and text. Numbers match the pins.
- `.brushup/notes.json`: the data. Claude (or you) can set a note's `"status"` to `"done"` and the canvas updates.
- `.brushup/edits.jsonl`: every manual edit you made, so Claude keeps them. `.brushup/selection.json` is what is selected right now.

`npx brushup init` adds a short block to `CLAUDE.md` telling Claude Code to read these before changing UI. It only touches the block between its `<!-- brushup:start -->` / `<!-- brushup:end -->` markers and is safe to re-run. It also writes a `/brushup-notes` command, so in Claude Code you type that one word to have Claude handle your open notes (`/brushup-notes pricing page` narrows it).

Notes are anchored by the build's source tags when present and by a fingerprint (tag, classes, text) otherwise, so they survive code moves and also work on pages with no plugin.

## MCP server for Claude Code

The files in `.brushup/` already work with any agent. The MCP server is the faster, richer path: Claude asks for exactly what it needs, and can ask the **open canvas** how something renders instead of asking you for a screenshot.

```bash
npx brushup init --mcp          # writes .mcp.json (other servers untouched); Claude Code asks you to approve it once
npx brushup init --mcp --agents  # also: the same instructions in AGENTS.md (Codex, Cursor, Copilot…), the server in .cursor/mcp.json, and the exact command for Codex and the snippet for Gemini CLI
# or, per user:  claude mcp add brushup -- npx brushup-mcp
```

| Tool | What it gives Claude |
| --- | --- |
| `brushup_get_notes` | Your pinned notes (open by default), each with the file and line, the component usage site, the element's classes/text, and the pin number you see on the canvas. `since` returns only what is new, and the answer carries the `cursor` to pass next time |
| `brushup_update_note` | Mark a note done or reopen it, with a one-line `reply` saying what Claude did. The only write: it changes `.brushup/notes.json`, never your source |
| `brushup_get_selection` | The element you have selected right now, to resolve "this" |
| `brushup_recent_edits` | Your latest manual tweaks (newest first, batches flattened) so Claude keeps them. Each is marked `locked` (made on purpose, don't revert it), and `since` works here too |
| `brushup_inspect` | How the selected element, or the element a note is pinned to, renders **right now**: position and size, computed layout / spacing / typography / colours, whether it overflows, its parent. Needs the app running and open in a browser |
| `brushup_check` | The accessibility and design problems on the open page (contrast, tap size, alt text, headings, spacing, line length, stretched images…), each with where it is written, the standard or guideline behind it, and the style change that fixes it. Fixed rules: no screenshot, no tokens |
| `brushup_console` | Errors, warnings, uncaught exceptions and unhandled promise rejections the page logged since the canvas loaded, newest first, with a short stack |

Everything except `brushup_update_note` is read-only. Claude still changes your code with its normal file tools.

**How it works.** Each Brushup server (static, Vite, Next) writes `.brushup/host.json` with its address. The MCP process (started by Claude Code in your project folder; `--root` or `BRUSHUP_ROOT` override it) connects to it as an *agent* and forwards a question to the browser tab you used most recently; the page answers from the live DOM. Notes, selection and edits are read from `.brushup/` directly, so those tools work even when no dev server is running; `brushup_inspect` says clearly when it can't reach one. Long class lists are capped at 12 (with the total) so shadcn components don't flood the context.

## How edits are written

Source files are the single source of truth; the canvas holds no state of its own.

**JSX (Vite and Next.js)**
- **CSS Modules:** an element whose `className` uses a module class (`styles.card`, `styles['card']`, `clsx(styles.card, …)`) can have the module's own rule edited: tick "Edit the shared CSS rule" in the Style panel and the matching `.card { … }` in the `.module.css` file is changed (every use of that class changes). Without it, the element gets an inline style as before.
- Tailwind projects get Tailwind's own utilities: values on the default spacing scale become plain classes (`ml-10`, `-mt-4`, `w-64`, `gap-3`, and any half-step such as `ml-9.5` on Tailwind 4), and everything else an arbitrary value (`ml-[38px]`, `text-[40px]`). Each edit replaces the utility it conflicts with. Plain classes are only written when the page's root font size is 16px and assume the default spacing scale; with a customised scale, values still work but may not be what you'd have typed; variants like `md:ml-8` are left alone, and the canvas warns when one would still win (or, for a computed `className` that falls back to inline style, would be overridden). Replacing a named size such as `text-5xl` also pins its line-height so spacing doesn't change. Other projects get `style={{ marginLeft: 38 }}`.
- **Text from data:** double-click text that is rendered from a literal list in the same file (`items.map((f) => <p>{f.body}</p>)`, or a destructured `({ body })`) and the string in that item of the list is edited, not the JSX. The canvas sends which item it was and what the text was; if the page doesn't show what the data says (a filter, a sort) the edit is refused. `{"Save"}` and `{`Save`}` are edited in place. Text from props, state, a constant, a filtered list or a translation file is found by its value: if exactly one place in the project writes it, that place is edited (with a warning that everything using it changes); if several do, the edit is refused and lists them. Text from a database, an API or a CMS can't live in source, so the canvas restores it and pins a note for Claude instead.
- **shadcn/ui and other component libraries:** the build tags both host elements (`data-brushup-src`) and component usages (`data-brushup-use="file:line:col#Button"`), and the tag reaches the DOM through the component's `{...props}`. Edits go to the **usage site** (`<Button className="h-[40px]">`), so tweaking one button doesn't change every button; the component's own `cn()`/tailwind-merge resolves the conflict. Text written in the usage (`<Button>Save</Button>`) is edited there.
- Fragments, `Suspense`, context providers and other components that take no props are never tagged.
- **Dynamic code is never guessed at.** `className={cn('p-4', active && 'ml-2', className)}` (also `clsx`, `classNames`, `cx`, `twMerge`) and template literals are edited in their plain string parts, and the conditional parts are left alone with a warning if they set the same property. With no plain string to write into (`cn(buttonVariants(), className)`) it falls back to an inline style. A `style` variable, or text that comes from `{expression}`, is refused with the reason.
- Elements rendered from one JSX line (a `.map()`, a reused component) change together; the canvas says how many share it. Tick *Edit the shared CSS rule* to change a CSS rule on purpose.

**Vue and Svelte (Vite, SvelteKit)**
- Files are read with your project's own compiler (Vue 3.4+, Svelte 5+), and the same rules as JSX apply: small splices, components edited where they are used, and a refusal with the reason when something is computed.
- **Classes:** a plain `class` is rewritten. In `:class="['px-4', on && 'mt-8']"`, `class={[…]}` or `class="px-4 {x}"` only the plain part is, with a warning if a conditional part sets the same property.
- **Styles:** without Tailwind, edits go to the `style` attribute (or a `style:` directive in Svelte when `style` is computed). Tick *Edit the shared CSS rule* to change the matching rule in the component's own `<style>`, or in a stylesheet.
- **Text:** text typed in the template is edited there; `{{ title }}` or `{title}` is found by its value in your scripts and templates, and edited when exactly one place writes it.
- Deleting, copying or moving an element drawn by `v-for` / `{#each}`, or part of a `v-if` / `{#if}`, is refused.
- A Vue component with several root elements isn't tagged where it is used (Vue would warn about the extra attribute); the elements inside it still are.

**HTML / CSS**
- A style edit goes to the winning CSS rule only if that rule targets this one element; otherwise it becomes an inline `style`.
- `@media` rules are never edited; selectors the matcher can't evaluate are treated as non-matches.
- Moves use `left/top` for positioned elements and `margin-left/top` otherwise.
- Edits are minimal text splices: unrelated bytes are untouched.

## Working with an agent

- Edits the agent makes appear on the canvas (selection kept).
- In dev modes an element is addressed by `file:line:col`, and each tag also carries a version token: a hash of the file as the page was rendered plus a fingerprint of the element's own source (its tag, props and text, not its classes or style). If the file is unchanged, the position is exact. If the agent changed it, the server finds the element again by its fingerprint, and **refuses rather than guess** when the element itself changed or several identical ones can't be told apart; the canvas then waits for the hot update and retries once. Brushup's own back-to-back edits don't count as outside changes. Set `strict: false` in the plugin options (`withBrushup(config, { strict: false })`, `brushup({ strict: false })`) to go back to trusting positions. Undo refuses to run if the file changed after your edit, so neither side clobbers the other.

## Security

What it protects against: **other websites in your browser** and DNS rebinding. The edit server binds to 127.0.0.1 on a random port, checks the `Host` and `Origin` headers, and requires a per-run token on its WebSocket in every mode (static, Vite, Next). It writes only to files inside your project, and only `.jsx`, `.tsx`, `.vue` and `.svelte` files it was told about by a source tag (plus stylesheets, and the one file that holds a piece of text).

What it does not protect against: **other users or processes on the same machine**. The token travels in the page your dev server renders, so anyone who can fetch that page can read it; that is the same trust model as any dev server (including the one you already run). Don't run it on a shared machine or expose the dev server to an untrusted network.

`.brushup/host.json` records the server's address and token (mode 0600) so the MCP server can connect; it is deleted when the server stops, and `brushup init` adds `.brushup/` to `.gitignore`. A connection must say `hello` as an agent before it may ask questions, and a canvas page cannot answer for another.

## Layout

- `src/core`: HTML, JSX, Vue and Svelte mapping (`parse5`, `@babel/parser`, the project's own compilers), instrumenter, selector matching, CSS patching, Tailwind class mapping
- `src/server`: edit sessions (read, patch, write, undo, log), notes store, WebSocket hub, watcher, servers
- `src/vite.ts`, `src/next/`: framework integrations (Vite plugin; Next config wrapper, loader, `<BrushupScript />`)
- `src/mcp/`: the MCP server (`brushup-mcp`): tools, and the client that asks the open canvas questions
- `src/overlay`: injected canvas UI: selection, panel, notes, drag, DOM morph
- `test/`: `npm test`. `npm run build` produces `dist/`.

## Not yet

- Nuxt and Astro, Vue templates written in Pug, and Svelte 4. React Router v7 works (tested by hand on 7 with Tailwind 4: text and style edits write back); Remix on Vite uses the same plugin and is expected to work, but is untested.
- CSS-in-JS (styled-components, Emotion, vanilla-extract): their class names are generated at runtime, so there is no rule to find; elements styled that way get an inline style.
- Resize handles on a flex item that sets `flex-basis` write `flex-basis` (a width would be ignored). When the page still refuses a size (a `max-width`, a `min-width`, `flex-grow`, a grid track, an inline element), the readout says why while you drag and the status says it again after saving; the class is still written.
- MCP: no screenshot tool, no write tools for source (by design), and `brushup_inspect` answers one element at a time (it now also reports the element's accessible name, contrast, and what covers or overlaps it).

## License

[MIT](LICENSE)
