// @vitest-environment jsdom

import { vi } from 'vitest';

// PoissonDesign layout of the design-files panel (the shared setup runs the
// upstream layout).
vi.hoisted(() => {
  (globalThis as { __POISSON_LEGACY_UI__?: boolean }).__POISSON_LEGACY_UI__ = false;
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DesignFilesPanel } from '../../../src/components/DesignFilesPanel';
import type { DesignSystemSummary, ProjectFile } from '../../../src/types';

function file(name: string, kind: ProjectFile['kind'], mtime = 1_700_000_000_000): ProjectFile {
  return { name, path: name, type: 'file', size: 1024, mtime, kind, mime: 'text/plain' };
}

const FILES = [
  file('index.html', 'html'),
  file('pages/report.html', 'html'),
  file('src/styles/tokens.css', 'code'),
  file('src/app.js', 'code'),
  file('assets/hero.png', 'image'),
];

function renderPanel(extra: Partial<Parameters<typeof DesignFilesPanel>[0]> = {}) {
  const onOpenFile = vi.fn();
  const onOpenDesignSystem = vi.fn();
  render(
    <DesignFilesPanel
      projectId="p1"
      projectKind="prototype"
      projectName="Weather page"
      files={FILES}
      liveArtifacts={[]}
      onRefreshFiles={vi.fn()}
      onOpenFile={onOpenFile}
      onOpenLiveArtifact={vi.fn()}
      onRenameFile={vi.fn()}
      onDeleteFile={vi.fn()}
      onDeleteFiles={vi.fn()}
      onUpload={vi.fn()}
      onUploadFiles={vi.fn()}
      onPaste={vi.fn()}
      onNewSketch={vi.fn()}
      onOpenDesignSystem={onOpenDesignSystem}
      {...extra}
    />,
  );
  return { onOpenFile, onOpenDesignSystem };
}

afterEach(cleanup);

describe('DesignFilesPanel (PoissonDesign pages / files / design system)', () => {
  it('heads the panel with the project name, search and refresh', () => {
    renderPanel();
    expect(screen.getByTestId('pd-df-title').textContent).toBe('Weather page');
    expect(screen.getByTestId('pd-df-search')).toBeTruthy();
    expect(screen.getByTestId('pd-df-refresh')).toBeTruthy();
    expect(document.querySelector('.df-breadcrumbs')).toBeNull();
  });

  it('shows exactly three tabs with page and file counts', () => {
    renderPanel();
    expect(document.querySelectorAll('.pd-df-tab')).toHaveLength(3);
    expect(screen.getByTestId('design-files-tab-pages').textContent).toContain('2');
    expect(screen.getByTestId('design-files-tab-files').textContent).toContain('5');
    expect(document.querySelectorAll('.df-card')).toHaveLength(2);
  });

  it('lists every file as a tree and filters it from the search box', () => {
    renderPanel();
    fireEvent.click(screen.getByTestId('design-files-tab-files'));
    expect(screen.getByTestId('pd-file-tree')).toBeTruthy();
    expect(document.querySelectorAll('.pd-tree-row--file')).toHaveLength(5);
    fireEvent.change(screen.getByTestId('pd-df-search'), { target: { value: 'tokens' } });
    expect(document.querySelectorAll('.pd-tree-row--file')).toHaveLength(1);
  });

  it('shows the project design system on its tab', () => {
    const system = {
      id: 'user:pd',
      title: 'Teal admin',
      category: 'Custom',
      summary: 'Admin console',
      swatches: ['#ffffff', '#e6e8eb', '#1f2329', '#00b0b0'],
    } as DesignSystemSummary;
    const { onOpenDesignSystem } = renderPanel({ projectDesignSystem: system });
    fireEvent.click(screen.getByTestId('design-files-tab-design-system'));
    const card = screen.getByTestId('pd-project-design-system');
    expect(card.textContent).toContain('Teal admin');
    fireEvent.click(card.querySelector('button')!);
    expect(onOpenDesignSystem).toHaveBeenCalledWith('user:pd');
  });

  it('shows the page being built live, and marks it on the grid when the preview is switched off', () => {
    renderPanel({
      running: true,
      runStartedAt: 1_800_000_000_000,
      files: [file('index.html', 'html', 1_800_000_000_500), file('about.html', 'html', 1_700_000_000_000)],
    });
    expect(screen.getByTestId('design-files-building-host')).toBeTruthy();
    fireEvent.click(screen.getByTestId('design-files-preview-toggle'));
    expect(screen.getAllByTestId('pd-card-live-badge')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('design-files-tab-files'));
    expect(document.querySelectorAll('.pd-tree-row.is-live')).toHaveLength(1);
  });
});
