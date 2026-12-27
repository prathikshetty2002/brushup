import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Edit } from '../src/core/edit-types';
import { instrumentSfc, sfcParser } from '../src/core/sfc';
import { attrTakers } from '../src/core/variants';
import { DevProject, type DevOptions } from '../src/server/dev-project';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

type Loose = Record<string, unknown>;

/** A project whose main file is `file`. Elements are addressed the way the page would: from the tags the plugin stamps. */
function project(file: string, code: string, extra: Record<string, string> = {}, options: DevOptions = { style: 'tailwind' }) {
  const root = mkdtempSync(path.join(tmpdir(), 'brushup-sfc-'));
  dirs.push(root);
  for (const [f, text] of Object.entries({ ...extra, [file]: code })) {
    mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    writeFileSync(path.join(root, f), text);
  }
  symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'));
  const parse = sfcParser(root);
  const src = (f = file) => readFileSync(path.join(root, f), 'utf8');
  const read = (f: string) => {
    try {
      return readFileSync(f, 'utf8');
    } catch {
      return null;
    }
  };
  const tagged = () => instrumentSfc(src(), parse(src(), path.join(root, file))!, file, attrTakers(src(), path.join(root, file), root, read, parse))!.code;
  /** What the canvas sends for the nth `<tag` of the page. */
  const at = (tag: string, nth = 0) => {
    const all = [...tagged().matchAll(new RegExp(`<${tag} data-brushup-(?:src|use)="([^"]+)" data-brushup-[su]v="([^"]+)"`, 'g'))];
    return { id: all[nth][1], ver: all[nth][2], tag: /^[A-Z]|-/.test(tag) ? 'button' : tag };
  };
  const p = new DevProject(root, options);
  const edit = (tag: string, e: Loose, nth = 0) => p.edit({ ...at(tag, nth), ...e } as unknown as Edit);
  const style = (tag: string, props: Loose, more: Loose = {}, nth = 0) => edit(tag, { kind: 'style', props, ...more }, nth);
  return { p, root, src, tagged, at, edit, style };
}

const vue = (template: string, script = '', extra: Record<string, string> = {}, options?: DevOptions) => project('src/App.vue', `<script setup lang="ts">\n${script}\n</script>\n\n<template>\n${template}\n</template>\n`, extra, options);
const svelte = (template: string, script = '', extra: Record<string, string> = {}, options?: DevOptions) => project('src/App.svelte', `<script lang="ts">\n${script}\n</script>\n\n${template}\n`, extra, options);
/** The same markup in both languages. */
const both = [
  ['Vue', vue],
  ['Svelte', svelte],
] as const;

describe.each(both)('%s: tagging', (_, make) => {
  it('tags elements and component usages, with positions that match the file', () => {
    const { tagged, src } = make('  <main>\n    <h1 class="a">Hi</h1>\n    <Card title="x" />\n    <br>\n  </main>', "import Card from './Card.nowhere'");
    const h1 = /<h1 data-brushup-src="src\/App\.\w+:(\d+):(\d+)" data-brushup-sv="[^"]+" class="a">/.exec(tagged())!;
    expect(src().split('\n')[Number(h1[1]) - 1].slice(Number(h1[2]))).toBe('<h1 class="a">Hi</h1>');
    expect(tagged()).toMatch(/<Card data-brushup-use="src\/App\.\w+:\d+:\d+#Card" data-brushup-uv="[^"]+" title="x" \/>/);
    expect(tagged()).toMatch(/<br data-brushup-src=/);
  });

  it('gives up quietly on a file that does not parse', () => {
    const parse = sfcParser(process.cwd());
    expect(parse('<template><div</template>{#if', `/x/A.${_ === 'Vue' ? 'vue' : 'svelte'}`)?.elements ?? []).toEqual([]);
    expect(sfcParser('/nowhere')('<p>a</p>', '/nowhere/A.svelte')).toBeNull();
  });
});

