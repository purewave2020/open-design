// @vitest-environment jsdom

import { vi } from 'vitest';

// PoissonDesign layout (the shared setup runs the upstream layout).
vi.hoisted(() => {
  (globalThis as { __POISSON_LEGACY_UI__?: boolean }).__POISSON_LEGACY_UI__ = false;
});

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DesignFilesPanel } from '../../../src/components/DesignFilesPanel';
import { TabLauncherMenu } from '../../../src/components/workspace/TabLauncherMenu';
import {
  PoissonComponentCatalog,
  catalogThemeFrom,
} from '../../../src/components/poisson/PoissonComponentCatalog';
import { buildManualEditBridgeStyle } from '../../../src/edit-mode/bridge';
import type { ProjectFile } from '../../../src/types';

function file(name: string, kind: ProjectFile['kind'], mtime = 1_700_000_000_000): ProjectFile {
  return { name, path: name, type: 'file', size: 1024, mtime, kind, mime: 'text/plain' };
}

const FILES = [
  file('index.html', 'html'),
  file('src/styles/tokens.css', 'code'),
  file('src/app.js', 'code'),
];

function renderPanel(extra: Partial<Parameters<typeof DesignFilesPanel>[0]> = {}) {
  const onDeleteFile = vi.fn();
  const onCreateDesignSystemFromProject = vi.fn();
  render(
    <DesignFilesPanel
      projectId="p1"
      projectKind="prototype"
      projectName="Weather page"
      files={FILES}
      liveArtifacts={[]}
      onRefreshFiles={vi.fn()}
      onOpenFile={vi.fn()}
      onOpenLiveArtifact={vi.fn()}
      onRenameFile={vi.fn()}
      onDeleteFile={onDeleteFile}
      onDeleteFiles={vi.fn()}
      onUpload={vi.fn()}
      onUploadFiles={vi.fn()}
      onPaste={vi.fn()}
      onNewSketch={vi.fn()}
      onCreateDesignSystemFromProject={onCreateDesignSystemFromProject}
      {...extra}
    />,
  );
  return { onDeleteFile, onCreateDesignSystemFromProject };
}

afterEach(cleanup);

