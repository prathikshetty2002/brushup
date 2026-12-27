import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { PropEdit } from '../src/core/edit-types';
import { DevProject } from '../src/server/dev-project';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A project on disk, and a reference to the first `<name` in `src/App.tsx`. */
function project(files: Record<string, string>) {
  const root = mkdtempSync(path.join(tmpdir(), 'brushup-variants-'));
  dirs.push(root);
  for (const [f, code] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    writeFileSync(path.join(root, f), code);
  }
  const app = () => readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const at = (name = 'Button', nth = 0) => {
    let i = -1;
    for (let k = 0; k <= nth; k++) i = app().indexOf(`<${name}`, i + 1);
    const before = app().slice(0, i).split('\n');
    return { id: `src/App.tsx:${before.length}:${before.at(-1)!.length}#${name}`, tag: 'button' };
  };
  const p = new DevProject(root);
  const pick = (name: string, value: string, nth = 0) => p.edit({ kind: 'prop', ...at('Button', nth), name, value } as PropEdit);
  return { p, app, at, pick, root };
}

const SHADCN = `import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva("inline-flex items-center", {
  variants: {
    variant: { default: "bg-primary", outline: "border", ghost: "hover:bg-accent" },
    size: { default: "h-10", sm: "h-9", "icon-lg": "size-10" },
    loading: { true: "opacity-50", false: "" },
  },
  defaultVariants: { variant: "default", size: "default" },
})

function Button({ className, variant, size, loading, asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  const Comp = asChild ? "span" : "button"
  return <Comp className={cn(buttonVariants({ variant, size, loading, className }))} {...props} />
}

export { Button, buttonVariants }
`;
// Comments and a trailing comma, and an alias holding the characters that open a comment.
const TSCONFIG = `{
  // paths
  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./src/*"], }, },
}`;
const app = (jsx: string, imp = `import { Button } from "@/components/ui/button"`) => `${imp}\n\nexport default function App({ rest, on }: any) {\n  return (\n    <main>\n      ${jsx}\n    </main>\n  )\n}\n`;
const shadcn = (jsx: string) => project({ 'tsconfig.json': TSCONFIG, 'src/components/ui/button.tsx': SHADCN, 'src/App.tsx': app(jsx) });

describe('the looks a component offers', () => {
  it('reads a shadcn button: named options, this usage\'s value and the defaults, and on/off ones', async () => {
    const { p, at } = shadcn('<Button variant="outline">Go</Button>');
    expect(await p.variants(at())).toEqual({
      component: 'Button',
      groups: [
        { name: 'variant', options: ['default', 'outline', 'ghost'], value: 'outline', isDefault: false },
        { name: 'size', options: ['default', 'sm', 'icon-lg'], value: 'default', isDefault: true },
        { name: 'loading', options: ['false', 'true'], value: 'false', isDefault: true, toggle: { offByDefault: true } },
      ],
    });
  });

  it('reads a plain lookup (styles[variant]) behind a default export, a relative import and a rename', async () => {
    const { p, at } = project({
      'src/Btn.tsx': `const styles = { primary: 'bg-red-500', quiet: 'text-ink' } as const;\nexport default function Btn({ variant: look = 'primary', ...props }) {\n  return <a className={\`p-2 \${styles[look]}\`} {...props} />;\n}\n`,
      'src/App.tsx': app('<Button>Go</Button>', "import Button from './Btn'"),
    });
    expect((await p.variants(at()))?.groups).toEqual([{ name: 'variant', options: ['primary', 'quiet'], value: 'primary', isDefault: true }]);
  });

  it('follows barrels, forwardRef and a cva kept in its own .ts file', async () => {
    const { p, at } = project({
      'src/ui/index.ts': `export * from './nothing';\nexport { Button } from './button';\n`,
      'src/ui/looks.ts': `import { cva } from 'class-variance-authority';\nexport const looks = cva('x', { variants: { tone: { calm: 'a', loud: 'b' } } });\nconst cast = <string>'x';\n`,
      'src/ui/button.tsx': `import { forwardRef } from 'react';\nimport { looks } from './looks';\nexport const Button = forwardRef<HTMLButtonElement, any>(({ tone, ...props }, ref) => <button ref={ref} className={looks({ tone })} {...props} />);\n`,
      'src/App.tsx': app('<Button>Go</Button>', "import { Button } from './ui'"),
    });
    expect((await p.variants(at()))?.groups).toEqual([{ name: 'tone', options: ['calm', 'loud'], value: null, isDefault: true }]);
  });

  it('offers nothing for data lookups, components from packages, plain elements and import loops', async () => {
    const none = async (files: Record<string, string>) => {
      const { p, at } = project(files);
      return p.variants(at());
    };
    expect(await none({ 'src/Button.tsx': `const prices = { a: { usd: 1 }, b: { usd: 2 } };\nexport function Button({ plan }) { return <b>{prices[plan].usd}</b>; }\n`, 'src/App.tsx': app('<Button plan="a" />', "import { Button } from './Button'") })).toBeNull();
    expect(await none({ 'src/App.tsx': app('<Button />', "import { Button } from 'some-package'") })).toBeNull();
    expect(await none({ 'src/a.ts': `export * from './b';\n`, 'src/b.ts': `export * from './a';\n`, 'src/App.tsx': app('<Button />', "import { Button } from './a'") })).toBeNull();
    const { p, at } = shadcn('<Button>Go</Button>');
    expect(await p.variants({ id: at('main').id.replace('#main', ''), tag: 'main' })).toBeNull();
  });

  it('never reads outside the project', async () => {
    const { p, at, root } = project({ 'src/App.tsx': app('<Button />', "import { Button } from '../../outside-brushup/button'") });
    const outside = path.join(path.dirname(root), 'outside-brushup');
    dirs.push(outside);
    mkdirSync(outside, { recursive: true });
    writeFileSync(path.join(outside, 'button.tsx'), SHADCN);
    expect(await p.variants(at())).toBeNull();
  });
});

