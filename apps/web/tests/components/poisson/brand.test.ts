import { vi } from 'vitest';

vi.hoisted(() => {
  (globalThis as { __POISSON_LEGACY_UI__?: boolean }).__POISSON_LEGACY_UI__ = false;
});

import { describe, expect, it } from 'vitest';

import { rebrandText } from '../../../src/components/poisson/brand';
import { poissonBrandName } from '../../../src/components/poisson/flags';

describe('PoissonDesign wording', () => {
  it('names the product PoissonDesign', () => {
    expect(poissonBrandName()).toBe('PoissonDesign');
    expect(rebrandText('Welcome to OpenDesign')).toBe('Welcome to PoissonDesign');
    expect(rebrandText('Open Design is signed out')).toBe('PoissonDesign is signed out');
  });

  it('leaves handles, URLs and ids alone', () => {
    expect(rebrandText('follow @OpenDesignHQ')).toBe('follow @OpenDesignHQ');
    expect(rebrandText('https://opendesign.ai/docs')).toBe('https://opendesign.ai/docs');
    expect(rebrandText('open-design')).toBe('open-design');
  });
});
