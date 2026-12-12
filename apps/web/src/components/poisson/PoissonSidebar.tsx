import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkspaceCollabContext } from '@open-design/contracts';
import { useI18n } from '../../i18n';
import type { Project } from '../../types';
import { Icon } from '../Icon';
import { RailRecentSection } from '../EntryNavRail';
import { PoissonLogo, PoissonMark } from './PoissonLogo';
import { poissonCopy } from './copy';

const COLLAPSED_STORAGE_KEY = 'pd.sidebar.collapsed';
const EMPTY_IDS: ReadonlySet<string> = new Set();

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
  /** Unused by the PoissonDesign row menu (问题文档 #7 dropped 复制项目);
   *  kept so callers need not change. */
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
  // 问题文档 #7 — 批量操作: null while the list reads normally; otherwise the
  // ids picked for 批量删除.
  const [batchIds, setBatchIds] = useState<Set<string> | null>(null);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [batchFailed, setBatchFailed] = useState(0);
  const batchActive = batchIds !== null;
  const selectedCount = batchIds?.size ?? 0;
  const allSelected = batchActive && projects.length > 0 && selectedCount === projects.length;

  // Projects that leave the list (deleted elsewhere, refreshed) leave the
  // selection too, and an emptied list ends the batch.
  useEffect(() => {
    if (!batchIds) return;
    const present = new Set(projects.map((project) => project.id));
    if (present.size === 0) {
      setBatchIds(null);
      return;
    }
    if ([...batchIds].some((id) => !present.has(id))) {
      setBatchIds(new Set([...batchIds].filter((id) => present.has(id))));
    }
  }, [projects, batchIds]);

  useEffect(() => {
    if (collapsed) setBatchIds(null);
  }, [collapsed]);

  const exitBatch = useCallback(() => {
    setBatchIds(null);
    setBatchConfirmOpen(false);
    setBatchFailed(0);
  }, []);

  const toggleBatchId = useCallback((id: string) => {
    setBatchIds((current) => {
      const next = new Set(current ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const runBatchDelete = useCallback(async () => {
    if (!batchIds || batchIds.size === 0 || !onDeleteProject || batchDeleting) return;
    setBatchDeleting(true);
    setBatchFailed(0);
    let failed = 0;
    for (const id of batchIds) {
      try {
        const result = await onDeleteProject(id);
        if (result === false) failed += 1;
      } catch {
        failed += 1;
      }
    }
    setBatchDeleting(false);
    if (failed > 0) {
      setBatchFailed(failed);
      return;
    }
    exitBatch();
    void Promise.resolve(onRefreshProjects()).catch(() => {});
  }, [batchIds, batchDeleting, exitBatch, onDeleteProject, onRefreshProjects]);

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
              /* 问题文档 #7: the row menu is 重命名 / 批量操作 / 删除 — no 复制项目,
                 no 转入团队空间. */
              allowMoveToTeam={false}
              batch={onDeleteProject ? {
                label: copy.batchActions,
                active: batchActive,
                selectedIds: batchIds ?? EMPTY_IDS,
                onStart: (id) => setBatchIds(new Set([id])),
                onToggle: toggleBatchId,
              } : undefined}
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

      {batchActive && !collapsed ? (
        <div className="pd-sidebar__batch" data-testid="pd-sidebar-batch">
          <div className="pd-sidebar__batch-row">
            <button
              type="button"
              role="checkbox"
              aria-checked={allSelected ? true : selectedCount > 0 ? 'mixed' : false}
              className="pd-sidebar__batch-all"
              data-testid="pd-sidebar-batch-all"
              onClick={() => setBatchIds(allSelected ? new Set() : new Set(projects.map((project) => project.id)))}
            >
              <span
                className={`pd-batch-check${allSelected ? ' is-checked' : selectedCount > 0 ? ' is-mixed' : ''}`}
                aria-hidden
              >
                {allSelected ? <Icon name="check" size={11} strokeWidth={2.4} /> : null}
              </span>
              <span>{copy.selectAll.replace('{n}', String(selectedCount))}</span>
            </button>
            <button
              type="button"
              className="pd-sidebar__icon-btn"
              aria-label={copy.exitBatch}
              title={copy.exitBatch}
              data-testid="pd-sidebar-batch-exit"
              onClick={exitBatch}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
          <button
            type="button"
            className="pd-sidebar__batch-delete"
            data-testid="pd-sidebar-batch-delete"
            disabled={selectedCount === 0}
            onClick={() => {
              setBatchFailed(0);
              setBatchConfirmOpen(true);
            }}
          >
            <Icon name="trash" size={14} />
            <span>{copy.batchDelete}</span>
          </button>
        </div>
      ) : null}

      {batchConfirmOpen ? (
        <div
          className="pd-confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !batchDeleting) setBatchConfirmOpen(false);
          }}
        >
          <div className="pd-confirm" role="alertdialog" aria-modal="true" aria-labelledby="pd-batch-delete-title">
            <h2 className="pd-confirm__title" id="pd-batch-delete-title">{copy.batchDeleteTitle}</h2>
            <p className="pd-confirm__body">
              {batchFailed > 0
                ? copy.batchDeleteFailed.replace('{n}', String(batchFailed))
                : copy.batchDeleteBody.replace('{n}', String(selectedCount))}
            </p>
            <div className="pd-confirm__actions">
              <button
                type="button"
                className="pd-btn"
                disabled={batchDeleting}
                onClick={() => setBatchConfirmOpen(false)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className="pd-btn pd-btn--danger"
                disabled={batchDeleting || selectedCount === 0}
                data-testid="pd-sidebar-batch-confirm"
                onClick={() => void runBatchDelete()}
              >
                {batchDeleting ? copy.deleting : copy.delete}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className={`pd-sidebar__foot${batchActive && !collapsed ? ' is-batch' : ''}`} ref={accountRef}>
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
