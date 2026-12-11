import { describe, expect, it } from 'vitest';
import {
  localizeManualEditPatch,
  manualEditFragmentTargetId,
  parseManualEditFragmentTargetId,
  resolveManualEditFragmentFile,
} from '../../src/edit-mode/fragment-targets';

describe('manual edit fragment target ids', () => {
  it('round-trips a fragment file and local path id', () => {
    const id = manualEditFragmentTargetId('src/modules/weather/weather.html', 'path-0-1-0');
    expect(id).toBe('src/modules/weather/weather.html::path-0-1-0');
    expect(parseManualEditFragmentTargetId(id)).toEqual({
      file: 'src/modules/weather/weather.html',
      localId: 'path-0-1-0',
    });
  });

  it('ignores ids of the viewed file and malformed fragment ids', () => {
    expect(parseManualEditFragmentTargetId('path-0-1')).toBeNull();
    expect(parseManualEditFragmentTargetId('hero-title')).toBeNull();
    expect(parseManualEditFragmentTargetId('__body__')).toBeNull();
    expect(parseManualEditFragmentTargetId('src/app.js::path-0')).toBeNull();
    expect(parseManualEditFragmentTargetId('src/a.html::hero')).toBeNull();
    expect(parseManualEditFragmentTargetId('::path-0')).toBeNull();
  });

  it('resolves fragment paths against the viewed file directory', () => {
    expect(resolveManualEditFragmentFile('index.html', 'src/modules/cart/cart.html')).toBe('src/modules/cart/cart.html');
    expect(resolveManualEditFragmentFile('index.html', './src/./modules/cart/cart.html')).toBe('src/modules/cart/cart.html');
    expect(resolveManualEditFragmentFile('pages/mobile.html', '../src/modules/cart/cart.html')).toBe('src/modules/cart/cart.html');
    expect(resolveManualEditFragmentFile('pages/mobile.html', 'parts/header.html')).toBe('pages/parts/header.html');
  });

  it('refuses fragment paths outside the project or not pointing at HTML', () => {
    expect(resolveManualEditFragmentFile('index.html', '../other/raw/x.html')).toBeNull();
    expect(resolveManualEditFragmentFile('pages/mobile.html', '../../x.html')).toBeNull();
    expect(resolveManualEditFragmentFile('index.html', 'src/main.js')).toBeNull();
    expect(resolveManualEditFragmentFile('index.html', '')).toBeNull();
  });

  it('re-targets element patches at the fragment-local id', () => {
    expect(localizeManualEditPatch(
      { id: 'src/a.html::path-0-2', kind: 'set-text', value: 'Hi' },
      'path-0-2',
    )).toEqual({ id: 'path-0-2', kind: 'set-text', value: 'Hi' });
    const tokenPatch = { kind: 'set-token' as const, token: '--brand', value: '#000' };
    expect(localizeManualEditPatch(tokenPatch, 'path-0')).toBe(tokenPatch);
  });
});