describe.each(both)('%s: text', (_, make) => {
  it('writes plain text, keeping the space around it and escaping what the template would read as code', async () => {
    const { edit, src } = make('  <p>\n    Hello &amp; welcome\n  </p>');
    await edit('p', { kind: 'text', text: 'a < b & {{ c }}' });
    expect(src()).toContain('<p>\n    a &lt; b &amp; &#123;&#123; c &#125;&#125;\n  </p>');
  });

  it('checks the text the page showed, entities and all', async () => {
    const { edit, src } = make('  <p>Fish &amp; chips</p>');
    await edit('p', { kind: 'text', text: 'Soup', ident: { text: 'Fish & chips', cls: '' } });
    expect(src()).toContain('<p>Soup</p>');
  });

  it('finds text that comes from the script, or from a prop where the component is used', async () => {
    const { edit, src } = make(_ === 'Vue' ? '  <h1>{{ title }}</h1><Card label="Save it" />' : '<h1>{title}</h1><Card label="Save it" />', "const title = 'Spring sale';");
    await edit('h1', { kind: 'text', text: "It's on", was: 'Spring sale' });
    expect(src()).toContain("const title = 'It\\'s on';");
    await edit('Card', { kind: 'text', text: 'Keep {it}', was: 'Save it' });
    expect(src()).toContain('<Card label="Keep &#123;it&#125;" />');
  });

  it('refuses text mixed with code, and text written in two places', async () => {
    const { edit, src } = make(_ === 'Vue' ? '  <p>Hi {{ name }}</p><b>Same</b><i>Same</i><u>{{ x }}</u>' : '<p>Hi {name}</p><b>Same</b><i>Same</i><u>{x}</u>');
    const before = src();
    await expect(edit('p', { kind: 'text', text: 'x', was: 'Hi Ann' })).rejects.toThrow(/comes from an expression/);
    await expect(edit('u', { kind: 'text', text: 'x', was: 'Same' })).rejects.toThrow(/2 places/);
    expect(src()).toBe(before);
  });
});

describe.each(both)('%s: Tailwind classes', (_, make) => {
  it('rewrites a plain class, adds one where there is none, and writes screen sizes', async () => {
    const { style, src } = make('  <h1 class="mt-2 font-bold">A</h1><p>B</p>');
    await style('h1', { 'margin-top': '13px' });
    await style('p', { 'margin-left': '38px' });
    await style('h1', { 'margin-top': '20px' }, { variant: 'md' });
    expect(src()).toContain('<h1 class="font-bold mt-[13px] md:mt-[20px]">A</h1>');
    expect(src()).toContain('<p class="ml-[38px]">B</p>');
  });

  it('writes into the class list of a component usage', async () => {
    const { style, src } = make('  <Card class="p-2" />');
    await style('Card', { 'padding-top': '9px' });
    expect(src()).toMatch(/<Card class="p-2 pt-\[9px\]" \/>/);
  });

  it('writes into the plain part of a computed class and warns about the conditional part', async () => {
    const { style, src } = make(_ === 'Vue' ? `  <p :class="['mt-2 flex', on && 'mt-8']">A</p>` : `<p class={['mt-2 flex', on && 'mt-8']}>A</p>`);
    const r = await style('p', { 'margin-top': '13px' });
    expect(src()).toContain("['flex mt-[13px]', on && 'mt-8']");
    expect(JSON.stringify(r)).toContain('mt-8 is set under a condition');
  });

  it('falls back to an inline style when the class is computed, and refuses a screen size there', async () => {
    const { style, src } = make(_ === 'Vue' ? '  <p :class="cls">A</p>' : '<p class={cls}>A</p>');
    await style('p', { 'margin-top': '13px' });
    expect(src()).toMatch(/style="margin-top: 13px"/);
    await expect(style('p', { 'margin-top': '1px' }, { variant: 'md' })).rejects.toThrow(/computed/);
  });
});

describe('Vue: class and :class together', () => {
  it('keeps both, and adds a plain class next to a bound one it can read', async () => {
    const { style, src } = vue(`  <p class="mt-2" :class="{ 'mt-8': on }">A</p><b :class="{ active: on }">B</b>`);
    const r = await style('p', { 'margin-top': '13px' });
    expect(src()).toContain(`<p class="mt-[13px]" :class="{ 'mt-8': on }">`);
    expect(JSON.stringify(r)).toContain('mt-8');
    await style('b', { 'margin-top': '13px' });
    expect(src()).toContain('<b class="mt-[13px]" :class="{ active: on }">');
  });
});