describe('choosing a look', () => {
  it('replaces a value, adds one that is not there, and undoes it', async () => {
    const { p, app: src, pick } = shadcn('<Button variant="outline" className="mt-2">Go</Button>');
    await pick('variant', 'ghost');
    expect(src()).toContain('<Button variant="ghost" className="mt-2">Go</Button>');
    await pick('size', 'icon-lg');
    expect(src()).toContain('<Button size="icon-lg" variant="ghost" className="mt-2">Go</Button>');
    await p.undo();
    await p.undo();
    expect(src()).toContain('<Button variant="outline" className="mt-2">Go</Button>');
  });

  it('turns an on/off option on, and off again by leaving it out', async () => {
    const { app: src, pick } = shadcn('<Button size="sm">Go</Button><Button loading={true}>B</Button>');
    await pick('loading', 'true');
    expect(src()).toContain('<Button loading size="sm">Go</Button>');
    await pick('loading', 'false');
    expect(src()).toContain('<Button size="sm">Go</Button>');
    await pick('loading', 'false', 1);
    expect(src()).toContain('<Button>B</Button>');
  });

  it('finds on/off props in a plain className, and writes {false} when on is the default', async () => {
    const { p, at, app: src, pick } = project({
      'src/Button.tsx': "export function Button({ full = true, asChild = false, busy = false, ...props }) {\n  const Tag = asChild ? 'span' : 'button';\n  return <Tag className={`p-2 ${full ? 'w-full' : ''} ${busy && 'opacity-50'}`} {...props} />;\n}\n",
      'src/App.tsx': app('<Button>Go</Button>', "import { Button } from './Button'"),
    });
    expect((await p.variants(at()))!.groups.map((g) => [g.name, g.value, g.toggle])).toEqual([['full', 'true', { offByDefault: false }], ['busy', 'false', { offByDefault: true }]]);
    await pick('full', 'false');
    expect(src()).toContain('<Button full={false}>Go</Button>');
  });

  it('refuses names and values the component does not offer', async () => {
    const { app: src, pick } = shadcn('<Button>Go</Button>');
    const before = src();
    await expect(pick('variant', 'huge')).rejects.toThrow(/no variant called "huge"/);
    await expect(pick('onClick', 'alert(1)')).rejects.toThrow(/can't find a "onClick" choice/);
    await expect(pick('loading', 'maybe')).rejects.toThrow(/no loading called/);
    expect(src()).toBe(before);
  });

  it('says why a computed value or a later spread can\'t be changed, and refuses it', async () => {
    const { p, at, pick } = shadcn(`<Button variant={on ? 'ghost' : 'outline'}>A</Button><Button {...rest}>B</Button><Button {...rest} variant="ghost">C</Button>`);
    expect((await p.variants(at()))!.groups[0].why).toMatch(/computed here/);
    await expect(pick('variant', 'default')).rejects.toThrow(/computed here/);
    expect((await p.variants(at('Button', 1)))!.groups[0].why).toMatch(/may be set by \{\.\.\.rest\}/);
    // Written after the spread, so it wins.
    expect((await p.variants(at('Button', 2)))!.groups[0]).toMatchObject({ value: 'ghost' });
    await pick('variant', 'default', 2);
  });
});
