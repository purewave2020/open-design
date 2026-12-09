import { describe, expect, it } from 'vitest';
import {
  PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE,
  PROTOTYPE_TEMPLATE_LOADER_SOURCE,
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
  it('treats module and component HTML under src/ as fragments, never pages', () => {
    expect(isPrototypeHtmlFragmentPath('src/modules/cart/cart.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('src/modules/cart/cart-empty.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('src/components/tab-bar/tab-bar.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('./src/modules/home/home.htm')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('app-v2\\src\\modules\\home\\home.html')).toBe(true);
    expect(isPrototypeHtmlFragmentPath('index.html')).toBe(false);
    expect(isPrototypeHtmlFragmentPath('mobile.html')).toBe(false);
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

  it('describes the module tree, the shell, and the canonical loader', () => {
    const directive = renderPrototypeSourceLayoutDirective();
    expect(directive).toContain('src/modules/');
    expect(directive).toContain('<name>/<name>.html');
    expect(directive).toContain('<script type="module" src="./src/main.js"></script>');
    expect(directive).toContain('Split HTML by functional module');
    expect(directive).toContain(PROTOTYPE_TEMPLATE_LOADER_SOURCE.trim());
    expect(directive).toContain("new URL('./cart.html', import.meta.url)");
    expect(PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE).toBe('prototype-source-layout.md');
    // The directive rides OD Next as an executable instruction; it must stay
    // inside the planning/Build-only vocabulary.
    expect(() => assertOdNextPlanningBuildOnlyV2(directive, 'prototype-source-layout')).not.toThrow();
  });

  it('is quoted into the OD Next stable context only when requested on a filesystem run', () => {
    const withLayout = composeOdNextStrategyStableRequestContextV2({ prototypeSourceLayout: true });
    expect(withLayout).toContain('<od-next-context kind="instruction" name="prototype-source-layout">');
    expect(withLayout).toContain('src/core/template.js');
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
  });
});
