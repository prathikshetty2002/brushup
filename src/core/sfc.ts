import MagicString from 'magic-string';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileHash, fnv, SRC_ATTR, SV_ATTR, USE_ATTR, UV_ATTR } from './jsx';

/**
 * Vue and Svelte single-file components, read with the project's own compiler (so Brushup needs neither installed) into
 * one small element tree that the instrumenter and the patcher both work on.
 */
export type SfcLang = 'vue' | 'svelte';
export const SFC_FILES = /\.(vue|svelte)$/;

export interface SfcAttr {
  /**
   * static:    `class="a b"`; bare: `disabled`; dynamic: `:class="x"` or `class={x}`; mixed: `class="a {x}"`;
   * directive: anything else with a name (`v-if`, `style:color`); spread: `v-bind="x"` or `{...x}`.
   */
  kind: 'static' | 'bare' | 'dynamic' | 'mixed' | 'directive' | 'spread';
  name: string;
  start: number;
  end: number;
  /** The value as written, between its quotes (static), or the expression (dynamic). */
  from: number;
  to: number;
  /** The plain runs of a mixed value. */
  parts?: { start: number; end: number }[];
}

export interface SfcElement {
  type: 'element';
  lang: SfcLang;
  tag: string;
  component: boolean;
  start: number;
  end: number;
  /** End of the opening tag, and start of the closing one (null when there is none). */
  openEnd: number;
  closeStart: number | null;
  line: number;
  col: number;
  attrs: SfcAttr[];
  children: SfcNode[];
  /** The list this element sits in, and the element around that (null at the top of the template). */
  siblings: SfcNode[];
  parent: SfcElement | null;
  /** The Svelte block directly around it: `each`, `if`, `await`, `key` or `snippet`. */
  block: string | null;
}

export type SfcNode = SfcElement | { type: 'text' | 'other'; start: number; end: number };

export interface SfcDoc {
  lang: SfcLang;
  roots: SfcNode[];
  /** Every element, in document order. */
  elements: SfcElement[];
}

/** Reads a component file; null when the compiler isn't installed, is too old, or the file doesn't parse. */
export type SfcParser = (code: string, file: string) => SfcDoc | null;

// The compilers' own node types aren't available here (they belong to the project), so they are read loosely.
type Loose = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const positions = (code: string) => {
  const starts = [0];
  for (let i = code.indexOf('\n'); i >= 0; i = code.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: offset - starts[lo] };
  };
};

/** The end of an opening tag: after its last attribute, the next `>`. */
const openEndOf = (code: string, start: number, tag: string, attrs: { end: number }[]) => code.indexOf('>', Math.max(start + 1 + tag.length, ...attrs.map((a) => a.end))) + 1;

function closeStartOf(code: string, tag: string, openEnd: number, end: number): number | null {
  const at = code.lastIndexOf('</', end - 1);
  return at >= openEnd && code.slice(at + 2, at + 2 + tag.length) === tag && code.slice(openEnd - 2, openEnd) !== '/>' ? at : null;
}