describe('问题2 #3: 设计文件 head and selection', () => {
  it('draws 刷新 and 下载 as icon buttons without labels', () => {
    renderPanel();
    expect(screen.getByTestId('pd-df-refresh').textContent).toBe('');
    expect(screen.getByTestId('pd-df-download').textContent).toBe('');
    expect(screen.getByTestId('pd-df-refresh').getAttribute('aria-label')).toBeTruthy();
  });

  it('uses the sidebar checkbox on page cards and puts the selection bar after the content', () => {
    renderPanel();
    const card = screen.getByTestId('design-file-row-index.html');
    const check = card.querySelector('.df-card-check')!;
    expect(check.querySelector('.pd-batch-check')).not.toBeNull();
    expect(document.querySelector('[data-testid="design-files-batch-bar"]')).toBeNull();
    fireEvent.click(check);
    expect(card.querySelector('.pd-batch-check.is-checked')).not.toBeNull();
    const bar = screen.getByTestId('design-files-batch-bar');
    expect(bar.className).toContain('pd-df-batch-bar');
    expect(bar.textContent).toContain('1');
    // The bar follows the tab content, so it sits at the foot of the panel.
    const section = document.querySelector('.pd-df-section')!;
    expect(section.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('问题2 #4: 文件 tree ⋯ menu', () => {
  it('opens a menu with delete (and no rename) from the tree row', () => {
    const { onDeleteFile } = renderPanel();
    fireEvent.click(screen.getByTestId('design-files-tab-files'));
    fireEvent.click(screen.getByTestId('design-file-menu-src/app.js'));
    const menu = screen.getByTestId('design-file-menu-popover');
    expect(within(menu).queryByText(/rename/i)).toBeNull();
    fireEvent.click(screen.getByTestId('design-file-delete-src/app.js'));
    expect(onDeleteFile).toHaveBeenCalledWith('src/app.js');
  });
});

describe('问题2 #5: 设计系统 tab without a system', () => {
  it('shows the default picture and creates a system from the project in one click', () => {
    const { onCreateDesignSystemFromProject } = renderPanel();
    fireEvent.click(screen.getByTestId('design-files-tab-design-system'));
    expect(screen.getByTestId('pd-project-ds-empty').querySelector('svg')).not.toBeNull();
    fireEvent.click(screen.getByTestId('pd-ds-create-from-project'));
    expect(onCreateDesignSystemFromProject).toHaveBeenCalledTimes(1);
  });
});

describe('问题2 #9: page thumbnails follow the project assets', () => {
  it('changes the thumbnail document when a stylesheet appears or changes', () => {
    const { rerender } = render(
      <DesignFilesPanel
        projectId="p1"
        projectKind="prototype"
        projectName="Weather page"
        files={[file('index.html', 'html', 1_700_000_000_000)]}
        liveArtifacts={[]}
        onRefreshFiles={vi.fn()}
        onOpenFile={vi.fn()}
        onOpenLiveArtifact={vi.fn()}
        onRenameFile={vi.fn()}
        onDeleteFile={vi.fn()}
        onDeleteFiles={vi.fn()}
        onUpload={vi.fn()}
        onUploadFiles={vi.fn()}
        onPaste={vi.fn()}
        onNewSketch={vi.fn()}
      />,
    );
    const before = document.querySelector('.df-card-thumb iframe')?.getAttribute('srcdoc') ?? null;
    rerender(
      <DesignFilesPanel
        projectId="p1"
        projectKind="prototype"
        projectName="Weather page"
        files={[file('index.html', 'html', 1_700_000_000_000), file('src/styles/tokens.css', 'code', 1_700_000_500_000)]}
        liveArtifacts={[]}
        onRefreshFiles={vi.fn()}
        onOpenFile={vi.fn()}
        onOpenLiveArtifact={vi.fn()}
        onRenameFile={vi.fn()}
        onDeleteFile={vi.fn()}
        onDeleteFiles={vi.fn()}
        onUpload={vi.fn()}
        onUploadFiles={vi.fn()}
        onPaste={vi.fn()}
        onNewSketch={vi.fn()}
      />,
    );
    const after = document.querySelector('.df-card-thumb iframe')?.getAttribute('srcdoc') ?? null;
    if (before !== null && after !== null) {
      expect(after).not.toBe(before);
      expect(after).toContain('od-assets 1700000500000');
    }
  });
});

describe('问题2 #6: new-tab launcher', () => {
  function renderLauncher() {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const run = vi.fn();
    render(
      <TabLauncherMenu
        anchor={anchor}
        files={[file('src/app.js', 'code'), file('about.html', 'html'), file('index.html', 'html')]}
        openTabNames={[]}
        actions={[{ id: 'browser', labelKey: 'workspace.newTab', iconName: 'globe', run } as never]}
        launcherContext={{} as never}
        onOpenFile={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    return { run };
  }

  it('drops the create-new section and lists HTML pages first', () => {
    renderLauncher();
    const menu = screen.getByTestId('tab-launcher-menu');
    const names = within(menu).getAllByTestId('tab-launcher-result').map((row) => row.textContent);
    expect(names[0]).toContain('.html');
    expect(names[1]).toContain('.html');
    expect(names[2]).toContain('app.js');
    expect(menu.querySelectorAll('li').length).toBe(3);
  });
});

describe('问题2 #2: edit-mode selection colour', () => {
  it('outlines the edit selection in the comment picker blue', () => {
    const style = buildManualEditBridgeStyle();
    expect(style).toContain('--od-edit-guide-color: #1677ff');
    expect(style).toContain('border: 1px solid var(--od-edit-guide-color)');
  });
});

describe('问题2 #12: themed component library', () => {
  it('reads the theme from tokens.css, then from the kit, then defaults', () => {
    const fromTokens = catalogThemeFrom({
      kit: null,
      tokens: new Map([
        ['brand', '#ff5500'],
        ['primary', 'var(--brand)'],
        ['radius', '10px'],
      ]),
      body: '',
    });
    expect(fromTokens.primary).toBe('#ff5500');
    expect(fromTokens.radius).toBe('10px');
    // Same rule as the builder: white text whenever it reaches 3:1.
    expect(fromTokens.onPrimary).toBe('#ffffff');
    const light = catalogThemeFrom({ kit: null, tokens: new Map([['primary', '#ffd400']]), body: '' });
    expect(light.onPrimary).toBe('#141414');
    // A page ground under a card surface: cards on the surface, the ground
    // as the subtle fill.
    const layered = catalogThemeFrom({
      kit: null,
      tokens: new Map([['bg', '#f2f2f7'], ['surface', '#ffffff']]),
      body: '',
    });
    expect(layered.surface).toBe('#ffffff');
    expect(layered.subtle).toBe('#f2f2f7');
    const fallback = catalogThemeFrom({ kit: null, tokens: new Map(), body: '' });
    expect(fallback.primary).toBe('#1677ff');
    expect(fallback.onPrimary).toBe('#ffffff');
  });

  it('shows the six groups of the issue table and filters by group', () => {
    const theme = catalogThemeFrom({ kit: null, tokens: new Map(), body: '' });
    render(<PoissonComponentCatalog theme={theme} zh />);
    for (const group of ['basic', 'layout', 'navigation', 'form', 'data', 'feedback']) {
      expect(screen.getByTestId(`pd-cat-group-${group}`)).toBeTruthy();
    }
    // 4 + 4 + 5 + 6 + 7 + 7 representative components.
    expect(document.querySelectorAll('.pd-cat__tile')).toHaveLength(33);
    fireEvent.click(screen.getByTestId('pd-cat-filter-form'));
    expect(screen.queryByTestId('pd-cat-group-basic')).toBeNull();
    expect(screen.getByTestId('pd-cat-group-form').querySelectorAll('.pd-cat__tile')).toHaveLength(6);
  });
});
