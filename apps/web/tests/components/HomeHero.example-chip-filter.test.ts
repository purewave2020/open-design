// Home example-prompt chip filtering — pure derivation contract.
//
// The invariant this suite locks: the generic `od-media-generation`
// catch-all router must never appear as an example preset under the image
// chip, so the "Media generation (default scenario)" card neither shows up
// nor shows up pre-selected.

import { describe, expect, it } from 'vitest';
import type { InstalledPluginRecord } from '@open-design/contracts';
import {
  homeHeroExamplePluginsForChip,
  pluginMatchesExampleChip,
} from '../../src/components/HomeHero';

interface MakeArgs {
  id: string;
  title?: string;
  tags?: string[];
  mode?: string;
  surface?: string;
  scenario?: string;
}

function make(args: MakeArgs): InstalledPluginRecord {
  return {
    id: args.id,
    title: args.title ?? args.id,
    version: '0.1.0',
    sourceKind: 'bundled',
    source: '/tmp',
    trust: 'bundled',
    capabilitiesGranted: [],
    manifest: {
      name: args.id,
      version: '0.1.0',
      title: args.title ?? args.id,
      ...(args.tags ? { tags: args.tags } : {}),
      od: {
        kind: 'scenario',
        ...(args.mode ? { mode: args.mode } : {}),
        ...(args.surface ? { surface: args.surface } : {}),
        ...(args.scenario ? { scenario: args.scenario } : {}),
        // Give every fixture a renderable preset query so the
        // `pluginPresetQuery` filter inside homeHeroExamplePluginsForChip
        // keeps it — isolating the chip-match / hidden-id logic under test.
        useCase: { query: `use ${args.id}` },
      },
    },
    fsPath: '/tmp',
    installedAt: 0,
    updatedAt: 0,
  } as unknown as InstalledPluginRecord;
}

const imageTemplate = make({
  id: 'image-template-editorial-portrait',
  title: 'Editorial portrait',
  tags: ['image-template', 'first-party', 'image', 'portrait'],
  mode: 'image',
  surface: 'image',
  scenario: 'marketing',
});

// Mirrors plugins/_official/scenarios/od-media-generation (catch-all default).
const mediaGeneration = make({
  id: 'od-media-generation',
  title: 'Media generation (default scenario)',
  tags: ['scenario', 'first-party', 'media-generation', 'image'],
});

describe('pluginMatchesExampleChip — image chip', () => {
  it('keeps a genuine image template under the image chip', () => {
    expect(pluginMatchesExampleChip(imageTemplate, 'image')).toBe(true);
  });
});

describe('homeHeroExamplePluginsForChip — image chip', () => {
  it('shows the image template but not the media-generation default', () => {
    const ids = homeHeroExamplePluginsForChip('image', [imageTemplate, mediaGeneration], 'en').map((p) => p.id);
    expect(ids).toContain('image-template-editorial-portrait');
    expect(ids).not.toContain('od-media-generation');
  });
});