/** The inside of a value that may or may not be quoted. */
const inner = (code: string, start: number, end: number) => (/["']/.test(code[start]) ? { from: start + 1, to: end - 1 } : { from: start, to: end });

function readVue(code: string, ast: Loose): SfcDoc {
  const at = positions(code);
  const elements: SfcElement[] = [];
  const list = (nodes: Loose[], parent: SfcElement | null): SfcNode[] => {
    const out: SfcNode[] = [];
    for (const n of nodes) {
      const start: number = n.loc.start.offset;
      const end: number = n.loc.end.offset;
      if (n.type !== 1) {
        out.push({ type: n.type === 2 ? 'text' : 'other', start, end });
        continue;
      }
      const attrs = n.props.map((p: Loose): SfcAttr => {
        const span = { start: p.loc.start.offset as number, end: p.loc.end.offset as number };
        if (p.type === 6) return p.value ? { kind: 'static', name: p.name, ...span, ...inner(code, p.value.loc.start.offset, p.value.loc.end.offset) } : { kind: 'bare', name: p.name, ...span, from: span.end, to: span.end };
        const exp = p.exp ? { from: p.exp.loc.start.offset as number, to: p.exp.loc.end.offset as number } : { from: span.end, to: span.end };
        if (p.name === 'bind') return p.arg ? { kind: 'dynamic', name: p.arg.isStatic ? p.arg.content : `[${p.arg.content}]`, ...span, ...exp } : { kind: 'spread', name: 'v-bind', ...span, ...exp };
        return { kind: 'directive', name: `v-${p.name}`, ...span, ...exp };
      });
      const openEnd = openEndOf(code, start, n.tag, attrs);
      const el: SfcElement = { type: 'element', lang: 'vue', tag: n.tag, component: n.tagType === 1, start, end, openEnd, closeStart: closeStartOf(code, n.tag, openEnd, end), ...at(start), attrs, children: [], siblings: out, parent, block: null };
      out.push(el);
      // <slot> and <template> draw no element of their own.
      if (n.tagType === 0 || n.tagType === 1) elements.push(el);
      el.children = list(n.children, el);
    }
    return out;
  };
  const roots = list(ast.children, null);
  return { lang: 'vue', roots, elements };
}

const SVELTE_BLOCKS: Record<string, string> = { EachBlock: 'each', IfBlock: 'if', AwaitBlock: 'await', KeyBlock: 'key', SnippetBlock: 'snippet' };

function readSvelte(code: string, fragment: Loose): SfcDoc {
  const at = positions(code);
  const elements: SfcElement[] = [];
  const list = (nodes: Loose[], parent: SfcElement | null, block: string | null): SfcNode[] => {
    const out: SfcNode[] = [];
    for (const n of nodes) {
      const { start, end } = n as { start: number; end: number };
      if (n.type in SVELTE_BLOCKS) {
        out.push({ type: 'other', start, end });
        for (const key of ['body', 'consequent', 'alternate', 'fallback', 'pending', 'then', 'catch', 'fragment']) if (n[key]?.nodes) list(n[key].nodes, parent, SVELTE_BLOCKS[n.type]);
        continue;
      }
      if (!Array.isArray(n.attributes) || !n.fragment || n.type === 'SvelteHead') {
        out.push({ type: n.type === 'Text' ? 'text' : 'other', start, end });
        continue;
      }
      const attrs = n.attributes.map((a: Loose): SfcAttr => {
        const span = { start: a.start as number, end: a.end as number };
        const none = { from: span.end, to: span.end };
        if (a.type === 'SpreadAttribute') return { kind: 'spread', name: '...', ...span, ...none };
        const name = a.type === 'Attribute' ? a.name : `${code.slice(a.start, a.end).split(/[:=\s{]/)[0]}:${a.name}`;
        if (a.type !== 'Attribute' && a.type !== 'StyleDirective') return { kind: 'directive', name, ...span, ...none };
        if (a.value === true) return a.type === 'Attribute' ? { kind: 'bare', name, ...span, ...none } : { kind: 'dynamic', name, ...span, ...none };
        const values: Loose[] = Array.isArray(a.value) ? a.value : [a.value];
        if (!values.length) return { kind: 'static', name, ...span, from: span.end - 1, to: span.end - 1 };
        const from: number = values[0].start;
        const to: number = values[values.length - 1].end;
        if (values.every((v) => v.type === 'Text')) return { kind: 'static', name, ...span, from, to };
        if (values.length === 1) return { kind: 'dynamic', name, ...span, from: values[0].expression.start, to: values[0].expression.end };
        return { kind: 'mixed', name, ...span, from, to, parts: values.filter((v) => v.type === 'Text').map((v) => ({ start: v.start, end: v.end })) };
      });
      const openEnd = openEndOf(code, start, n.name, attrs);
      const el: SfcElement = { type: 'element', lang: 'svelte', tag: n.name, component: n.type === 'Component', start, end, openEnd, closeStart: closeStartOf(code, n.name, openEnd, end), ...at(start), attrs, children: [], siblings: out, parent, block };
      out.push(el);
      if (n.type === 'RegularElement' || n.type === 'Component') elements.push(el);
      el.children = list(n.fragment.nodes, el, null);
    }
    return out;
  };
  const roots = list(fragment.nodes, null, null);
  return { lang: 'svelte', roots, elements };
}

/** Only the template matters here, and a script or a Sass style the compiler can't read must not stop it being read. */
const templateOnly = (code: string) =>
  code.replace(/(<(script|style)\b(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*?)(<\/\2\s*>)/gi, (_, open: string, _tag: string, body: string, close: string) => open + body.replace(/[^\r\n]/g, ' ') + close);

/** The parser for a project, using the compilers installed in it. Keeps the last few files, which an edit reads several times. */
export function sfcParser(root: string): SfcParser {
  const load = createRequire(path.join(root, 'package.json'));
  const compilers = new Map<string, Loose>();
  const compiler = (name: string): Loose => {
    if (!compilers.has(name)) {
      try {
        compilers.set(name, load(name));
      } catch {
        compilers.set(name, null);
      }
    }
    return compilers.get(name);
  };
  const recent = new Map<string, SfcDoc | null>();
  const read: SfcParser = (code, file) => {
    try {
      if (file.endsWith('.vue')) {
        const { descriptor, errors } = compiler('vue/compiler-sfc').parse(code, { filename: file, sourceMap: false, ignoreEmpty: false });
        const ast = descriptor.template?.ast; // absent for <template lang="pug"> and before Vue 3.4
        return ast && !errors.length ? readVue(code, ast) : null;
      }
      const { fragment } = compiler('svelte/compiler').parse(templateOnly(code), { modern: true, filename: file });
      return fragment ? readSvelte(code, fragment) : null; // Svelte 4 answers in its older shape
    } catch {
      return null;
    }
  };
  return (code, file) => {
    const key = `${file}\0${code}`;
    if (!recent.has(key)) {
      if (recent.size >= 8) recent.delete(recent.keys().next().value!);
      recent.set(key, read(code, file));
    }
    return recent.get(key)!;
  };
}

/* ---------- identity ---------- */

export const attrOf = (el: SfcElement, name: string, kind?: SfcAttr['kind']) => el.attrs.find((a) => a.name === name && (!kind || a.kind === kind));

const flat = (s: string) => s.replace(/\s+/g, ' ').trim();

/** What an element is apart from what Brushup edits on it: see `fingerprint` in jsx.ts. */
export function sfcFingerprint(code: string, el: SfcElement): string {
  const attrs = el.attrs.filter((a) => a.name !== 'class' && a.name !== 'style').map((a) => flat(code.slice(a.start, a.end)));
  const kids = el.children
    .map((c) => (c.type === 'element' ? `<${c.tag}/>` : flat(code.slice(c.start, c.end))))
    .filter(Boolean)
    .join('|')
    .slice(0, 300);
  return fnv([el.tag, ...attrs, kids].join('\u0001'));
}

/* ---------- instrumenting ---------- */

/**
 * Tag a component file the way `instrument` tags JSX. `takesAttrs` says whether a component passes unknown attributes on to
 * an element: a Vue component with several roots doesn't, and Vue would warn about the tag.
 */
export function instrumentSfc(code: string, doc: SfcDoc, rel: string, takesAttrs: (name: string) => boolean = () => true): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  const s = new MagicString(code);
  const hash = fileHash(code);
  const prints = doc.elements.map((el) => sfcFingerprint(code, el));
  const total = new Map<string, number>();
  for (const fp of prints) total.set(fp, (total.get(fp) ?? 0) + 1);
  const seen = new Map<string, number>();
  let count = 0;
  doc.elements.forEach((el, i) => {
    const fp = prints[i];
    const occ = seen.get(fp) ?? 0;
    seen.set(fp, occ + 1);
    if (el.component && !takesAttrs(el.tag)) return;
    const at = `${rel}:${el.line}:${el.col}`;
    const ver = `${hash}.${fp}.${occ}.${total.get(fp)}`;
    s.appendLeft(el.start + 1 + el.tag.length, el.component ? ` ${USE_ATTR}="${at}#${el.tag}" ${UV_ATTR}="${ver}"` : ` ${SRC_ATTR}="${at}" ${SV_ATTR}="${ver}"`);
    count++;
  });
  return count ? { code: s.toString(), map: s.generateMap({ hires: true, source: rel, includeContent: true }) } : null;
}
