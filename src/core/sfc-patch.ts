import { parseExpression } from '@babel/parser';
import type * as t from '@babel/types';
import { checkAttr } from './attr';
import { readInlineDecls, readRules, splice } from './css-patch';
import { EditError, type AttrEdit, type Edit, type Ident, type PropEdit, type StructureEdit, type StyleEdit, type Target, type TextEdit } from './edit-types';
import type { SourceElement } from './html-map';
import { classHints, patchClassExpr, refAt, rewriteClassParts, stringsIn, TextNotHere, type JsxOptions } from './jsx-patch';
import { parseSrc } from './jsx';
import { classSet, collapse, pickElement, type Address } from './locate';
import type { Files } from './patch';
import { matches, parseSelector, specificity } from './selector';
import { attrOf, sfcFingerprint, type SfcAttr, type SfcDoc, type SfcElement, type SfcNode, type SfcParser } from './sfc';
import { duplicateSpan, removeSpan, swapSpans, wrapSpan } from './structure';
import { conflictingClasses, isVariant, tailwindClasses, variantConflicts } from './tailwind';
import { NOT_TEXT_ATTRS, type Place } from './text-search';

/** The edits of `jsx-patch.ts`, for Vue and Svelte templates. */

const decode = (s: string) => s.replace(/&(quot|apos|lt|gt|amp|#39|#123|#125);/g, (_, n: string) => ({ quot: '"', apos: "'", '#39': "'", lt: '<', gt: '>', amp: '&', '#123': '{', '#125': '}' })[n]!);
const encodeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
/** A value between double quotes. Svelte reads `{` there as code; in Vue the entity means the same character. */
const encodeAttr = (s: string) => encodeText(s).replace(/"/g, '&quot;');

/** The expression written at [from, to), with positions that match the file; null when it isn't a plain one. */
export function exprAt(code: string, from: number, to: number): t.Expression | null {
  if (to <= from) return null;
  try {
    return parseExpression(' '.repeat(from) + code.slice(from, to), { plugins: ['typescript'] });
  } catch {
    return null;
  }
}

const afterTag = (el: SfcElement) => el.start + 1 + el.tag.length;
const insert = (code: string, at: number, text: string) => code.slice(0, at) + text + code.slice(at);
const blank = (code: string, n: SfcNode) => n.type === 'text' && !code.slice(n.start, n.end).trim();

/* ---------- finding the element ---------- */

const classDirective = (a: SfcAttr) => a.name.startsWith('class:');

function fit(code: string, el: SfcElement, ident: Ident): number {
  let agree = 0;
  if (ident.cls !== undefined && !el.component && !el.attrs.some((a) => (a.name === 'class' && a.kind !== 'static') || a.kind === 'spread' || classDirective(a))) {
    const attr = attrOf(el, 'class', 'static');
    const lit = classSet(attr ? decode(code.slice(attr.from, attr.to)) : '').split(' ').filter(Boolean);
    const seen = classSet(ident.cls).split(' ').filter((c) => c && !/^svelte-[a-z0-9]+$/.test(c)); // Svelte's own scoping class
    // The root of a Vue component also carries the classes given where the component is used.
    const extra = el.lang === 'vue' && !el.parent;
    if (lit.some((c) => !seen.includes(c)) || (!extra && lit.length !== seen.length)) return -1;
    agree++;
  }
  if (ident.text !== undefined) {
    const kid = el.children.length === 1 ? el.children[0] : null;
    const text = !el.children.length ? '' : kid?.type === 'text' ? collapse(decode(code.slice(kid.start, kid.end))) : null;
    if (text !== null && !el.attrs.some((a) => a.name === 'v-text' || a.name === 'v-html')) {
      // An entity this doesn't decode makes the comparison meaningless.
      if (!/&[#\w]+;/.test(text)) {
        if (text.slice(0, 120) !== ident.text.slice(0, 120)) return -1;
        agree++;
      }
    }
  }
  return agree;
}

function read(code: string, file: string, parse: SfcParser): SfcDoc {
  const doc = parse(code, file);
  if (!doc) throw new EditError(`Could not read ${file.split(/[\\/]/).pop()}: its template has a syntax error, or it needs a newer ${file.endsWith('.vue') ? 'Vue (3.4 or later)' : 'Svelte (5 or later)'}`);
  return doc;
}

export function locatedSfc(code: string, file: string, edit: Address, parse: SfcParser): SfcElement {
  const loc = parseSrc(edit.id);
  if (!loc) throw new EditError(`Bad element reference ${edit.id}`);
  const same = read(code, file, parse).elements.filter((el) => (loc.name ? el.tag === loc.name : !el.component && el.tag.toLowerCase() === edit.tag.toLowerCase()));
  return pickElement(same.map((el) => ({ el, line: el.line, col: el.col, fingerprint: () => sfcFingerprint(code, el), fit: (ident: Ident) => fit(code, el, ident) })), edit).el;
}

/* ---------- text ---------- */

function patchText(code: string, el: SfcElement, edit: TextEdit): string {
  const bound = el.attrs.find((a) => a.name === 'v-text' || a.name === 'v-html');
  if (bound) throw new TextNotHere(`The text in <${el.tag}> comes from ${bound.name}, so it can't be edited here.`);
  if (el.closeStart === null) throw new TextNotHere(`<${el.tag}> has no text children to edit here.`);
  if (el.children.some((c) => c.type !== 'text')) throw new TextNotHere(`The text in <${el.tag}> comes from an expression or nested elements, so it can't be edited here.`);
  const inner = code.slice(el.openEnd, el.closeStart);
  const lead = /^\s*/.exec(inner)![0];
  const trail = inner.trim() ? /\s*$/.exec(inner)![0] : '';
  return code.slice(0, el.openEnd) + lead + encodeText(edit.text.trim()) + trail + code.slice(el.closeStart);
}

/** Every place in a template whose whole text is `text`: plain children, and readable attributes such as `label="Save"`. */
export function sfcPlaces(code: string, file: string, text: string, parse: SfcParser): Place[] {
  const want = collapse(text);
  const out: Place[] = [];
  const line = (at: number) => code.slice(0, at).split('\n').length;
  const visit = (nodes: SfcNode[]) => {
    for (const n of nodes) {
      if (n.type === 'text') {
        const raw = code.slice(n.start, n.end);
        if (collapse(decode(raw)) !== want) continue;
        const start = n.start + /^\s*/.exec(raw)![0].length;
        out.push({ file, start, end: start + raw.trim().length, line: line(start), kind: 'markup', write: encodeText });
      }
    }
  };
  const doc = parse(code, file);
  if (!doc) return out;
  visit(doc.roots);
  for (const el of doc.elements) {
    visit(el.children);
    for (const a of el.attrs) {
      if (a.kind === 'static' && !NOT_TEXT_ATTRS.has(a.name) && collapse(decode(code.slice(a.from, a.to))) === want) out.push({ file, start: a.start, end: a.end, line: line(a.start), kind: 'markup', write: (v) => `${a.name}="${encodeAttr(v)}"` });
    }
  }
  return out;
}

/* ---------- attributes ---------- */

const hyphen = (s: string) => s.replace(/\B([A-Z])/g, '-$1').toLowerCase();
/** A component's prop as it is written on a usage (Vue takes `fullWidth` and `full-width` alike). */
export const propAttr = (el: SfcElement, name: string) => el.attrs.find((a) => a.kind !== 'directive' && (a.name === name || (el.lang === 'vue' && hyphen(a.name) === hyphen(name))));

function patchAttr(code: string, el: SfcElement, edit: AttrEdit | PropEdit): string {
  const attr = edit.kind === 'prop' ? propAttr(el, edit.name) : (el.attrs.find((a) => a.name === edit.name && a.kind !== 'static') ?? attrOf(el, edit.name));
  const name = attr?.name ?? edit.name;
  const put = (text: string) => (attr ? code.slice(0, attr.start) + text + code.slice(attr.end) : insert(code, afterTag(el), ` ${text}`));
  if (edit.kind === 'prop' && edit.toggle) {
    if (edit.value === 'false' && edit.toggle.offByDefault) return attr ? code.slice(0, attr.start).trimEnd() + code.slice(attr.end) : code;
    // Vue only reads a bare `loading` as true when the prop is declared Boolean, so say it.
    return put(el.lang === 'vue' ? `:${name}="${edit.value}"` : edit.value === 'true' ? name : `${name}={false}`);
  }
  if (attr?.kind === 'dynamic') {
    const expr = exprAt(code, attr.from, attr.to);
    const plain = expr?.type === 'StringLiteral' || (expr?.type === 'TemplateLiteral' && !expr.expressions.length);
    if (!plain) throw new EditError(`The ${edit.name} of <${el.tag}> comes from ${code.slice(attr.start, attr.end)}, an expression (an import or a variable), so Brushup can't change it here. Change it in the code, or pin a note for Claude.`);
  } else if (attr?.kind === 'mixed') throw new EditError(`The ${edit.name} of <${el.tag}> is partly computed (${code.slice(attr.start, attr.end)}), so Brushup can't change it here.`);
  return put(`${name}="${encodeAttr(edit.value)}"`);
}

/* ---------- delete, duplicate, move and wrap ---------- */

const has = (el: SfcElement, ...names: string[]) => el.attrs.some((a) => names.includes(a.name));
/** The next or previous sibling that isn't blank space. */
function beside(code: string, el: SfcElement, dir: -1 | 1): SfcNode | undefined {
  let i = el.siblings.indexOf(el) + dir;
  while (el.siblings[i] && blank(code, el.siblings[i])) i += dir;
  return el.siblings[i];
}
const isElse = (n: SfcNode | undefined) => n?.type === 'element' && has(n, 'v-else', 'v-else-if');

function refusal(code: string, el: SfcElement, kind: StructureEdit['kind']): string | null {
  if (has(el, 'v-for')) return 'is drawn from a list (v-for), so one line of code makes several elements and changing it would change them all';
  // An if/else chain is broken by anything that comes between its parts, or by losing its first one.
  const chained = isElse(el) || (has(el, 'v-if') && isElse(beside(code, el, 1)));
  if (chained || (kind !== 'wrap' && has(el, 'v-if'))) return `is shown conditionally (${isElse(el) ? 'v-else' : 'v-if'}), so ${kind === 'wrap' ? 'wrapping' : 'removing, copying or moving'} it would change that logic`;
  if (kind === 'wrap') return null;
  if (el.parent && !el.block) return null;
  if (el.siblings.some((n) => n !== el && n.type === 'element')) return null;
  if (el.block === 'each') return 'is drawn from a list ({#each}), so one line of code makes several elements and changing it would change them all';
  if (el.block === 'snippet') return 'is all there is in its {#snippet}, so changing it would change what that snippet is';
  if (el.block) return `is shown conditionally ({#${el.block}}), so changing it would change that logic`;
  return 'is the top-level element of its component, so removing or copying it would leave the component with nothing, or two roots';
}

function patchStructure(code: string, el: SfcElement, edit: StructureEdit): { code: string; warning?: string; movedTo?: number } {
  const why = refusal(code, el, edit.kind);
  if (why) throw new EditError(`<${el.tag}> ${why}. Ask Claude to change it, or edit the code by hand.`);
  if (edit.kind === 'wrap') return { code: wrapSpan(code, el.start, el.end) };
  if (edit.kind === 'moveUp' || edit.kind === 'moveDown') {
    const up = edit.kind === 'moveUp';
    const other = beside(code, el, up ? -1 : 1);
    if (!other) throw new EditError(`<${el.tag}> is already the ${up ? 'first' : 'last'} thing in its parent.`);
    if (other.type !== 'element') throw new EditError(`<${el.tag}> is next to text or code, not another element, so it can't be moved past it.`);
    if (isElse(other) || (!up && isElse(beside(code, other, 1)))) throw new EditError(`<${el.tag}> is next to a v-if / v-else pair, and moving it would come between them.`);
    const mine: [number, number] = [el.start, el.end];
    const theirs: [number, number] = [other.start, other.end];
    const movedTo = up ? other.start : el.start + (other.end - other.start) + (other.start - el.end);
    return { code: up ? swapSpans(code, theirs, mine) : swapSpans(code, mine, theirs), movedTo };
  }
  if (edit.kind === 'delete') return { code: removeSpan(code, el.start, el.end) };
  const ids = /\sid\s*=/.test(code.slice(el.start, el.end));
  return { code: duplicateSpan(code, el.start, el.end), ...(ids ? { warning: 'The copy has the same id as the original; change one of them' } : {}) };
}

/* ---------- inline style ---------- */

function patchInline(code: string, el: SfcElement, prop: string, value: string): string {
  // Svelte's style:color wins over the style attribute, so an existing one is the place to write.
  const direct = attrOf(el, `style:${prop}`);
  if (direct) {
    if (direct.kind !== 'static') throw new EditError(`This element's ${prop} comes from ${code.slice(direct.start, direct.end)}, so Brushup can't edit it.`);
    return code.slice(0, direct.from) + encodeAttr(value) + code.slice(direct.to);
  }
  const computed = el.attrs.find((a) => a.name === 'style' && (a.kind === 'dynamic' || a.kind === 'mixed'));
  if (computed && el.lang === 'svelte') {
    if (el.component) throw new EditError('This component\'s style is computed, so Brushup can\'t edit it.');
    return insert(code, afterTag(el), ` style:${prop}="${encodeAttr(value)}"`);
  }
  if (computed) {
    const expr = exprAt(code, computed.from, computed.to);
    const plain = expr?.type === 'ObjectExpression' && expr.properties.every((p) => p.type === 'ObjectProperty' && !p.computed);
    if (!expr || expr.type !== 'ObjectExpression' || !plain) throw new EditError('This element\'s :style is not a plain object, so Brushup can\'t edit it.');
    const camel = prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    const own = expr.properties.find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && ((p.key.type === 'Identifier' && p.key.name === camel) || (p.key.type === 'StringLiteral' && (p.key.value === prop || p.key.value === camel))));
    if (own) {
      const v = own.value;
      if ((v.type !== 'StringLiteral' && v.type !== 'NumericLiteral') || /["'&]/.test(value)) throw new EditError(`This element's ${prop} is computed in :style, so Brushup can't edit it.`);
      const q = code[computed.from - 1] === "'" ? '"' : "'";
      return code.slice(0, v.start!) + q + value + q + code.slice(v.end!);
    }
  }
  const attr = attrOf(el, 'style', 'static');
  if (!attr) return insert(code, afterTag(el), ` style="${encodeAttr(`${prop}: ${value}`)}"`);
  const current = decode(code.slice(attr.from, attr.to));
  if (/&[#\w]+;/.test(current)) throw new EditError('This element\'s style is written with HTML entities Brushup doesn\'t read.');
  const existing = readInlineDecls(current).filter((d) => d.prop === prop).pop();
  const base = current.replace(/[\s;]*$/, '');
  const next = existing ? splice(current, existing.valueRange, value) : base ? `${base}; ${prop}: ${value}` : `${prop}: ${value}`;
  return `${code.slice(0, attr.start)}style="${encodeAttr(next)}"${code.slice(attr.end)}`;
}

/* ---------- Tailwind classes ---------- */

/** Can everything `expr` may add be read: strings, under conditions or as the keys of an object? */
function readable(expr: t.Node | null): boolean {
  if (!expr) return false;
  switch (expr.type) {
    case 'StringLiteral':
    case 'NullLiteral':
    case 'BooleanLiteral':
      return true;
    case 'TemplateLiteral':
      return !expr.expressions.length;
    case 'ConditionalExpression':
      return readable(expr.consequent) && readable(expr.alternate);
    case 'LogicalExpression':
      return expr.operator === '&&' && readable(expr.right);
    case 'ArrayExpression':
      return expr.elements.every((e) => readable(e));
    case 'ObjectExpression':
      return expr.properties.every((p) => p.type === 'ObjectProperty' && !p.computed);
    default:
      return false;
  }
}

/** Every class an expression might add, as one list: its strings, and the unquoted keys of its objects. */
function classesIn(expr: t.Node | null): string[] {
  const out = stringsIn(expr);
  const keys = (n: t.Node | null) => {
    if (n?.type === 'ObjectExpression') for (const p of n.properties) if (p.type === 'ObjectProperty' && p.key.type === 'Identifier') out.push(p.key.name);
    if (n?.type === 'ArrayExpression') n.elements.forEach((e) => keys(e));
  };
  keys(expr);
  return out;
}

const dynamicClasses = (code: string, el: SfcElement): string[] =>
  el.attrs.flatMap((a) => {
    if (a.name === 'class' && a.kind === 'dynamic') return classesIn(exprAt(code, a.from, a.to));
    if (a.name === 'class' && a.kind === 'mixed') return holes(code, a).flatMap(([s, e]) => classesIn(exprAt(code, s, e)));
    return classDirective(a) ? [a.name.slice(6)] : [];
  });

/** The `{…}` pieces of a mixed value, without their braces. */
function holes(code: string, a: SfcAttr): [number, number][] {
  const out: [number, number][] = [];
  let at = a.from;
  for (const p of [...(a.parts ?? []), { start: a.to, end: a.to }]) {
    if (p.start > at + 1 && code[at] === '{') out.push([at + 1, p.start - 1]);
    at = p.end;
  }
  return out;
}

function patchClass(code: string, el: SfcElement, edit: Edit, prop: string, value: string, opts: JsxOptions, variant: string, warnings: string[]): string | null {
  const hints = classHints(edit, opts.scale);
  const fixed = attrOf(el, 'class', 'static');
  const bound = el.attrs.find((a) => a.name === 'class' && (a.kind === 'dynamic' || a.kind === 'mixed'));
  const warn = (classes: string[], where: string) => {
    const still = conflictingClasses(classes.join(' '), prop, hints, variant);
    if (still.length) warnings.push(`${[...new Set(still)].join(', ')} is set under a condition in ${where}, so ${prop} may look unchanged while it applies`);
  };
  const write = (current: string) => {
    const next = tailwindClasses(current, prop, value, hints, variant);
    return next === null || next.includes('"') || (el.lang === 'svelte' && /[{}]/.test(next)) ? null : next;
  };

  if (bound?.kind === 'mixed') {
    warn(dynamicClasses(code, el), 'the class');
    const next = rewriteClassParts(code, bound.parts!, false, prop, value, hints, variant);
    // Inside quotes, a new `{` or `"` would end the plain part.
    const count = (s: string) => s.replace(/[^{}"]/g, '').length;
    return next !== null && count(next) !== count(code) ? null : next;
  }
  if (bound && !fixed) {
    const expr = exprAt(code, bound.from, bound.to);
    const found: string[] = [];
    const next = expr && patchClassExpr(code, expr, prop, value, hints, variant, found, true);
    if (next) {
      // The new class must not hold the quote the attribute itself is written in.
      const q = code[bound.from - 1];
      const now = next.slice(bound.from, bound.to + next.length - code.length);
      if (!/["']/.test(q) || !now.includes(q)) {
        warnings.push(...found);
        return next;
      }
    }
    // Vue adds a plain class to a bound one, which is safe to do when everything the bound one adds can be read.
    if (el.lang !== 'vue' || !readable(expr)) return null;
  }
  const next = write(fixed ? code.slice(fixed.from, fixed.to) : '');
  if (next === null) return null;
  if (bound && !readable(exprAt(code, bound.from, bound.to))) warnings.push(`This element also has a computed class, so ${prop} may look unchanged if that sets it too`);
  else warn(dynamicClasses(code, el), el.lang === 'vue' ? ':class' : 'a class: directive');
  return fixed ? `${code.slice(0, fixed.start)}class="${next}"${code.slice(fixed.end)}` : insert(code, afterTag(el), ` class="${next}"`);
}

/* ---------- a CSS rule: the file's own <style>, or a stylesheet ---------- */

function identity(code: string, el: SfcElement): SourceElement {
  const plain = (name: string) => {
    const a = attrOf(el, name, 'static');
    return a ? decode(code.slice(a.from, a.to)) : '';
  };
  const cls = plain('class');
  return { tag: el.tag, attrs: { id: plain('id'), class: cls }, classes: cls.split(/\s+/).filter(Boolean), parent: el.parent && identity(code, el.parent) } as unknown as SourceElement;
}

/** The style blocks of a component file, and whether their rules only apply inside it. */
function styleBlocks(code: string, file: string): { start: number; end: number; scoped: boolean }[] {
  return [...code.matchAll(/<style\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/style\s*>/gi)].map((m) => {
    const end = m.index! + m[0].lastIndexOf('</');
    return { start: end - m[2].length, end, scoped: file.endsWith('.svelte') || /\bscoped\b/.test(m[1]) };
  });
}

function patchRule(files: Files, file: string, el: SfcElement, prop: string, value: string): Files | null {
  const me = identity(files[file], el);
  let best: { file: string; start: number; end: number; weight: number; value: string } | null = null;
  const look = (sheet: string, start: number, end: number, bonus: number) => {
    for (const rule of readRules(files[sheet].slice(start, end))) {
      const decl = rule.decls.filter((d) => d.prop === prop).pop();
      if (!decl) continue;
      let weight = -1;
      for (const sel of rule.selectors.map(parseSelector)) if (sel && matches(me, sel)) weight = Math.max(weight, specificity(sel) + bonus);
      if (weight >= 0 && (!best || weight >= best.weight)) best = { file: sheet, start: start + decl.valueRange.start, end: start + decl.valueRange.end, weight, value: decl.value };
    }
  };
  for (const css of Object.keys(files).filter((f) => f.endsWith('.css')).sort()) look(css, 0, files[css].length, 0);
  // A scoped rule carries one extra attribute or class in its selector.
  for (const b of styleBlocks(files[file], file)) look(file, b.start, b.end, b.scoped ? 1_000 : 0);
  const hit = best as { file: string; start: number; end: number; value: string } | null;
  if (!hit) return null;
  return hit.value === value ? files : { ...files, [hit.file]: splice(files[hit.file], hit, value) };
}

function applyStyle(files: Files, file: string, edit: StyleEdit, opts: JsxOptions, parse: SfcParser): { files: Files; target: Target; warning?: string } {
  let out = files;
  let target: Target = 'inline';
  const warnings: string[] = [];
  const variant = edit.variant ?? '';
  if (variant) {
    if (!isVariant(variant)) throw new EditError(`Rejected variant ${variant}`);
    if (!opts.tailwind) throw new EditError(`Editing for ${variant}: needs Tailwind. This project's styles aren't Tailwind classes, so switch back to All sizes.`);
  }
  for (const [name, value] of Object.entries(edit.props)) {
    if (!/^[a-z-]+$/i.test(name) || /[;{}]/.test(value)) throw new EditError(`Rejected style ${name}: ${value}`);
    const prop = name.toLowerCase();
    const code = out[file];
    const el = locatedSfc(code, file, edit, parse);
    const ruled = edit.scope === 'rule' ? patchRule(out, file, el, prop, value) : null;
    if (ruled) {
      out = ruled;
      target = 'rule';
      continue;
    }
    if (opts.tailwind) {
      const text = [...el.attrs.filter((a) => a.name === 'class' && a.kind === 'static').map((a) => code.slice(a.from, a.to)), ...dynamicClasses(code, el)].join(' ');
      const others = variantConflicts(text, prop, variant);
      const next = patchClass(code, el, edit, prop, value, opts, variant, warnings);
      if (next !== null) {
        out = { ...out, [file]: next };
        target = 'class';
        if (others.length) warnings.push(`${others.join(', ')} still win${others.length > 1 ? '' : 's'} under ${others.length > 1 ? 'their' : 'its'} condition, so ${prop} may look unchanged there`);
        continue;
      }
      if (variant) throw new EditError(`This element's class is computed, so ${variant}: can't be written into it. Edit it for All sizes, or write the ${variant}: class yourself.`);
      if (others.length) warnings.push(`${prop} was written inline (the class is computed), which overrides ${others.join(', ')} at every screen size`);
    }
    out = { ...out, [file]: patchInline(code, el, prop, value) };
    target = 'inline';
  }
  return { files: out, target, ...(warnings.length ? { warning: warnings.join('; ') } : {}) };
}

/* ---------- entry points ---------- */

/** Pure: apply an edit to the Vue or Svelte file `file` (plus project css in `files` for rule edits). */
export function applySfcEdit(files: Files, file: string, edit: Edit, opts: JsxOptions, parse: SfcParser): { files: Files; target: Target; warning?: string; select?: string } {
  if (edit.kind === 'style') return applyStyle(files, file, edit, opts, parse);
  if (edit.kind === 'attr') checkAttr(edit);
  const code = files[file];
  const el = locatedSfc(code, file, edit, parse);
  if (edit.kind === 'text') return { files: { ...files, [file]: patchText(code, el, edit) }, target: 'text' };
  if (edit.kind === 'attr' || edit.kind === 'prop') return { files: { ...files, [file]: patchAttr(code, el, edit) }, target: 'attribute' };
  const done = patchStructure(code, el, edit);
  return { files: { ...files, [file]: done.code }, target: 'structure', ...(done.warning ? { warning: done.warning } : {}), ...(done.movedTo === undefined ? {} : { select: refAt(done.code, done.movedTo, edit.id) }) };
}

/** What `describeElement` says of a JSX element. */
export function describeSfc(code: string, file: string, id: string, tag: string, parse: SfcParser) {
  try {
    const el = locatedSfc(code, file, { id, tag }, parse);
    const text = el.children.filter((c) => c.type === 'text').map((c) => decode(code.slice(c.start, c.end))).join('').trim().slice(0, 120);
    return { tag, component: parseSrc(id)?.name, classes: identity(code, el).classes, text };
  } catch {
    return null;
  }
}
