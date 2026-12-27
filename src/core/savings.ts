/**
 * What a canvas edit saves: the tokens Claude Code spent doing the same tweak when we asked it to. Always shown as an estimate,
 * because Brushup never sees your agent's side; the per-tweak figure itself is measured.
 *
 * How it was measured (December 2026, Claude Code 2.1.310, Opus 5.5, `scripts/measure-tokens.sh`): each run is a fresh
 * `claude -p` session on a throwaway copy of the Kesar Mahal example, asked for one small tweak, and every run made a correct
 * one-line edit. Totals add up input, cache-write, cache-read and output tokens across the session's requests, because Claude
 * Code re-sends its instructions, tool definitions and the conversation with every request.
 *  - "See the rooms" → "Choose your room", no MCP servers or skills:    90,356 tokens (3 requests)
 *  - the same text change, a setup with MCP servers, plugins and skills: 275,946 tokens (4 requests)
 *  - headline one size smaller, same full setup:                        282,465 tokens (6 requests)
 *  - more space between the room cards, same full setup:                275,898 tokens (4 requests)
 * Each tweak is counted at the lowest of these, 90,000, so the total errs low for anyone with MCP servers or plugins loaded.
 * Visual tweaks add a screenshot: Anthropic's vision docs give 1,560 tokens for 1920x1080 (platform.claude.com/docs/en/
 * build-with-claude/vision). Follow-up rounds ("a bit more to the left") are not counted.
 */
export const TOKENS = { tweak: 90_000, screenshot: 1560 } as const;
/** The full measured range, for wording that quotes it. */
export const MEASURED = { lean: 90_356, withPlugins: 282_465 } as const;

/** A text, delete, duplicate or image edit is described in words; a style, move or wrap one is described by looking (and needs a screenshot). */
export const SIMPLE_TOKENS = TOKENS.tweak;
export const VISUAL_TOKENS = SIMPLE_TOKENS + TOKENS.screenshot;

/** Edits to the same element this close together are one tweak (a nudge held down, a drag then a fix), not many prompts. */
export const SAME_TWEAK_MS = 30_000;

const VISUAL_KINDS = new Set(['style', 'moveUp', 'moveDown', 'wrap', 'prop']);

export interface LogEntry {
  at?: string;
  edit?: { kind?: string; id?: string };
  edits?: { kind?: string; id?: string }[];
  undo?: unknown;
  redo?: unknown;
}

export interface Savings {
  /** Tweaks: edits grouped as described above, with undone ones removed. */
  changes: number;
  /** Individual canvas edits behind them. */
  edits: number;
  /** The estimate. */
  tokens: number;
}

interface Action {
  t: number;
  visual: boolean;
  key: string;
  edits: number;
}

/** Read an edit log (JSON lines), skipping any line that is not valid. */
export function parseLog(text: string): LogEntry[] {
  const out: LogEntry[] = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e === 'object') out.push(e);
    } catch {
      /* a corrupt line is skipped */
    }
  }
  return out;
}

/**
 * The estimate for the edits in `log` made at or after `since` (ms since the epoch). An undone edit does not count, and a redo
 * brings it back, the way the canvas's own history does.
 */
export function estimateSavings(log: LogEntry[], since = 0): Savings {
  const done: Action[] = [];
  const undone: Action[] = [];
  for (const e of log) {
    const list = e.edits ?? (e.edit ? [e.edit] : []);
    const t = e.at ? Date.parse(e.at) : NaN;
    if (list.length && Number.isFinite(t)) {
      done.push({ t, visual: list.some((x) => VISUAL_KINDS.has(String(x.kind))), key: String(list[0].id ?? ''), edits: list.length });
      undone.length = 0;
    } else if ('undo' in e) {
      const a = done.pop();
      if (a) undone.push(a);
    } else if ('redo' in e) {
      const a = undone.pop();
      if (a) done.push(a);
    }
  }
  let changes = 0;
  let edits = 0;
  let tokens = 0;
  let last: { key: string; t: number; visual: boolean } | null = null;
  for (const a of done.filter((x) => x.t >= since)) {
    edits += a.edits;
    const same = last && last.key === a.key && a.t - last.t <= SAME_TWEAK_MS;
    if (same) {
      // Part of the same tweak: it only adds a screenshot's worth if the tweak turned visual.
      if (a.visual && !last!.visual) tokens += TOKENS.screenshot;
      last = { key: a.key, t: a.t, visual: last!.visual || a.visual };
    } else {
      changes++;
      tokens += a.visual ? VISUAL_TOKENS : SIMPLE_TOKENS;
      last = { key: a.key, t: a.t, visual: a.visual };
    }
  }
  return { changes, edits, tokens };
}

/** A token count as `1.9k` or `31k`, and anything under a thousand to the nearest ten. */
export function roundTokens(n: number): string {
  if (n < 1000) return String(Math.round(n / 10) * 10);
  return n < 10_000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(n / 1000)}k`;
}
