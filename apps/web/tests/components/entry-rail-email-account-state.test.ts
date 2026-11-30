import { describe, expect, it } from 'vitest';

import { resolveEntryRailAccountFooterState } from '../../src/components/entry-rail-account-state';
import type { WorkspaceContextState } from '../../src/collab/useWorkspaceContext';

describe('resolveEntryRailAccountFooterState in email sign-in mode', () => {
  it.each([undefined, 'unavailable', 'unsupported'] as const)(
    'shows the email account row for a signed-in email account (failure: %s)',
    (failure) => {
      expect(resolveEntryRailAccountFooterState({
        context: null,
        loading: false,
        ...(failure ? { failure } : {}),
      }, true, 'authenticated', true)).toBe('email-account');
    },
  );

  it('offers sign-in when the email account is signed out', () => {
    expect(resolveEntryRailAccountFooterState({ context: null, loading: false }, false, 'signed_out', true))
      .toBe('sign-in');
  });

  it('keeps the vela behavior when email sign-in is not the active backend', () => {
    expect(resolveEntryRailAccountFooterState({ context: null, loading: false }, true, 'authenticated', false))
      .toBe('sign-in');
  });

  it('still shows the cloud account row when a workspace context exists', () => {
    const context = { workspaceId: 'workspace-1' } as WorkspaceContextState['context'];
    expect(resolveEntryRailAccountFooterState({ context, loading: false }, true, 'authenticated', true))
      .toBe('hidden');
  });
});
