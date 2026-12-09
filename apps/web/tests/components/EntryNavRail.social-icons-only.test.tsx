// @vitest-environment jsdom
//
// Third-party outbound links in the rail's bottom-left dock (Discord / Feishu /
// X / mail), the bottom-left account menu (GitHub help / feature request), and
// the top-right chrome cluster (GitHub star chip) are omitted in both signed-in
// and signed-out shells.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { WorkspaceCollabContext } from '@open-design/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EntryNavRail, resetWorkspaceDirectoryCache } from '../../src/components/EntryNavRail';
import { WORKSPACE_CHROME_ACCOUNT_ACTIONS_ID } from '../../src/components/workspaceChromeActions';
import { resetProjectRunStatusStore } from '../../src/hooks/useProjectRunStatuses';
import { I18nProvider, type Locale } from '../../src/i18n';

function teamContext(): WorkspaceCollabContext {
  return {
    workspaceId: 'ws-team',
    workspaceType: 'team',
    workspaceMemberId: 'wm-1',
    role: 'owner',
    memberStatus: 'active',
    lifecycleState: 'active',
    billingState: 'active',
    planId: 'team_plus',
    displayName: 'Leaf',
    seatSummary: { seatLimit: 5, usedSeats: 1, availableSeats: 4, isSeatFull: false },
    permissions: { canInviteMembers: true, canViewWorkspaceSettings: true },
  } as unknown as WorkspaceCollabContext;
}

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/messages?')) {
        return Response.json({ messages: [], nextCursor: null, unreadCount: 0 });
      }
      if (url.includes('/status')) return Response.json({ loggedIn: false });
      if (url.includes('/api/runs?')) return Response.json({ runs: [], awaitingInputProjectIds: [] });
      return Response.json({ items: [] });
    }),
  );
}

function renderRail(context: WorkspaceCollabContext | null, locale: Locale = 'en') {
  return render(
    <I18nProvider initial={locale}>
      <EntryNavRail
        view="home"
        onViewChange={() => {}}
        onNewProject={() => {}}
        open
        context={context}
        billing={null}
        footerNotice={context ? undefined : <div data-testid="local-sign-in-card">Sign in</div>}
      />
    </I18nProvider>,
  );
}

let chromeActionsHost: HTMLDivElement;

beforeEach(() => {
  localStorage.clear();
  resetWorkspaceDirectoryCache();
  resetProjectRunStatusStore();
  stubFetch();
  const chrome = document.createElement('header');
  chrome.className = 'workspace-tabs-chrome';
  chromeActionsHost = document.createElement('div');
  chromeActionsHost.id = WORKSPACE_CHROME_ACCOUNT_ACTIONS_ID;
  chrome.append(chromeActionsHost);
  document.body.append(chrome);
});

afterEach(() => {
  cleanup();
  resetWorkspaceDirectoryCache();
  resetProjectRunStatusStore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.querySelector('.workspace-tabs-chrome')?.remove();
});

describe('EntryNavRail omits third-party corner links', () => {
  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'omits bottom-left social links and top-right GitHub link in %s across both account states',
    async (locale) => {
      for (const context of [null, teamContext()]) {
        const view = renderRail(context, locale);
        await act(async () => {});
        expect(screen.queryByTestId('entry-nav-rail-social')).toBeNull();
        expect(screen.queryByTestId('entry-nav-rail-discord')).toBeNull();
        expect(screen.queryByTestId('entry-nav-local-account-dock')).toBeNull();
        expect(screen.queryByTestId('entry-top-right-github')).toBeNull();
        view.unmount();
      }
    },
  );

  it('omits GitHub help and feature-request links from the signed-in account menu', async () => {
    renderRail(teamContext(), 'en');
    await act(async () => {});
    fireEvent.click(screen.getByTestId('entry-nav-account'));
    const links = screen.queryAllByRole('menuitem');
    for (const item of links) {
      expect(item.getAttribute('href') ?? '').not.toContain('github.com');
    }
  });
});