describe('Svelte: a class with code in it', () => {
  it('writes into the plain part only', async () => {
    const { style, src } = svelte('<p class="mt-2 flex {on ? \'mt-8\' : \'\'}" class:big={on}>A</p>');
    const r = await style('p', { 'margin-top': '13px' });
    expect(src()).toContain('<p class="flex mt-[13px] {on ? \'mt-8\' : \'\'}" class:big={on}>');
    expect(JSON.stringify(r)).toContain('mt-8');
  });
});

const inline: DevOptions = { style: 'inline' };
describe.each(both)('%s: inline styles and the CSS rule', (_, make) => {
  it('adds, replaces and extends a style attribute', async () => {
    const { style, src } = make('  <p>A</p><b style="color: red; margin: 1px">B</b>', '', {}, inline);
    await style('p', { 'margin-left': '38px', 'font-family': '"Inter"' });
    await style('b', { color: 'blue' });
    await style('b', { top: '2px' });
    expect(src()).toContain('<p style="margin-left: 38px; font-family: &quot;Inter&quot;">');
    expect(src()).toContain('<b style="color: blue; margin: 1px; top: 2px">');
  });

  it("edits the component's own <style> rule, through its parents, before an outside stylesheet", async () => {
    const { style, src, root } = make('  <div class="card"><h2 class="t">A</h2></div>\n<!-- css -->', '', { 'src/app.css': '.t { color: red; }\n' }, inline);
    const file = path.join(root, _ === 'Vue' ? 'src/App.vue' : 'src/App.svelte');
    writeFileSync(file, `${src()}\n<style scoped>\n.card h2 { color: green; }\n.t { padding: 1px; }\n@media (min-width: 1px) { .t { color: pink; } }\n</style>\n`);
    await style('h2', { color: 'blue' }, { scope: 'rule' });
    expect(src()).toContain('.card h2 { color: blue; }');
    expect(src()).toContain('color: pink');
    expect(readFileSync(path.join(root, 'src/app.css'), 'utf8')).toBe('.t { color: red; }\n');
  });
});

describe('computed styles', () => {
  it('Vue: edits a literal in :style, adds beside it, and refuses what is computed', async () => {
    const { style, src } = vue(`  <p :style="{ marginTop: '4px', color: c }">A</p><b :style="s">B</b>`, '', {}, inline);
    await style('p', { 'margin-top': '9px' });
    await style('p', { left: '1px' });
    expect(src()).toContain(`<p style="left: 1px" :style="{ marginTop: '9px', color: c }">`);
    await expect(style('p', { color: 'red' })).rejects.toThrow(/computed in :style/);
    await expect(style('b', { color: 'red' })).rejects.toThrow(/not a plain object/);
  });

  it('Svelte: uses a style: directive, which wins over the attribute', async () => {
    const { style, src } = svelte('<p style="color: {c}">A</p><b style:color="red" style:top={t}>B</b>', '', {}, inline);
    await style('p', { color: 'blue' });
    await style('p', { color: 'green' });
    await style('b', { color: 'blue' });
    expect(src()).toContain('<p style:color="green" style="color: {c}">');
    expect(src()).toContain('<b style:color="blue" style:top={t}>');
    await expect(style('b', { top: '1px' })).rejects.toThrow(/comes from style:top=\{t\}/);
  });
});

