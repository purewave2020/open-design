import { describe, expect, it } from 'vitest';

import {
  buildDesignMd,
  contrastRatio,
  DEFAULT_BUILDER_STATE,
  deriveTokens,
  hasBuilderMarker,
  normalizeHex,
  parseBuilderState,
} from '../../../src/components/poisson/ds-builder-model';

describe('PoissonDesign design-system builder model', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('00B0B0')).toBe('#00b0b0');
    expect(normalizeHex('nope', '#111111')).toBe('#111111');
  });

  it('derives a light and a dark token set from the same seed', () => {
    const light = deriveTokens({ ...DEFAULT_BUILDER_STATE, primary: '#1677ff' });
    const dark = deriveTokens({ ...DEFAULT_BUILDER_STATE, primary: '#1677ff', mode: 'dark' });
    expect(light.background).toBe('#ffffff');
    expect(dark.background).not.toBe('#ffffff');
    expect(contrastRatio(light.foreground, light.background)).toBeGreaterThan(7);
    expect(contrastRatio(dark.foreground, dark.background)).toBeGreaterThan(7);
    expect(contrastRatio(light.onPrimary, light.primary)).toBeGreaterThanOrEqual(3);
  });

  it('keeps custom secondary / tertiary colours and derives them otherwise', () => {
    const auto = deriveTokens({ ...DEFAULT_BUILDER_STATE });
    const custom = deriveTokens({ ...DEFAULT_BUILDER_STATE, secondary: '#FF0000', tertiary: '#00ff00' });
    expect(auto.secondary).toMatch(/^#[0-9a-f]{6}$/);
    expect(custom.secondary).toBe('#ff0000');
    expect(custom.tertiary).toBe('#00ff00');
  });

  it('writes a DESIGN.md whose colour list the daemon swatch reader understands', () => {
    const body = buildDesignMd({ ...DEFAULT_BUILDER_STATE, name: 'Test system', primary: '#1677ff' });
    expect(body.startsWith('# Test system')).toBe(true);
    expect(body).toContain('- **Primary:** `#1677ff`');
    expect(body).toContain('- **Background:** `#ffffff`');
    expect(body).toMatch(/- \*\*Foreground:\*\* `#[0-9a-f]{6}`/);
    expect(body).toMatch(/- \*\*Border:\*\* `#[0-9a-f]{6}`/);
    expect(body).toContain('--color-primary: #1677ff;');
    expect(hasBuilderMarker(body)).toBe(true);
  });

  it('round-trips the knobs through the DESIGN.md marker', () => {
    const state = {
      ...DEFAULT_BUILDER_STATE,
      name: 'Round trip',
      description: 'desc',
      mode: 'dark' as const,
      primary: '#7c3aed',
      radius: 'full' as const,
      density: 'compact' as const,
      headingFont: 'playfair' as const,
    };
    const parsed = parseBuilderState(buildDesignMd(state), { name: 'Round trip' });
    expect(parsed).toMatchObject({
      name: 'Round trip',
      mode: 'dark',
      primary: '#7c3aed',
      radius: 'full',
      density: 'compact',
      headingFont: 'playfair',
    });
  });

  it('makes a best guess from a DESIGN.md it did not write', () => {
    const parsed = parseBuilderState(
      '# Other\n\n- **Primary:** `#E11D48`\n- **Background:** `#0B0B0F`\n',
      { name: 'Other', description: 'x' },
    );
    expect(parsed.primary).toBe('#e11d48');
    expect(parsed.mode).toBe('dark');
    expect(parsed.name).toBe('Other');
  });
});
