import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { instrument } from './core/jsx';
import { instrumentSfc, SFC_FILES, sfcParser, type SfcParser } from './core/sfc';
import { attrTakers } from './core/variants';
import { projectRelative } from './core/paths';
import type { DevOptions } from './server/dev-project';
import { startDevHost, type DevHost } from './server/dev-host';

export type BrushupOptions = DevOptions;

/**
 * Vite plugin for dev-server mode. In `vite dev` it
 *  1. stamps every element in your JSX, Vue and Svelte files with `data-brushup-src="file:line:col"`,
 *  2. starts the Brushup edit server (loopback only), and
 *  3. injects the canvas overlay into the page.
 * It does nothing in `vite build`.
 */
const VIRTUAL = 'virtual:brushup-client';
const RESOLVED = '\0' + VIRTUAL;
/** The root route of React Router / Remix, which renders the HTML on the server (so `transformIndexHtml` never runs). */
const ROOT_ROUTE = /(^|\/)(app|src\/app|src)\/root\.[jt]sx$/;
const SSR_FRAMEWORK = /^(react-router|remix)/;
/** SvelteKit's generated browser entry: its pages are rendered on the server too, and it needs no root layout of the user's. */
const KIT_CLIENT = /\/generated\/(dev\/)?client\/app\.js$/;
/** A Vue or Svelte file asked for in part (its styles, say) or as something else (`?raw`). */
const PARTIAL = /[?&](vue|svelte|raw|url|type|lang)\b/;

const readText = (file: string) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

export default function brushup(options: BrushupOptions = {}): Plugin {
  let root = process.cwd();
  let host: DevHost | undefined;
  let serverRendered = false;
  let kit = false;
  let parseSfc: SfcParser;

  const plugin: Plugin = {
    name: 'brushup',
    apply: 'serve',
    enforce: 'pre',

    configResolved(config) {
      root = config.root;
      parseSfc = sfcParser(root);
      kit = config.plugins.some((p) => p.name.startsWith('vite-plugin-sveltekit'));
      if (kit) delete plugin.transformIndexHtml; // SvelteKit never calls it, and warns that a plugin has it
      serverRendered = config.plugins.some((p) => SSR_FRAMEWORK.test(p.name));
    },

    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : null;
    },

    /** The page loader for server-rendered frameworks: runs in the browser only, once, and skips if the HTML hook already did it. */
    load(id) {
      if (id !== RESOLVED) return null;
      if (!host) return 'export {};';
      return `if (typeof window !== 'undefined' && !window.__brushup) {
  window.__brushup = { mode: 'dev', ws: ${JSON.stringify(host.wsUrl)}, hash: '' };
  const s = document.createElement('script');
  s.src = ${JSON.stringify(host.overlayUrl)};
  document.body.appendChild(s);
}
export {};`;
    },

    async configureServer(server) {
      host = await startDevHost(root, options);
      server.httpServer?.once('close', () => void host?.close());
      server.config.logger.info(`  ➜  Brushup canvas active (edits write back to your source)`);
    },

    // First of all the transforms, whatever the plugins' order: a Svelte or Vue preprocessor would move the lines the tags name.
    transform: {
      order: 'pre',
      handler(code, id) {
        const file = id.split('?')[0];
        if (kit && KIT_CLIENT.test(file.replace(/\\/g, '/'))) return { code: `${code}\nimport ${JSON.stringify(VIRTUAL)};\n`, map: null };
        const sfc = SFC_FILES.test(file) && !PARTIAL.test(id);
        if ((!sfc && !/\.[jt]sx$/.test(file)) || file.includes('/node_modules/')) return null;
        const rel = projectRelative(root, file);
        if (rel === null) return null;
        if (sfc) {
          const doc = parseSfc(code, file);
          return doc && (instrumentSfc(code, doc, rel, attrTakers(code, file, root, readText, parseSfc)) as { code: string; map: never } | null);
        }
        const out = instrument(code, file, rel) as { code: string; map: never } | null;
        // Server-rendered apps have no index.html to put the script in, so the root route pulls it in instead.
        // Appended (imports hoist), so it never shifts the line numbers the source tags depend on.
        if (serverRendered && ROOT_ROUTE.test(rel.replace(/\\/g, '/'))) {
          return { code: `${out?.code ?? code}\nimport ${JSON.stringify(VIRTUAL)};\n`, map: (out?.map ?? null) as never };
        }
        return out;
      },
    },

    transformIndexHtml() {
      if (!host) return;
      return [
        { tag: 'script', children: `window.__brushup=${JSON.stringify({ mode: 'dev', ws: host.wsUrl, hash: '' })};`, injectTo: 'head-prepend' },
        { tag: 'script', attrs: { src: host.overlayUrl }, injectTo: 'body' },
      ];
    },

    handleHotUpdate() {
      host?.notifyHmr();
    },
  };
  return plugin;
}