describe.each(both)('%s: structure', (_, make) => {
  const LIST = '  <ul>\n    <li>One</li>\n    <li>Two</li>\n    <li>Three</li>\n  </ul>';
  it('deletes, copies, wraps and moves', async () => {
    const { edit, src } = make(LIST);
    const r = await edit('li', { kind: 'moveDown' });
    expect(src()).toMatch(/Two<\/li>\n    <li>One<\/li>\n    <li>Three/);
    expect(JSON.stringify(r)).toMatch(/App\.\w+:\d+:4/);
    await edit('li', { kind: 'delete' });
    expect(src()).toMatch(/<ul>\n    <li>One<\/li>\n    <li>Three<\/li>\n  <\/ul>/);
    await edit('li', { kind: 'duplicate' });
    expect(src()).toMatch(/One<\/li>\n    <li>One<\/li>/);
    await edit('li', { kind: 'wrap' });
    expect(src()).toMatch(/<div>\n      <li>One<\/li>\n    <\/div>/);
    await expect(edit('li', { kind: 'moveDown' }, 2)).rejects.toThrow(/last/);
  });

  it('refuses the only element of a component, a list item and a condition', async () => {
    const { edit, src } = make(_ === 'Vue' ? '  <ul><li v-for="i in a" :key="i">x</li><p v-if="a">y</p><b v-else>z</b><i>w</i></ul>' : '<ul>{#each a as i}<li>x</li>{/each}{#if a}<p>y</p>{:else}<b>z</b>{/if}<i>w</i></ul>');
    const before = src();
    await expect(edit('ul', { kind: 'delete' })).rejects.toThrow(/top-level/);
    await expect(edit('li', { kind: 'duplicate' })).rejects.toThrow(/list/);
    await expect(edit('p', { kind: 'delete' })).rejects.toThrow(/conditionally/);
    await expect(edit('b', { kind: 'delete' })).rejects.toThrow(/conditionally/);
    await expect(edit('i', { kind: 'moveUp' })).rejects.toThrow(/v-if|not another element/);
    if (_ === 'Vue') await expect(edit('p', { kind: 'wrap' })).rejects.toThrow(/wrapping/);
    expect(src()).toBe(before);
  });
});

describe.each(both)('%s: images', (_, make) => {
  it('sets src and alt, and refuses a computed source', async () => {
    const { edit, src } = make(_ === 'Vue' ? '  <img src="/a.png"><img :src="url">' : '<img src="/a.png"><img src={url}>');
    await edit('img', { kind: 'attr', name: 'src', value: '/b.png' });
    await edit('img', { kind: 'attr', name: 'alt', value: 'A "b" {c}' });
    expect(src()).toContain('<img alt="A &quot;b&quot; &#123;c&#125;" src="/b.png">');
    await expect(edit('img', { kind: 'attr', name: 'src', value: '/c.png' }, 1)).rejects.toThrow(/expression/);
  });
});

describe.each(both)('%s: finding the element again', (_, make) => {
  it('follows an element the agent moved, and refuses when it cannot tell', async () => {
    const { at, p, src, root } = make('  <div><p class="a">One</p><p>Two</p></div>');
    const ref = at('p', 1);
    const file = path.join(root, _ === 'Vue' ? 'src/App.vue' : 'src/App.svelte');
    writeFileSync(file, src().replace('<div>', '<div>\n<h1>New</h1>\n'));
    await p.edit({ kind: 'text', text: 'Dos', ...ref } as unknown as Edit);
    expect(src()).toContain('<p>Dos</p>');
    writeFileSync(file, src().replace('One', 'Uno'));
    await expect(p.edit({ kind: 'text', text: 'x', ...at('p', 0), ver: ref.ver } as unknown as Edit)).rejects.toThrow(/changed in the source/);
  });

  it('accepts the classes the framework adds, and uses them to tell elements apart', async () => {
    const { style, src, at, p } = make('  <p class="a">One</p><p class="b">One</p>');
    await style('p', { color: 'red' }, { ident: { cls: _ === 'Vue' ? 'a from-parent' : 'a svelte-1x2y3z', text: 'One' } });
    expect(src()).toContain('text-[red]');
    await p.edit({ ...at('p', 0), ver: undefined, kind: 'text', text: 'Two', ident: { cls: 'b', text: 'One' } } as unknown as Edit);
    expect(src()).toContain('<p class="b">Two</p>');
  });

  it('refuses a reference outside the project', async () => {
    const { p } = make('  <p>One</p>');
    await expect(p.edit({ kind: 'text', text: 'x', id: '../x.vue:1:0', tag: 'p' })).rejects.toThrow(/Bad element reference/);
  });
});

