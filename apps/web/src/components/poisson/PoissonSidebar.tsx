import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkspaceCollabContext } from '@open-design/contracts';
import { useI18n } from '../../i18n';
import type { Project } from '../../types';
import { Icon } from '../Icon';
import { RailRecentSection } from '../EntryNavRail';
import { PoissonLogo, PoissonMark } from './PoissonLogo';
import { poissonCopy } from './copy';

const COLLAPSED_STORAGE_KEY = 'pd.sidebar.collapsed';

function readStoredCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Speech-bubble glyph the design draft leads every history row with. */
function ChatBubbleGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <path
        d="M8 2.25c-3.31 0-5.75 2.2-5.75 4.9 0 1.37.63 2.6 1.68 3.48l-.43 2.15c-.05.27.22.47.46.35l2.36-1.18c.53.12 1.09.18 1.68.18 3.31 0 5.75-2.2 5.75-4.98S11.31 2.25 8 2.25Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavItem({
  icon,
  label,
  active,
  collapsed,
  onClick,
  testId,
}: {
  icon: ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      className={`pd-sidebar__nav${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      onClick={onClick}
      data-testid={testId}
    >
      <span className="pd-sidebar__nav-icon" aria-hidden>{icon}</span>
      <span className="pd-sidebar__nav-label">{label}</span>
    </button>
  );
}

export interface PoissonSidebarProps {
  /** Which top destination is lit: 新建任务 (home composer), 设计体系, or none. */
  activeDestination: 'new-task' | 'design-systems' | null;
  activeProjectId: string | null;
  projects: Project[];
  workspaceContext: WorkspaceCollabContext | null;
  /** Signed in to a cloud account (otherwise the row reads as the local user). */
  signedIn: boolean;
  userName: string | null;
  userImage?: string | null;
  canInvite: boolean;
  onNewTask: () => void;
  onOpenDesignSystems: () => void;
  onOpenProject: (id: string) => void | Promise<unknown>;
  onRefreshProjects: () => Promise<unknown> | void;
  onRenameProject?: (id: string, name: string) => void;
  onDeleteProject?: (id: string) => Promise<boolean | void> | boolean | void;
  onDuplicateProject?: (id: string) => Promise<void> | void;
  onOpenAllProjects: () => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut?: () => void | Promise<void>;
  onInvite?: () => void;
}

/**
 * PoissonDesign workbench navigation (design draft node 31-6457): logo +
 * collapse toggle, 新建任务 / 设计体系, the 历史任务 list, and the account row.
 * Secondary destinations that the draft has no slot for (全部项目, 设置, 登录,
 * 邀请) live in the account row's menu.
 */
export function PoissonSidebar(props: PoissonSidebarProps) {
  const {
    activeDestination,
    activeProjectId,
    projects,
    workspaceContext,
    signedIn,
    userName,
    userImage,
    canInvite,
    onNewTask,
    onOpenDesignSystems,
    onOpenProject,
    onRefreshProjects,
    onRenameProject,
    onDeleteProject,
    onDuplicateProject,
    onOpenAllProjects,
    onOpenSettings,
    onSignIn,
    onSignOut,
    onInvite,
  } = props;
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  const [collapsed, setCollapsed] = useState<boolean>(readStoredCollapsed);
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_STORAGE_KEY, String(collapsed));
    } catch {
      // Storage disabled: the toggle still works for this session.
    }
  }, [collapsed]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const refresh = useCallback(() => {
    if (refreshing) return;
    setRefreshing(true);
    Promise.resolve(onRefreshProjects())
      .catch(() => {})
      .finally(() => setRefreshing(false));
  }, [onRefreshProjects, refreshing]);

  const displayName = signedIn ? (userName?.trim() || copy.localUser) : copy.localUser;
  const initial = signedIn
    ? (displayName.charAt(0).toUpperCase() || copy.localInitial)
    : copy.localInitial;

  const runMenuAction = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <aside
      className={`pd-sidebar${collapsed ? ' is-collapsed' : ''}`}
      aria-label={copy.history}
      data-testid="pd-sidebar"
    >
      <div className="pd-sidebar__head">
        {collapsed ? (
          <button
            type="button"
            className="pd-sidebar__mark-btn"
            onClick={() => setCollapsed(false)}
            aria-label={copy.expand}
            title={copy.expand}
          >
            <PoissonMark size={24} />
          </button>
        ) : (
          <>
            <button
              type="button"
              className="pd-sidebar__brand"
              onClick={onNewTask}
              aria-label="PoissonDesign"
            >
              <PoissonLogo size={24} />
            </button>
            <button
              type="button"
              className="pd-sidebar__icon-btn"
              onClick={() => setCollapsed(true)}
              aria-label={copy.collapse}
              title={copy.collapse}
              data-testid="pd-sidebar-collapse"
            >
              <Icon name="panel-left" size={16} />
            </button>
          </>
        )}
      </div>

      <nav className="pd-sidebar__navs">
        <NavItem
          icon={<Icon name="plus" size={16} />}
          label={copy.newTask}
          active={activeDestination === 'new-task'}
          collapsed={collapsed}
          onClick={onNewTask}
          testId="pd-sidebar-new-task"
        />
        <NavItem
          icon={<Icon name="palette" size={16} />}
          label={copy.designSystems}
          active={activeDestination === 'design-systems'}
          collapsed={collapsed}
          onClick={onOpenDesignSystems}
          testId="pd-sidebar-design-systems"
        />
      </nav>

      <div className="pd-sidebar__divider" />

      {collapsed ? <div className="pd-sidebar__spacer" /> : (
        <div className="pd-sidebar__history">
          {projects.length > 0 ? (
            <RailRecentSection
              projects={projects}
              activeProjectId={activeProjectId}
              collapsible={false}
              leadingGlyph={<ChatBubbleGlyph />}
              headerAction={(
                <button
                  type="button"
                  className={`pd-sidebar__icon-btn pd-sidebar__refresh${refreshing ? ' is-spinning' : ''}`}
                  onClick={refresh}
                  aria-label={copy.refresh}
                  title={copy.refresh}
                  data-testid="pd-sidebar-refresh"
                >
                  <Icon name="refresh" size={14} />
                </button>
              )}
              onOpen={onOpenProject}
              onRename={onRenameProject}
              onDelete={onDeleteProject}
              onDuplicate={onDuplicateProject}
              workspaceContext={workspaceContext}
              analyticsPage="home"
              label={copy.history}
            />
          ) : (
            <div className="entry-nav-rail__recent">
              <div className="entry-nav-rail__recent-head is-static">
                <span className="entry-nav-rail__recent-title">{copy.history}</span>
              </div>
              <p className="pd-sidebar__empty">{copy.noHistory}</p>
            </div>
          )}
        </div>
      )}

      <div className="pd-sidebar__foot" ref={accountRef}>
        <button
          type="button"
          className="pd-sidebar__account"
          onClick={() => setMenuOpen((open) => !open)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={copy.accountMenu}
          title={collapsed ? displayName : undefined}
          data-testid="pd-sidebar-account"
        >
          <span className="pd-sidebar__avatar" aria-hidden>
            {signedIn && userImage ? <img src={userImage} alt="" /> : initial}
          </span>
          <span className="pd-sidebar__account-name">{displayName}</span>
        </button>
        {menuOpen ? (
          <div className="pd-sidebar__menu" role="menu">
            <button type="button" role="menuitem" className="pd-sidebar__menu-item" onClick={() => runMenuAction(onOpenAllProjects)}>
              <Icon name="folder" size={15} />
              <span>{copy.allProjects}</span>
            </button>
            <button type="button" role="menuitem" className="pd-sidebar__menu-item" onClick={() => runMenuAction(onOpenSettings)}>
              <Icon name="settings" size={15} />
              <span>{copy.settings}</span>
            </button>
            {canInvite && onInvite ? (
              <button type="button" role="menuitem" className="pd-sidebar__menu-item" onClick={() => runMenuAction(onInvite)}>
                <Icon name="share" size={15} />
                <span>{copy.invite}</span>
              </button>
            ) : null}
            <div className="pd-sidebar__menu-divider" />
            {signedIn ? (
              onSignOut ? (
                <button type="button" role="menuitem" className="pd-sidebar__menu-item" onClick={() => runMenuAction(() => { void onSignOut(); })}>
                  <Icon name="log-out" size={15} />
                  <span>{copy.signOut}</span>
                </button>
              ) : null
            ) : (
              <button type="button" role="menuitem" className="pd-sidebar__menu-item" onClick={() => runMenuAction(onSignIn)}>
                <Icon name="log-in" size={15} />
                <span>{copy.signIn}</span>
              </button>
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
