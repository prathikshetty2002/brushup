import { parse, parseExpression } from '@babel/parser';
import type * as t from '@babel/types';
import path from 'node:path';
import { walk } from './jsx';
import { exprAt, propAttr } from './sfc-patch';
import type { SfcElement, SfcNode, SfcParser } from './sfc';

/**
 * The choices a component offers for how it looks (`<Button variant="outline" size="sm">`), read from its source: the
 * `variants` of a `cva(...)` it calls, or a plain lookup such as `styles[variant]`. Nothing is guessed: a prop is only
 * listed when the component's own code turns it into one of a fixed set of class lists.
 */
export interface VariantGroup {
  name: string;
  options: string[];
  /** What this usage has now: its own value, else the component's default; null when neither can be read. */
  value: string | null;
  /** The value isn't written here but is the component's default. */
  isDefault: boolean;
  /** An on/off option (`loading`): the options are 'false' and 'true', and turning it off leaves it out when off is the default. */
  toggle?: { offByDefault: boolean };
  /** Why it can't be changed from the canvas, when it can't. */
  why?: string;
}

export interface ComponentVariants {
  component: string;
  groups: VariantGroup[];
}

/** Reads a project file, or null when there is none (or it is outside the project). */
export type ReadFile = (file: string) => string | null;

export interface Mod {
  file: string;
  ast: t.File;
}

const EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
const MAX_HOPS = 5;

function parseModule(code: string, file: string): t.File | null {
  try {
    return parse(code, { sourceType: 'module', plugins: /\.(ts|vue|svelte)$/.test(file) ? ['typescript'] : /\.tsx$/.test(file) ? ['typescript', 'jsx'] : ['jsx'] });
  } catch {
    return null;
  }
}

/** A Vue or Svelte file with everything but its scripts blanked out, so positions in it still match the file. */
export function scriptOnly(code: string): string {
  let out = '';
  let at = 0;
  const blank = (s: string) => s.replace(/[^\r\n]/g, ' ');
  for (const m of code.matchAll(/<script\b(?:"[^"]*"|'[^']*'|[^'">])*>([\s\S]*?)<\/script\s*>/gi)) {
    const from = m.index! + m[0].lastIndexOf('</') - m[1].length;
    out += blank(code.slice(at, from)) + m[1];
    at = from + m[1].length;
  }
  return out + blank(code.slice(at));
}

