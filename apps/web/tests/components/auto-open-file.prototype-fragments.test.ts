import { describe, expect, it } from 'vitest';

import {
  decideAgentFocusOpen,
  decideAutoOpenAfterWrite,
  selectAutoOpenProducedArtifact,
  selectAutoOpenProducedArtifacts,
  selectBuildPreviewHtmlEntry,
} from '../../src/components/auto-open-file';

// A prototype is an app-shell `index.html` plus feature modules whose HTML
// fragments live under `src/modules/` and `src/components/`. A fragment is
// fetched and mounted by the shell at runtime; opened on its own it renders
// unstyled markup, so the workspace must keep landing on the entry page.
const projectFiles = [
  { name: 'index.html', kind: 'html', mtime: 100 },
  { name: 'src/main.js', kind: 'code', mtime: 110 },
  { name: 'src/styles/tokens.css', kind: 'code', mtime: 120 },
  { name: 'src/modules/home/home.html', kind: 'html', mtime: 130 },
  { name: 'src/modules/home/home.js', kind: 'code', mtime: 131 },
  { name: 'src/modules/cart/cart.html', kind: 'html', mtime: 140 },
  { name: 'src/components/tab-bar/tab-bar.html', kind: 'html', mtime: 150 },
];

describe('prototype module fragments', () => {
  it('does not open a fragment the moment the agent writes it', () => {
    expect(decideAutoOpenAfterWrite('/work/proj/src/modules/cart/cart.html', projectFiles))
      .toEqual({ shouldOpen: false, fileName: null });
    expect(decideAutoOpenAfterWrite('/work/proj/index.html', projectFiles))
      .toEqual({ shouldOpen: true, fileName: 'index.html' });
  });

  it('opens the app shell, not the newest fragment, at the end of a turn', () => {
    expect(selectAutoOpenProducedArtifact(projectFiles)).toBe('index.html');
    expect(selectAutoOpenProducedArtifacts(projectFiles)).toEqual({
      focused: 'index.html',
      open: ['index.html'],
    });
  });

  it('opens nothing when the turn only touched fragments', () => {
    const fragmentsOnly = projectFiles.filter((file) => file.name.startsWith('src/modules/'));
    expect(selectAutoOpenProducedArtifact(fragmentsOnly)).toBeNull();
  });

  it('watches the entry page while building, never a fragment', () => {
    expect(selectBuildPreviewHtmlEntry(projectFiles)).toBe('index.html');
    expect(selectBuildPreviewHtmlEntry(projectFiles.filter((file) => file.name !== 'index.html')))
      .toBeNull();
  });

  it('declines an agent focus request that names a fragment', () => {
    expect(decideAgentFocusOpen({
      declaredPath: 'src/modules/cart/cart.html',
      projectFiles,
      preTurnFileNames: new Set(),
      userTookOverPreview: false,
    })).toEqual({ shouldOpen: false, fileName: null });
  });
});
