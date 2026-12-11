import { describe, expect, it } from 'vitest';
import {
  PROTOTYPE_APP_NAMESPACE_SOURCE,
  PROTOTYPE_NAV_SOURCE,
  PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE,
  PROTOTYPE_SOURCE_LAYOUT_VERSION,
  PROTOTYPE_STORE_SOURCE,
  isPrototypeHtmlFragmentPath,
  prototypeSourceLayoutApplies,
  renderPrototypeSourceLayoutDirective,
} from '../src/prompts/prototype-source-layout.js';
import {
  assertOdNextPlanningBuildOnlyV2,
  composeOdNextStrategyStableRequestContextV2,
} from '../src/prompts/od-next-strategy.js';
import { detectOdNextLayoutPrimitives } from '../src/prompts/od-next-device-frame.js';
import { composeSystemPrompt } from '../src/prompts/system.js';

describe('prototype source layout', () => {
  it('still treats layout 1.x module and component HTML under src/ as fragments, never pages', () => {
    expect(isPrototypeHtmlFragmentPath('src/modules/cart/cart.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('src/modules/cart/cart-empty.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('src/components/tab-bar/tab-bar.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('./src/modules/home/home.htm')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('app-v2\\src\\modules\\home\\home.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('index.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('cart.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('mobile/index.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('src/index.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('src/modules/cart/cart.js')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('pages/modules/cart.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('')).toBe(false);
    expect(isPrototypeHtmlFragmentPath(null)).toBe(false);
  });

  it('applies to prototype and free-form projects only', () => {
    expect(prototypeSourceLayoutApplies({ metadata: { kind: 'prototype' } })).toBe(true);
    expect(prototypeSourceLayoutApplies({ metadata: { kind: 'other' } })).toBe(true);
    expect(prototypeSourceLayoutApplies({ metadata: { kind: 'deck' } })).toBe(false);
    expect(prototypeSourceLayoutApplies({ metadata: { kind: 'template' } })).toBe(false);
    expect(prototypeSourceLayoutApplies({ metadata: { kind: 'image' } })).toBe(false);
    for (const intent of ['live-artifact', 'web-clone', 'webgl-experience', 'marketing', 'document']) {
      expect(prototypeSourceLayoutApplies({ metadata: { kind: 'prototype', intent } })).toBe(false);
    }
    expect(prototypeSourceLayoutApplies({ metadata: null, skillMode: 'prototype' })).toBe(true);
    expect(prototypeSourceLayoutApplies({ metadata: null })).toBe(true);
    expect(prototypeSourceLayoutApplies({ metadata: null, skillMode: 'deck' })).toBe(false);
  });

  it('gives only pages an HTML file, each a complete standalone document', () => {
    const directive = renderPrototypeSourceLayoutDirective();
    expect(PROTOTYPE_SOURCE_LAYOUT_VERSION).toBe('2.0.0');
    expect(directive).toContain('## Prototype source layout (one HTML file per page)');
    expect(directive).toContain('Only a page gets an HTML file');
    expect(directive).toContain('never get an HTML file of their own');
    expect(directive).toContain('<page>.html');
    expect(directive).toContain('src/pages/');
    expect(directive).toContain('CSS and JS only, never HTML');
    expect(directive).toContain('<!doctype html>');
    expect(directive).toContain('<template id="cart-item-template">');
    expect(directive).toContain('<script src="./src/pages/cart/cart.js" defer></script>');
    // The runtime fragment model is gone: nothing is fetched or mounted.
    expect(directive).not.toContain('src/modules/');
    expect(directive).not.toContain('loadTemplate');
    expect(directive).not.toContain('<script type="module"');
    expect(directive).not.toMatch(/\bimport\s*\{/);
    expect(PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE).toBe('prototype-source-layout.md');
    // The directive rides OD Next as an executable instruction; it must stay
    // inside the planning/Build-only vocabulary.
    expect(() => assertOdNextPlanningBuildOnlyV2(directive, 'prototype-source-layout')).not.toThrow();
  });

  it('ships the shared core scripts verbatim as classic scripts', () => {
    const directive = renderPrototypeSourceLayoutDirective();
    for (const source of [PROTOTYPE_APP_NAMESPACE_SOURCE, PROTOTYPE_STORE_SOURCE, PROTOTYPE_NAV_SOURCE]) {
      expect(directive).toContain(source.trim());
      expect(source).not.toMatch(/^\s*(?:import|export)\b/m);
    }
    expect(PROTOTYPE_STORE_SOURCE).toContain('App.core.store = { get, set, subscribe };');
    expect(PROTOTYPE_NAV_SOURCE).toContain('App.core.nav = { go };');
  });

  it('keeps the core scripts runnable in a page context', () => {
    const storage = new Map<string, string>();
    const clicked: string[] = [];
    const appended: unknown[] = [];
    const window = {
      App: undefined as unknown,
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => { storage.set(key, value); },
      },
    };
    const document = {
      createElement: () => {
        const link = {
          href: '',
          hidden: false,
          click: () => { clicked.push(link.href); },
          remove: () => { appended.splice(appended.indexOf(link), 1); },
        };
        return link;
      },
      body: { append: (node: unknown) => { appended.push(node); } },
    };
    const run = (source: string) => new Function('window', 'document', `with (window) { ${source} }`)(window, document);
    run(PROTOTYPE_APP_NAMESPACE_SOURCE);
    run(PROTOTYPE_STORE_SOURCE);
    run(PROTOTYPE_NAV_SOURCE);
    const App = window.App as {
      core: {
        store: { get: (key: string, fallback?: unknown) => unknown; set: (key: string, value: unknown) => void; subscribe: (listener: () => void) => () => void };
        nav: { go: (href: string) => void };
      };
    };
    let notified = 0;
    App.core.store.subscribe(() => { notified += 1; });
    expect(App.core.store.get('cart', ['default'])).toEqual(['default']);
    App.core.store.set('cart', ['a']);
    expect(App.core.store.get('cart')).toEqual(['a']);
    expect(notified).toBe(1);
    expect(JSON.parse(storage.get('prototype:state') ?? '{}')).toEqual({ cart: ['a'] });
    App.core.nav.go('cart.html');
    expect(clicked).toEqual(['cart.html']);
    expect(appended).toEqual([]);
  });

  it('is quoted into the OD Next stable context only when requested on a filesystem run', () => {
    const withLayout = composeOdNextStrategyStableRequestContextV2({ prototypeSourceLayout: true });
    expect(withLayout).toContain('<od-next-context kind="instruction" name="prototype-source-layout">');
    expect(withLayout).toContain('src/core/store.js');
    expect(composeOdNextStrategyStableRequestContextV2({})).not.toContain('prototype-source-layout');
    expect(
      composeOdNextStrategyStableRequestContextV2({ prototypeSourceLayout: true }, 'text_artifact'),
    ).not.toContain('prototype-source-layout');
  });

  it('reaches the API/BYOK legacy composer for prototype projects that write files', () => {
    const heading = '## Prototype source layout';
    expect(composeSystemPrompt({ metadata: { kind: 'prototype' } } as never)).toContain(heading);
    expect(composeSystemPrompt({ metadata: { kind: 'other' } } as never)).toContain(heading);
    expect(composeSystemPrompt({ metadata: { kind: 'deck' } } as never)).not.toContain(heading);
    expect(
      composeSystemPrompt({ metadata: { kind: 'prototype', intent: 'web-clone' } } as never),
    ).not.toContain(heading);
    expect(
      composeSystemPrompt({ metadata: { kind: 'prototype' }, streamFormat: 'plain' } as never),
    ).not.toContain(heading);
    expect(
      composeSystemPrompt({ metadata: { kind: 'prototype' }, sessionMode: 'chat' } as never),
    ).not.toContain(heading);
  });

  it('recognizes primitives linked from the project stylesheet tree', () => {
    expect(
      detectOdNextLayoutPrimitives('<link rel="stylesheet" href="./src/styles/layout.css">', null),
    ).toBe('linked');
    expect(
      detectOdNextLayoutPrimitives('<link rel="stylesheet" href="src/styles/layout.css">', null),
    ).toBe('linked');
    expect(
      detectOdNextLayoutPrimitives('<link rel="stylesheet" href="../src/styles/layout.css">', null),
    ).toBe('linked');
    expect(
      detectOdNextLayoutPrimitives('<link rel="stylesheet" href="./src/styles/base.css">', null),
    ).toBe('absent');
  });
});