const unwrap = (n: t.Node | null | undefined): t.Node | null => {
  while (n && (n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' || n.type === 'ParenthesizedExpression' || n.type === 'TSNonNullExpression')) n = n.expression;
  return n ?? null;
};
const nameOf = (n: t.Node): string | null => (n.type === 'Identifier' ? n.name : n.type === 'StringLiteral' ? n.value : null);
const text = (n: t.Node | null): string | null => (n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? (n.quasis[0].value.cooked ?? null) : null);

/** The plain `key: value` entries of an object literal, or null if any part of it can't be read. */
function entries(node: t.Node | null): [string, t.Node][] | null {
  if (node?.type !== 'ObjectExpression') return null;
  const out: [string, t.Node][] = [];
  for (const p of node.properties) {
    const key = p.type === 'ObjectProperty' && !p.computed ? nameOf(p.key) : null;
    const value = p.type === 'ObjectProperty' ? unwrap(p.value) : null;
    if (key === null || !value) return null;
    out.push([key, value]);
  }
  return out;
}

const entry = (node: t.Node | null, key: string): t.Node | null => {
  if (node?.type !== 'ObjectExpression') return null;
  for (const p of node.properties) if (p.type === 'ObjectProperty' && !p.computed && nameOf(p.key) === key) return unwrap(p.value);
  return null;
};

/* ---------- finding a name across files ---------- */

/** `compilerOptions.paths` from a tsconfig, which may hold comments and trailing commas (so it is read as JavaScript). */
function tsPaths(file: string, read: ReadFile, hops = 0): { base: string; paths: [string, string[]][] } | null {
  const code = hops < 3 ? read(file) : null;
  if (!code) return null;
  let root: t.Node;
  try {
    root = parseExpression(code);
  } catch {
    return null;
  }
  const dir = path.dirname(file);
  const options = entry(root, 'compilerOptions');
  const paths = entries(entry(options, 'paths'));
  if (paths) {
    const list = paths.map(([k, v]): [string, string[]] => [k, v.type === 'ArrayExpression' ? v.elements.map((e) => text(e as t.Node)).filter((x): x is string => x !== null) : []]);
    return { base: path.resolve(dir, text(entry(options, 'baseUrl')) ?? '.'), paths: list };
  }
  const parent = text(entry(root, 'extends'));
  return parent?.startsWith('.') ? tsPaths(path.resolve(dir, /\.json$/.test(parent) ? parent : `${parent}.json`), read, hops + 1) : null;
}

/** Follows imports between a project's own files. Anything outside the project, or from a package, is not followed. */
export class Resolver {
  private aliases: { base: string; paths: [string, string[]][] }[] | null = null;

  constructor(
    private readonly root: string,
    private readonly read: ReadFile,
  ) {}

  module(file: string, code = this.read(file)): Mod | null {
    const ast = code === null ? null : parseModule(/\.(vue|svelte)$/.test(file) ? scriptOnly(code) : code, file);
    return ast && { file, ast };
  }

  private open(base: string): Mod | null {
    if (!base.startsWith(this.root + path.sep) || base.includes(`${path.sep}node_modules${path.sep}`)) return null;
    for (const ext of EXTENSIONS) {
      if (!/\.([jt]sx?|vue|svelte)$/.test(base + ext)) continue;
      const code = this.read(path.normalize(base + ext));
      if (code !== null) return this.module(path.normalize(base + ext), code);
    }
    return null;
  }

  private import(from: string, spec: string): Mod | null {
    if (spec.startsWith('.')) return this.open(path.resolve(path.dirname(from), spec));
    this.aliases ??= ['tsconfig.json', 'tsconfig.app.json', 'jsconfig.json'].map((f) => tsPaths(path.join(this.root, f), this.read)).filter((x) => x !== null);
    for (const { base, paths } of this.aliases) {
      for (const [pattern, targets] of paths) {
        const [head, tail] = pattern.split('*');
        const hit = tail === undefined ? spec === pattern : spec.length >= pattern.length - 1 && spec.startsWith(head) && spec.endsWith(tail);
        if (!hit) continue;
        const rest = tail === undefined ? '' : spec.slice(head.length, spec.length - tail.length);
        for (const target of targets) {
          const mod = this.open(path.resolve(base, target.replace('*', () => rest)));
          if (mod) return mod;
        }
      }
    }
    // No alias configured where it can be read (a bundler setting): the two usual spellings.
    const m = /^[@~]\/(.+)$/.exec(spec);
    return m ? (this.open(path.join(this.root, 'src', m[1])) ?? this.open(path.join(this.root, m[1])) ?? this.open(path.join(this.root, 'app', m[1]))) : null;
  }

  /** What `name` is at the top level of a module: declared there, or imported from another project file. */
  local(mod: Mod, name: string, hops = 0): { mod: Mod; node: t.Node } | null {
    if (hops > MAX_HOPS) return null;
    for (const s of mod.ast.program.body) {
      const d = (s.type === 'ExportNamedDeclaration' || s.type === 'ExportDefaultDeclaration') && s.declaration ? s.declaration : s;
      if (d.type === 'FunctionDeclaration' && d.id?.name === name) return { mod, node: d };
      if (d.type === 'VariableDeclaration') {
        for (const v of d.declarations) if (v.id.type === 'Identifier' && v.id.name === name && v.init) return { mod, node: unwrap(v.init)! };
      }
      if (s.type === 'ImportDeclaration') {
        for (const x of s.specifiers) {
          if (x.local.name !== name || x.type === 'ImportNamespaceSpecifier') continue;
          const target = this.import(mod.file, s.source.value);
          return target && this.exported(target, x.type === 'ImportDefaultSpecifier' ? 'default' : nameOf(x.imported)!, hops + 1);
        }
      }
    }
    return null;
  }

  private exported(mod: Mod, name: string, hops: number): { mod: Mod; node: t.Node } | null {
    if (hops > MAX_HOPS) return null;
    if (name === 'default' && /\.(vue|svelte)$/.test(mod.file)) return { mod, node: mod.ast.program }; // the file is the component
    const stars: string[] = [];
    for (const s of mod.ast.program.body) {
      if (s.type === 'ExportDefaultDeclaration' && name === 'default') {
        const d = unwrap(s.declaration)!;
        return d.type === 'Identifier' ? this.local(mod, d.name, hops + 1) : { mod, node: d };
      }
      if (s.type === 'ExportAllDeclaration') stars.push(s.source.value);
      if (s.type !== 'ExportNamedDeclaration') continue;
      for (const x of s.specifiers) {
        if (x.type !== 'ExportSpecifier' || nameOf(x.exported) !== name) continue;
        const target = s.source ? this.import(mod.file, s.source.value) : null;
        return s.source ? target && this.exported(target, x.local.name, hops + 1) : this.local(mod, x.local.name, hops + 1);
      }
    }
    if (name === 'default') return null;
    const own = this.local(mod, name, hops + 1);
    if (own) return own;
    for (const spec of stars) {
      const target = this.import(mod.file, spec);
      const hit = target && this.exported(target, name, hops + 1);
      if (hit) return hit;
    }
    return null;
  }
}

/* ---------- reading a component ---------- */

type Fn = t.FunctionDeclaration | t.FunctionExpression | t.ArrowFunctionExpression;

/** The function behind a component, through `forwardRef(...)` and `memo(...)`. */
function componentFn(node: t.Node | null, hops = 0): Fn | null {
  if (!node || hops > 3) return null;
  if (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') return node;
  return node.type === 'CallExpression' ? componentFn(unwrap(node.arguments[0]), hops + 1) : null;
}

/** `true` / `false` as written, for the options that are on or off. */
const flag = (n: t.Node | null): string | null => (n?.type === 'BooleanLiteral' ? String(n.value) : null);
const isFlag = (keys: string[]) => keys.length > 0 && keys.every((k) => k === 'true' || k === 'false');

/** A choice worth offering: a few named options. Numeric keys are not strings in JSX, so they are left out. */
const choices = (keys: string[]) => keys.length >= 2 && keys.length <= 24 && keys.every((k) => /^[A-Za-z][\w-]{0,39}$/.test(k) && k !== 'true' && k !== 'false');

/** Is this a class list: a string, or a CSS-module member (`css.primary`)? */
const classList = (n: t.Node) => text(n) !== null || (n.type === 'MemberExpression' && n.object.type === 'Identifier');

interface Found {
  options: string[];
  fallback: string | null;
  toggle?: boolean;
}

type Props = Map<string, { prop: string; fallback: string | null }>;

/** The names a destructuring pattern gives a component's props, with their defaults. */
function patternProps(pattern: t.ObjectPattern): Props {
  const props: Props = new Map();
  for (const p of pattern.properties) {
    if (p.type !== 'ObjectProperty' || p.computed) continue;
    const prop = nameOf(p.key);
    const target = p.value.type === 'AssignmentPattern' ? p.value.left : p.value;
    if (prop && target.type === 'Identifier') props.set(target.name, { prop, fallback: p.value.type === 'AssignmentPattern' ? (text(unwrap(p.value.right)) ?? flag(unwrap(p.value.right))) : null });
  }
  return props;
}

function propGroups(found: { mod: Mod; node: t.Node }, resolver: Resolver): Map<string, Found> {
  const fn = componentFn(found.node);
  const params = fn?.params[0];
  if (!fn || params?.type !== 'ObjectPattern') return new Map();
  const classes: t.Node[] = [];
  walk(fn.body, (n) => {
    if (n.type === 'JSXAttribute' && n.name.name === 'className' && n.value) classes.push(n.value);
  });
  return groupsIn(patternProps(params), [fn.body], classes, found.mod, resolver);
}

/**
 * The props that choose between fixed class lists in a component's code. `classes` are the values of its class attributes, and
 * `object` is the name its props go by when they aren't picked out one by one (`props.variant` in Vue).
 */
function groupsIn(props: Props, bodies: t.Node[], classes: t.Node[], mod: Mod, resolver: Resolver, object?: string): Map<string, Found> {
  const out = new Map<string, Found>();
  /** The prop a value reads, as the name it has here. */
  const read = (n: t.Node | null): string | null => {
    if (n?.type === 'Identifier') return props.has(n.name) ? n.name : null;
    return object && n?.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && n.object.name === object ? read(n.property) : null;
  };
  const add = (local: string, options: string[], fallback: string | null) => {
    const p = props.get(local);
    if (!p || out.has(p.prop)) return;
    if (isFlag(options)) out.set(p.prop, { options: ['false', 'true'], fallback: p.fallback ?? fallback ?? 'false', toggle: true });
    else if (choices(options)) out.set(p.prop, { options, fallback: p.fallback ?? fallback });
  };

  walk(bodies, (n) => {
    // styles[variant]
    const key = n.type === 'MemberExpression' && n.computed ? read(unwrap(n.property)) : null;
    if (key && n.type === 'MemberExpression' && n.object.type === 'Identifier') {
      const map = entries(resolver.local(mod, n.object.name)?.node ?? null);
      if (map?.every(([, v]) => classList(v))) add(key, map.map(([k]) => k), null);
    }
    // buttonVariants({ variant, size, className })
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier') {
      const arg = unwrap(n.arguments[0]);
      if (arg?.type !== 'ObjectExpression') return;
      const def = resolver.local(mod, n.callee.name)?.node;
      if (def?.type !== 'CallExpression' || def.callee.type !== 'Identifier' || (def.callee.name !== 'cva' && def.callee.name !== 'tv')) return;
      const config = unwrap(def.arguments[def.callee.name === 'cva' ? 1 : 0]);
      const variants = entry(config, 'variants');
      const defaults = entry(config, 'defaultVariants');
      for (const p of arg.properties) {
        const group = p.type === 'ObjectProperty' && !p.computed ? nameOf(p.key) : null;
        const value = p.type === 'ObjectProperty' ? unwrap(p.value) : null;
        const options = group ? entries(entry(variants, group)) : null;
        const from = read(value);
        if (group && options && from) add(from, options.map(([k]) => k), text(entry(defaults, group)) ?? flag(entry(defaults, group)));
      }
    }
  });
  // className={`p-2 ${full ? 'w-full' : ''}`} or { 'w-full': full }, for a prop whose default says it is on or off
  const onOff = (n: t.Node | null) => {
    const name = read(n);
    const fallback = name && props.get(name)!.fallback;
    if (name && (fallback === 'true' || fallback === 'false')) add(name, ['true'], null);
  };
  walk(classes, (c) => {
    if (c.type === 'ConditionalExpression' && [c.consequent, c.alternate].every((b) => classList(unwrap(b)!))) onOff(c.test);
    if (c.type === 'LogicalExpression' && c.operator === '&&' && classList(unwrap(c.right)!)) onOff(c.left);
    if (c.type === 'ObjectExpression') for (const p of c.properties) if (p.type === 'ObjectProperty' && !p.computed && !p.shorthand) onOff(unwrap(p.value));
  });
  return out;
}

/** The looks the component at `el` offers, and which one this usage has; null when it has none that can be read. */
export function variantsOf(code: string, file: string, el: t.JSXElement, root: string, read: ReadFile): ComponentVariants | null {
  const name = el.openingElement.name;
  if (name.type !== 'JSXIdentifier' || /^[a-z]/.test(name.name)) return null;
  const resolver = new Resolver(root, read);
  const mod = resolver.module(file, code);
  const found = mod && resolver.local(mod, name.name);
  if (!found) return null;
  const attrs = el.openingElement.attributes;
  const groups = [...propGroups(found, resolver)].map(([prop, { options, fallback, toggle }]): VariantGroup => {
    const at = attrs.findIndex((a) => a.type === 'JSXAttribute' && a.name.name === prop);
    const spread = attrs.slice(at + 1).find((a) => a.type === 'JSXSpreadAttribute');
    const attr = at < 0 ? null : (attrs[at] as t.JSXAttribute);
    const v = attr?.value?.type === 'JSXExpressionContainer' ? unwrap(attr.value.expression) : (attr?.value ?? null);
    // A bare `loading` means true.
    const written = toggle ? (attr && !attr.value ? 'true' : flag(v)) : text(v);
    const base = { name: prop, options, value: attr ? written : fallback, isDefault: !attr, ...(toggle ? { toggle: { offByDefault: fallback === 'false' } } : {}) };
    if (spread) return { ...base, value: null, isDefault: false, why: `${prop} may be set by ${code.slice(spread.start!, spread.end!)}, so it can't be changed here` };
    if (attr && written === null) return { ...base, why: `${prop} is computed here (${code.slice(attr.start!, attr.end!).replace(/\s+/g, ' ').slice(0, 80)}), so change it in the code` };
    return base;
  });
  return groups.length ? { component: name.name, groups } : null;
}

/* ---------- Vue and Svelte ---------- */

const pascal = (s: string) => s.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase());

/** The component file a tag in a Vue or Svelte template stands for, when it is one of the project's own. */
function componentFile(tag: string, mod: Mod, resolver: Resolver): Mod | null {
  const camel = pascal(tag).replace(/^[A-Z]/, (c) => c.toLowerCase());
  const found = resolver.local(mod, tag) ?? resolver.local(mod, pascal(tag)) ?? (tag.includes('-') ? resolver.local(mod, camel) : null);
  return found?.node.type === 'Program' ? found.mod : null;
}

/** The members a props type lists, when it is written in this file: each name, and whether it is a boolean. */
function typeMembers(type: t.Node | null | undefined, ast: t.File, hops = 0): [string, boolean][] {
  if (!type || hops > MAX_HOPS) return [];
  if (type.type === 'TSIntersectionType') return type.types.flatMap((x) => typeMembers(x, ast, hops + 1));
  if (type.type === 'TSTypeReference' && type.typeName.type === 'Identifier') {
    const name = type.typeName.name;
    for (const s of ast.program.body) {
      const d = s.type === 'ExportNamedDeclaration' && s.declaration ? s.declaration : s;
      if (d.type === 'TSInterfaceDeclaration' && d.id.name === name) return typeMembers(d.body, ast, hops + 1);
      if (d.type === 'TSTypeAliasDeclaration' && d.id.name === name) return typeMembers(d.typeAnnotation, ast, hops + 1);
    }
  }
  const members = type.type === 'TSTypeLiteral' ? type.members : type.type === 'TSInterfaceBody' ? type.body : [];
  return members.flatMap((m): [string, boolean][] => (m.type === 'TSPropertySignature' && !m.computed && nameOf(m.key) ? [[nameOf(m.key)!, m.typeAnnotation?.typeAnnotation.type === 'TSBooleanKeyword']] : []));
}

function vueProps(ast: t.File): { props: Props; object?: string } {
  const props: Props = new Map();
  let object: string | undefined;
  const set = (name: string, fallback: string | null) => props.set(name, { prop: name, fallback });
  walk(ast.program, (n) => {
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'defineProps') {
      const typed = n as unknown as { typeParameters?: { params: t.Node[] }; typeArguments?: { params: t.Node[] } };
      // Vue gives a boolean prop that is left out the value false.
      for (const [name, bool] of typeMembers((typed.typeParameters ?? typed.typeArguments)?.params[0], ast)) set(name, bool ? 'false' : null);
      const arg = unwrap(n.arguments[0]);
      if (arg?.type === 'ArrayExpression') for (const e of arg.elements) if (text(e)) set(text(e)!, null);
      for (const [name, v] of entries(arg) ?? []) {
        const type = v.type === 'ObjectExpression' ? entry(v, 'type') : v;
        const given = entry(v, 'default');
        set(name, text(given) ?? flag(given) ?? (type?.type === 'Identifier' && type.name === 'Boolean' ? 'false' : null));
      }
    }
  });
  // const props = withDefaults(defineProps<…>(), { size: 'md' }), or const { size = 'md' } = defineProps<…>()
  for (const s of ast.program.body) {
    if (s.type !== 'VariableDeclaration') continue;
    for (const d of s.declarations) {
      const call = unwrap(d.init);
      if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier' || !['defineProps', 'withDefaults'].includes(call.callee.name)) continue;
      if (d.id.type === 'Identifier') object = d.id.name;
      if (call.callee.name === 'withDefaults') for (const p of [...props.keys()]) set(p, text(entry(unwrap(call.arguments[1]), p)) ?? flag(entry(unwrap(call.arguments[1]), p)) ?? props.get(p)!.fallback);
      if (d.id.type === 'ObjectPattern') for (const [local, p] of patternProps(d.id)) props.set(local, { prop: p.prop, fallback: p.fallback ?? props.get(p.prop)?.fallback ?? null });
    }
  }
  return { props, object };
}

