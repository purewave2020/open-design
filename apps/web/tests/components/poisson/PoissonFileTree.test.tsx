// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PoissonFileTree } from '../../../src/components/poisson/PoissonFileTree';
import type { ProjectFile } from '../../../src/types';

function file(name: string, kind: ProjectFile['kind'] = 'code'): ProjectFile {
  return { name, path: name, type: 'file', size: 2048, mtime: 1_700_000_000_000, kind, mime: 'text/plain' };
}

const FILES = [
  file('index.html', 'html'),
  file('src/styles/tokens.css'),
  file('src/styles/base.css'),
  file('src/pages/home/index.js'),
  file('assets/logo.png', 'image'),
];

function renderTree(overrides: Partial<Parameters<typeof PoissonFileTree>[0]> = {}) {
  const onOpenFile = vi.fn();
  const onOpenMenu = vi.fn();
  render(
    <PoissonFileTree
      files={FILES}
      folders={[{ name: 'empty', path: 'empty', type: 'dir', size: 0, mtime: 0 }]}
      emptyLabel="empty"
      noMatchLabel="no match"
      folderCountLabel={(n) => `${n} files`}
      renderGlyph={() => '#'}
      glyphKind={(f) => f.kind}
      formatSize={(n) => `${n}B`}
      formatTime={() => 'now'}
      menuLabel="menu"
      liveLabel="live"
      onOpenFile={onOpenFile}
      onOpenMenu={onOpenMenu}
      {...overrides}
    />,
  );
  return { onOpenFile, onOpenMenu };
}

afterEach(cleanup);

describe('PoissonFileTree (design files > files)', () => {
  it('lists folders first with descendant counts, then files, as one tree', () => {
    renderTree();
    const names = Array.from(document.querySelectorAll('.pd-tree-name')).map((n) => n.textContent);
    // Depth-first: a folder is followed by its own content.
    expect(names.slice(0, 3)).toEqual(['assets', 'logo.png', 'empty']);
    expect(names[3]).toBe('src');
    expect(names).toContain('tokens.css');
    expect(names).toContain('index.js');
    expect(names[names.length - 1]).toBe('index.html');
    expect(screen.getByTestId('pd-tree-dir-src').textContent).toContain('3 files');
  });

  it('collapses and re-opens a folder', () => {
    renderTree();
    expect(screen.queryByTestId('design-file-row-src/styles/tokens.css')).not.toBeNull();
    fireEvent.click(screen.getByTestId('pd-tree-dir-src'));
    expect(screen.queryByTestId('design-file-row-src/styles/tokens.css')).toBeNull();
    fireEvent.click(screen.getByTestId('pd-tree-dir-src'));
    expect(screen.queryByTestId('design-file-row-src/styles/tokens.css')).not.toBeNull();
  });

  it('filters by name and says so when nothing matches', () => {
    renderTree({ query: 'tokens' });
    expect(document.querySelectorAll('.pd-tree-row--file')).toHaveLength(1);
    cleanup();
    renderTree({ query: 'zzz' });
    expect(screen.getByText('no match')).toBeTruthy();
  });

  it('opens a file on click and its menu from the row button', () => {
    const { onOpenFile, onOpenMenu } = renderTree();
    fireEvent.click(screen.getByTestId('design-file-row-index.html'));
    expect(onOpenFile).toHaveBeenCalledWith('index.html');
    fireEvent.click(screen.getByTestId('design-file-menu-index.html'));
    expect(onOpenMenu).toHaveBeenCalledWith('index.html', expect.any(HTMLElement));
  });

  it('marks files the running turn is writing', () => {
    renderTree({ liveFileNames: new Set(['index.html']) });
    expect(screen.getByTestId('design-file-row-index.html').className).toContain('is-live');
    expect(screen.getByText('live')).toBeTruthy();
  });
});