const CVA = `import { cva } from 'class-variance-authority';
export const buttonVariants = cva('flex', { variants: { variant: { default: 'bg-a', outline: 'border' }, loading: { true: 'opacity-50' } }, defaultVariants: { variant: 'default' } });
`;
const VUE_BUTTON = `<script setup lang="ts">
import { buttonVariants } from '.'
interface Props { variant?: 'default' | 'outline'; loading?: boolean; class?: string }
const props = withDefaults(defineProps<Props>(), { variant: 'default' })
</script>
<template><button :class="cn(buttonVariants({ variant, loading }), props.class)"><slot /></button></template>
`;
const SVELTE_BUTTON = `<script lang="ts" module>
  import { tv } from 'tailwind-variants';
  export const buttonVariants = tv({ base: 'flex', variants: { variant: { default: 'bg-a', outline: 'border' }, loading: { true: 'opacity-50' } }, defaultVariants: { variant: 'default' } });
</script>
<script lang="ts">
  let { variant = 'default', loading = false, class: className, children, ...rest } = $props();
</script>
<button class={cn(buttonVariants({ variant, loading }), className)} {...rest}>{@render children?.()}</button>
`;
const UI = {
  Vue: { 'src/ui/index.ts': `${CVA}export { default as Button } from './Button.vue';\n`, 'src/ui/Button.vue': VUE_BUTTON },
  Svelte: { 'src/ui/index.ts': `import Root, { buttonVariants } from './button.svelte';\nexport { Root, Root as Button, buttonVariants };\n`, 'src/ui/button.svelte': SVELTE_BUTTON },
};

describe.each(both)('%s: the looks a component offers', (_, make) => {
  const button = (use: string, extra = {}) => make(`  <main>${use}</main>`, "import { Button } from './ui';", { ...UI[_], ...extra });
  it('reads them through an index file, and writes a choice', async () => {
    const { p, at, edit, src } = button('<Button>Go</Button>');
    expect((await p.variants(at('Button')))!.groups).toEqual([
      { name: 'variant', options: ['default', 'outline'], value: 'default', isDefault: true },
      { name: 'loading', options: ['false', 'true'], value: 'false', isDefault: true, toggle: { offByDefault: true } },
    ]);
    await edit('Button', { kind: 'prop', name: 'variant', value: 'outline' });
    await edit('Button', { kind: 'prop', name: 'loading', value: 'true' });
    expect(src()).toContain(_ === 'Vue' ? '<Button :loading="true" variant="outline">' : '<Button loading variant="outline">');
    expect((await p.variants(at('Button')))!.groups.map((g) => g.value)).toEqual(['outline', 'true']);
    await edit('Button', { kind: 'prop', name: 'loading', value: 'false' });
    expect(src()).toContain('<Button variant="outline">');
    await expect(edit('Button', { kind: 'prop', name: 'variant', value: 'nope' })).rejects.toThrow(/no variant called/);
    await expect(edit('Button', { kind: 'prop', name: 'onclick', value: 'x' })).rejects.toThrow(/can't find/);
  });

  it('says why a computed one cannot be changed', async () => {
    const { p, at } = button(_ === 'Vue' ? '<Button :variant="v">Go</Button>' : '<Button variant={v}>Go</Button>');
    expect((await p.variants(at('Button')))!.groups[0].why).toMatch(/computed here/);
  });
});

describe('Vue: which components can carry a tag', () => {
  it('leaves out ones with several roots or none, where Vue would warn', () => {
    const { tagged } = vue('  <main><One /><Two /><Chain /><Frag /><my-one /><Transition><p>a</p></Transition></main>', "import One from './One.vue'\nimport Two from './Two.vue'\nimport Chain from './Chain.vue'\nimport Frag from './Frag.vue'\nimport MyOne from './Two.vue'", {
      'src/One.vue': '<template>\n  <!-- note -->\n  <p>a</p>\n</template>',
      'src/Two.vue': '<template><p>a</p><p>b</p></template>',
      'src/Chain.vue': '<template><p v-if="a">a</p><p v-else>b</p></template>',
      'src/Frag.vue': '<template><slot /></template>',
    });
    expect([...tagged().matchAll(/<([\w-]+) data-brushup-use/g)].map((m) => m[1])).toEqual(['One', 'Chain']);
  });
});
