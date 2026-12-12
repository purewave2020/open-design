import { useMemo, useState, type ReactNode } from 'react';
import type { ProjectFile, ProjectFolder } from '../../types';
import { RemixIcon } from '../RemixIcon';

interface TreeDir {
  kind: 'dir';
  name: string;
  path: string;
  dirs: Map<string, TreeDir>;
  files: ProjectFile[];
  fileCount: number;
}

function emptyDir(name: string, path: string): TreeDir {
  return { kind: 'dir', name, path, dirs: new Map(), files: [], fileCount: 0 };
}

function ensureDir(root: TreeDir, parts: string[]): TreeDir {
  let node = root;
  let path = '';
  for (const part of parts) {
    path = path ? `${path}/${part}` : part;
    let next = node.dirs.get(part);
    if (!next) {
      next = emptyDir(part, path);
      node.dirs.set(part, next);
    }
    node = next;
  }
  return node;
}

function buildTree(files: ProjectFile[], folders: ProjectFolder[]): TreeDir {
  const root = emptyDir('', '');
  for (const folder of folders) {
    const parts = folder.path.split('/').filter(Boolean);
    if (parts.length) ensureDir(root, parts);
  }
  for (const file of files) {
    const parts = file.name.split('/').filter(Boolean);
    const dirParts = parts.slice(0, -1);
    ensureDir(root, dirParts).files.push(file);
  }
  const count = (dir: TreeDir): number => {
    let n = dir.files.length;
    for (const child of dir.dirs.values()) n += count(child);
    dir.fileCount = n;
    return n;
  };
  count(root);
  return root;
}

function baseName(name: string): string {
  return name.split('/').pop() ?? name;
}

export interface PoissonFileTreeProps {
  files: ProjectFile[];
  folders?: ProjectFolder[];
  /** Case-insensitive name filter; matching files show with their folders open. */
  query?: string;
  viewerOnly?: boolean;
  /** Files written by the run in flight: marked as being generated. */
  liveFileNames?: ReadonlySet<string>;
  emptyLabel: string;
  noMatchLabel: string;
  folderCountLabel: (n: number) => string;
  renderGlyph: (file: ProjectFile) => ReactNode;
  glyphKind: (file: ProjectFile) => string;
  formatSize: (bytes: number) => string;
  formatTime: (mtime: number) => string;
  menuLabel: string;
  liveLabel: string;
  onOpenFile: (name: string) => void;
  onOpenMenu: (name: string, anchor: HTMLElement) => void;
}

/**
 * 设计文件 › 文件: every file and folder of the project as one directory tree
 * (pages, stylesheets, scripts, images, everything else), folders first.
 */
export function PoissonFileTree({
  files,
  folders = [],
  query = '',
  viewerOnly = false,
  liveFileNames,
  emptyLabel,
  noMatchLabel,
  folderCountLabel,
  renderGlyph,
  glyphKind,
  formatSize,
  formatTime,
  menuLabel,
  liveLabel,
  onOpenFile,
  onOpenMenu,
}: PoissonFileTreeProps) {
  const needle = query.trim().toLowerCase();
  const visibleFiles = useMemo(
    () => (needle ? files.filter((f) => f.name.toLowerCase().includes(needle)) : files),
    [files, needle],
  );
  const tree = useMemo(
    () => buildTree(visibleFiles, needle ? [] : folders),
    [visibleFiles, folders, needle],
  );
  // Small projects open fully; larger ones start one level deep. A search
  // opens everything it matched.
  const expandAllByDefault = files.length <= 80;
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [expandedDeep, setExpandedDeep] = useState<Set<string>>(() => new Set());

  function isOpen(dir: TreeDir, depth: number): boolean {
    if (needle) return true;
    if (collapsed.has(dir.path)) return false;
    return depth === 0 || expandAllByDefault || expandedDeep.has(dir.path);
  }

  function toggle(dir: TreeDir, depth: number) {
    const open = isOpen(dir, depth);
    if (open) {
      setCollapsed((prev) => new Set(prev).add(dir.path));
      setExpandedDeep((prev) => {
        const next = new Set(prev);
        next.delete(dir.path);
        return next;
      });
    } else {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(dir.path);
        return next;
      });
      setExpandedDeep((prev) => new Set(prev).add(dir.path));
    }
  }

  if (files.length === 0 && folders.length === 0) {
    return <div className="pd-tree-empty">{emptyLabel}</div>;
  }
  if (needle && visibleFiles.length === 0) {
    return <div className="pd-tree-empty">{noMatchLabel}</div>;
  }

  const rows: ReactNode[] = [];
  const walk = (dir: TreeDir, depth: number) => {
    const dirs = [...dir.dirs.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const child of dirs) {
      const open = isOpen(child, depth);
      rows.push(
        <div
          key={`d:${child.path}`}
          className="pd-tree-row pd-tree-row--dir"
          style={{ paddingInlineStart: 8 + depth * 18 }}
          role="treeitem"
          aria-expanded={open}
          tabIndex={0}
          data-testid={`pd-tree-dir-${child.path}`}
          onClick={() => toggle(child, depth)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              toggle(child, depth);
            }
          }}
        >
          <span className={`pd-tree-caret${open ? ' is-open' : ''}`} aria-hidden>
            <RemixIcon name="arrow-right-s-line" size={14} />
          </span>
          <span className="pd-tree-icon pd-tree-icon--folder" aria-hidden>
            <RemixIcon name="folder-line" size={15} />
          </span>
          <span className="pd-tree-name" title={child.path}>{child.name}</span>
          <span className="pd-tree-meta">{folderCountLabel(child.fileCount)}</span>
          <span className="pd-tree-time" />
          <span className="pd-tree-menu-slot" />
        </div>,
      );
      if (open) walk(child, depth + 1);
    }
    const sortedFiles = [...dir.files].sort((a, b) => baseName(a.name).localeCompare(baseName(b.name)));
    for (const file of sortedFiles) {
      const live = liveFileNames?.has(file.name) ?? false;
      rows.push(
        <div
          key={`f:${file.name}`}
          className={`pd-tree-row pd-tree-row--file${live ? ' is-live' : ''}`}
          style={{ paddingInlineStart: 8 + depth * 18 + 18 }}
          role="treeitem"
          tabIndex={0}
          data-testid={`design-file-row-${file.name}`}
          onClick={() => onOpenFile(file.name)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onOpenFile(file.name);
            }
          }}
        >
          <span className="pd-tree-icon df-row-icon" data-kind={glyphKind(file)} aria-hidden>
            {renderGlyph(file)}
          </span>
          <span className="pd-tree-name" title={file.name}>
            {baseName(file.name)}
            {live ? <span className="pd-live-chip">{liveLabel}</span> : null}
          </span>
          <span className="pd-tree-meta">{formatSize(file.size)}</span>
          <span className="pd-tree-time">{formatTime(file.mtime)}</span>
          {viewerOnly ? (
            <span className="pd-tree-menu-slot" />
          ) : (
            <button
              type="button"
              className="pd-tree-menu"
              aria-label={menuLabel}
              title={menuLabel}
              data-testid={`design-file-menu-${file.name}`}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onOpenMenu(file.name, event.currentTarget);
              }}
            >
              <RemixIcon name="more-line" size={15} />
            </button>
          )}
        </div>,
      );
    }
  };
  walk(tree, 0);

  return (
    <div className="pd-tree" role="tree" data-testid="pd-file-tree">
      {rows}
    </div>
  );
}