function svelteProps(ast: t.File): Props {
  const props: Props = new Map();
  for (const s of ast.program.body) {
    const exported = s.type === 'ExportNamedDeclaration' && s.declaration?.type === 'VariableDeclaration' && s.declaration.kind === 'let';
    const d = exported ? s.declaration : s;
    if (d?.type !== 'VariableDeclaration') continue;
    for (const v of d.declarations) {
      if (v.id.type === 'ObjectPattern' && v.init?.type === 'CallExpression' && v.init.callee.type === 'Identifier' && v.init.callee.name === '$props') for (const [k, p] of patternProps(v.id)) props.set(k, p);
      if (exported && v.id.type === 'Identifier') props.set(v.id.name, { prop: v.id.name, fallback: text(unwrap(v.init)) ?? flag(unwrap(v.init)) });
    }
  }
  return props;
}

/** `variantsOf` for a component used in a Vue or Svelte template. */
export function sfcVariantsOf(code: string, file: string, el: SfcElement, root: string, read: ReadFile, parse: SfcParser): ComponentVariants | null {
  if (!el.component) return null;
  const resolver = new Resolver(root, read);
  const mod = resolver.module(file, code);
  const target = mod && componentFile(el.tag, mod, resolver);
  const source = target && read(target.file);
  const doc = source ? parse(source, target.file) : null;
  if (!target || !source || !doc) return null;
  const { props, object } = doc.lang === 'vue' ? vueProps(target.ast) : { props: svelteProps(target.ast), object: undefined };
  const classes = doc.elements.flatMap((e) => e.attrs.filter((a) => a.name === 'class' && a.kind === 'dynamic').map((a) => exprAt(source, a.from, a.to))).filter((x) => x !== null);
  const groups = [...groupsIn(props, [target.ast.program, ...classes], classes, target, resolver, object)].map(([prop, { options, fallback, toggle }]): VariantGroup => {
    const attr = propAttr(el, prop);
    const spread = el.attrs.slice(attr ? el.attrs.indexOf(attr) + 1 : 0).find((a) => a.kind === 'spread');
    const v = attr?.kind === 'dynamic' ? unwrap(exprAt(code, attr.from, attr.to)) : null;
    const plain = attr?.kind === 'static' ? code.slice(attr.from, attr.to) : null;
    const written = toggle ? (attr?.kind === 'bare' ? 'true' : flag(v)) : (plain ?? text(v));
    const base = { name: prop, options, value: attr ? written : fallback, isDefault: !attr, ...(toggle ? { toggle: { offByDefault: fallback === 'false' } } : {}) };
    if (spread) return { ...base, value: null, isDefault: false, why: `${prop} may be set by ${code.slice(spread.start, spread.end)}, so it can't be changed here` };
    if (attr && written === null) return { ...base, why: `${prop} is computed here (${code.slice(attr.start, attr.end).replace(/\s+/g, ' ').slice(0, 80)}), so change it in the code` };
    return base;
  });
  return groups.length ? { component: el.tag, groups } : null;
}

