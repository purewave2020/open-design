// @vitest-environment jsdom
//
// PoissonDesign workbench navigation (Figma node 31-6457): 新建任务 / 设计体系
// destinations, the 历史任务 list, and an account row whose menu carries the
// secondary destinations the draft has no slot for (全部项目 / 设置 / 登录).

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoissonSidebar, type PoissonSidebarProps } from '../../src/components/poisson/PoissonSidebar';
import { I18nProvider } from '../../src/i18n';

function renderSidebar(overrides: Partial<PoissonSidebarProps> = {}) {
  const props: PoissonSidebarProps = {
    activeDestination: 'new-task',
    activeProjectId: null,
    projects: [],
    workspaceContext: null,
    signedIn: false,
    userName: null,
    canInvite: false,
    onNewTask: vi.fn(),
    onOpenDesignSystems: vi.fn(),
    onOpenProject: vi.fn(),
    onRefreshProjects: vi.fn(),
    onOpenAllProjects: vi.fn(),
    onOpenSettings: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    onInvite: vi.fn(),
    ...overrides,
  };
  render(
    <I18nProvider initial="zh-CN">
      <PoissonSidebar {...props} />
    </I18nProvider>,
  );
  return props;
}

describe('PoissonSidebar', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('lists the two destinations and lights the active one', () => {
    renderSidebar({ activeDestination: 'design-systems' });

    const newTask = screen.getByTestId('pd-sidebar-new-task');
    const designSystems = screen.getByTestId('pd-sidebar-design-systems');
    expect(newTask.textContent).toContain('新建任务');
    expect(designSystems.textContent).toContain('设计体系');
    expect(designSystems.getAttribute('aria-current')).toBe('page');
    expect(newTask.getAttribute('aria-current')).toBeNull();
  });

  it('routes the destinations to their handlers', () => {
    const props = renderSidebar();

    fireEvent.click(screen.getByTestId('pd-sidebar-new-task'));
    fireEvent.click(screen.getByTestId('pd-sidebar-design-systems'));

    expect(props.onNewTask).toHaveBeenCalledTimes(1);
    expect(props.onOpenDesignSystems).toHaveBeenCalledTimes(1);
  });

  it('shows the 历史任务 heading with an empty note when there are no projects', () => {
    renderSidebar();

    expect(screen.getByText('历史任务')).toBeTruthy();
    expect(screen.getByText('暂无历史任务')).toBeTruthy();
  });

  it('keeps the secondary destinations in the account menu (signed out)', () => {
    const props = renderSidebar();

    expect(screen.getByTestId('pd-sidebar-account').textContent).toContain('本地用户');
    fireEvent.click(screen.getByTestId('pd-sidebar-account'));

    fireEvent.click(screen.getByRole('menuitem', { name: '全部项目' }));
    expect(props.onOpenAllProjects).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pd-sidebar-account'));
    fireEvent.click(screen.getByRole('menuitem', { name: '设置' }));
    expect(props.onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pd-sidebar-account'));
    expect(screen.queryByRole('menuitem', { name: '退出登录' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: '登录 / 注册' }));
    expect(props.onSignIn).toHaveBeenCalledTimes(1);
  });

  it('offers sign-out and invite to a signed-in team member', () => {
    const props = renderSidebar({ signedIn: true, userName: 'Alice', canInvite: true });

    expect(screen.getByTestId('pd-sidebar-account').textContent).toContain('Alice');
    fireEvent.click(screen.getByTestId('pd-sidebar-account'));
    expect(screen.queryByRole('menuitem', { name: '登录 / 注册' })).toBeNull();

    fireEvent.click(screen.getByRole('menuitem', { name: '邀请成员' }));
    expect(props.onInvite).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pd-sidebar-account'));
    fireEvent.click(screen.getByRole('menuitem', { name: '退出登录' }));
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });

  it('collapses to the icon rail and remembers it', () => {
    renderSidebar();

    fireEvent.click(screen.getByTestId('pd-sidebar-collapse'));

    expect(screen.getByTestId('pd-sidebar').className).toContain('is-collapsed');
    expect(window.localStorage.getItem('pd.sidebar.collapsed')).toBe('true');
    // Collapsed, the labels become the buttons' accessible names.
    expect(screen.getByRole('button', { name: '新建任务' })).toBeTruthy();
  });
});
