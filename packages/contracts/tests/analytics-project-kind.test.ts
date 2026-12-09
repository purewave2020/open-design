import { describe, expect, it } from 'vitest';

import {
  projectKindFromMetadataToTracking,
  projectKindFromMetadataToTrackingOrLegacyDefault,
  projectKindToTracking,
  projectIntentFromMetadataToTracking,
} from '../src/analytics/events.js';

describe('projectIntentFromMetadataToTracking', () => {

  it('uses a bounded unknown for old projects and unexpected metadata', () => {
    expect(projectIntentFromMetadataToTracking(null)).toBe('unknown');
    expect(projectIntentFromMetadataToTracking({})).toBe('unknown');
    expect(projectIntentFromMetadataToTracking({ intent: 'private-prompt-text' })).toBe('unknown');
    expect(projectIntentFromMetadataToTracking({ intent: 'worker-visualizer' })).toBe('worker-visualizer');
  });
});

describe('projectKindToTracking', () => {
  it('maps the base project kinds to their tracking enum', () => {
    expect(projectKindToTracking('prototype')).toBe('prototype');
    expect(projectKindToTracking('deck')).toBe('slide_deck');
    expect(projectKindToTracking('template')).toBe('template');
    expect(projectKindToTracking('image')).toBe('image');
    expect(projectKindToTracking('video')).toBeNull();
    expect(projectKindToTracking('audio')).toBeNull();
    expect(projectKindToTracking('brand')).toBe('brand');
    expect(projectKindToTracking('live-artifact')).toBe('live_artifact');
    expect(projectKindToTracking('web-clone')).toBe('web_clone');
    expect(projectKindToTracking('other')).toBe('other');
    expect(projectKindToTracking(null)).toBeNull();
    expect(projectKindToTracking('bogus')).toBeNull();
  });

  it('splits prototype subtypes out via the metadata discriminators', () => {
    // Each Home task card persists a distinguishing metadata field; the
    // analytics kind must line up with the card the user picked.
    expect(projectKindToTracking('prototype', { fidelity: 'wireframe' })).toBe('wireframe');
    expect(projectKindToTracking('prototype', { platform: 'mobile-ios' })).toBe('mobile');
    expect(
      projectKindToTracking('prototype', { platformTargets: ['mobile-ios', 'mobile-android'] }),
    ).toBe('mobile');
    expect(projectKindToTracking('prototype', { intent: 'live-artifact' })).toBe('live_artifact');
    expect(projectKindToTracking('prototype', { intent: 'web-clone' })).toBe('web_clone');
    // A bare prototype (no discriminators) stays prototype.
    expect(projectKindToTracking('prototype', {})).toBe('prototype');
    expect(projectKindToTracking('prototype', { platform: 'web-desktop' })).toBe('prototype');
  });

  it('applies the web_clone > live_artifact > wireframe > mobile precedence', () => {
    expect(
      projectKindToTracking('prototype', {
        intent: 'web-clone',
        fidelity: 'wireframe',
        platform: 'mobile-ios',
      }),
    ).toBe('web_clone');
    expect(
      projectKindToTracking('prototype', {
        intent: 'live-artifact',
        fidelity: 'wireframe',
        platform: 'mobile-ios',
      }),
    ).toBe('live_artifact');
    expect(
      projectKindToTracking('prototype', { fidelity: 'wireframe', platform: 'mobile-ios' }),
    ).toBe('wireframe');
  });

  it('splits document out of generic other via intent', () => {
    expect(projectKindToTracking('other', { intent: 'document' })).toBe('document');
    expect(projectKindToTracking('other', {})).toBe('other');
    // The discriminators are scoped to their owning kind: a non-prototype kind
    // must not pick up wireframe/mobile, and document only applies to `other`.
    expect(projectKindToTracking('image', { fidelity: 'wireframe' })).toBe('image');
    expect(projectKindToTracking('deck', { intent: 'document' })).toBe('slide_deck');
  });

  it('derives the fine kind straight from a metadata object', () => {
    expect(
      projectKindFromMetadataToTracking({ kind: 'prototype', fidelity: 'wireframe' }),
    ).toBe('wireframe');
    expect(
      projectKindFromMetadataToTracking({
        kind: 'prototype',
        platformTargets: ['mobile-ios', 'mobile-android'],
      }),
    ).toBe('mobile');
    expect(
      projectKindFromMetadataToTracking({ kind: 'prototype', intent: 'live-artifact' }),
    ).toBe('live_artifact');
    expect(
      projectKindFromMetadataToTracking({ kind: 'prototype', intent: 'web-clone' }),
    ).toBe('web_clone');
    expect(projectKindFromMetadataToTracking({ kind: 'other', intent: 'document' })).toBe('document');
    expect(projectKindFromMetadataToTracking({ kind: 'deck' })).toBe('slide_deck');
    expect(projectKindFromMetadataToTracking({ kind: 'orbit' })).toBe('orbit');
    expect(projectKindFromMetadataToTracking(null)).toBeNull();
  });

  it('uses one prototype fallback for legacy metadata across runtimes', () => {
    expect(projectKindFromMetadataToTrackingOrLegacyDefault({})).toBe('prototype');
    expect(projectKindFromMetadataToTrackingOrLegacyDefault(null)).toBe('prototype');
    expect(projectKindFromMetadataToTrackingOrLegacyDefault({ kind: 'orbit' })).toBe('orbit');
    expect(projectKindFromMetadataToTrackingOrLegacyDefault({ kind: 'future-kind' })).toBe('other');
    expect(
      projectKindFromMetadataToTrackingOrLegacyDefault({ kind: 'other', intent: 'document' }),
    ).toBe('document');
  });
});