/** Vue's own components, which draw no element to carry an attribute. */
const VUE_BUILT_INS = new Set(['Transition', 'TransitionGroup', 'KeepAlive', 'Teleport', 'Suspense', 'RouterView']);

/**
 * Which components in a file pass an unknown attribute on to an element, for the instrumenter. Vue hands it to the component's
 * single root and warns when there isn't one; Svelte gives it to the component as a prop, which is harmless.
 */
export function attrTakers(code: string, file: string, root: string, read: ReadFile, parse: SfcParser): (tag: string) => boolean {
  if (!file.endsWith('.vue')) return () => true;
  const resolver = new Resolver(root, read);
  let mod: Mod | null | undefined;
  return (tag) => {
    if (VUE_BUILT_INS.has(pascal(tag))) return false;
    mod ??= resolver.module(file, code);
    const target = mod && componentFile(tag, mod, resolver);
    const source = target && read(target.file);
    const doc = source ? parse(source, target.file) : null;
    if (!doc || !source) return true; // from a package or registered globally: assume the usual single root
    const elseOf = (n: SfcNode) => n.type === 'element' && n.attrs.some((a) => a.name === 'v-else' || a.name === 'v-else-if');
    const roots = doc.roots.filter((n) => !(n.type === 'text' && !source.slice(n.start, n.end).trim()) && !(n.type === 'other' && source.startsWith('<!--', n.start)) && !elseOf(n));
    const [only] = roots;
    return roots.length === 1 && only.type === 'element' && !['template', 'slot'].includes(only.tag) && !VUE_BUILT_INS.has(pascal(only.tag)) && !only.attrs.some((a) => a.name === 'v-for');
  };
}
