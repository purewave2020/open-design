import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../types';
import { Icon } from './Icon';
import pickerStyles from './WorkingDirPicker.module.css';
import styles from './UserProjectPicker.module.css';

interface Props {
  /** The signed-in user's projects (the daemon already scopes the list). */
  projects: Project[];
  /** The project the next send goes to, or null for a new project. */
  selectedProjectId: string | null;
  onSelect: (projectId: string | null) => void;
  /** The user's directory on the server, shown as the new-project hint. */
  workspaceDir?: string | null;
  placement?: 'down' | 'up';
  className?: string;
}

const SEARCH_THRESHOLD = 6;

function isChinese(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('zh');
}

function copy(zh: boolean) {
  return zh
    ? {
        newProject: '新建项目',
        newProjectHint: '自动分配新的项目目录',
        myProjects: '我的项目',
        search: '搜索项目',
        empty: '还没有项目，发送后会自动创建',
        noMatch: '没有匹配的项目',
        clear: '改为新建项目',
        triggerTitle: '选择对话所在的项目：Agent 会在该项目的目录中工作',
        defaultDir: '默认项目目录',
      }
    : {
        newProject: 'New project',
        newProjectHint: 'Gets its own new directory',
        myProjects: 'My projects',
        search: 'Search projects',
        empty: 'No projects yet. Sending creates one.',
        noMatch: 'No matching projects',
        clear: 'Use a new project instead',
        triggerTitle: 'Pick the project to work in: the agent works in its directory',
        defaultDir: 'Default project directory',
      };
}

function projectDir(project: Project): string | null {
  const baseDir = project.metadata?.baseDir;
  return typeof baseDir === 'string' && baseDir.trim() ? baseDir : null;
}

/** Backing projects of design systems and brands are not places to chat in. */
function isPickableProject(project: Project): boolean {
  const metadata = project.metadata;
  if (!metadata) return true;
  if (metadata.kind === 'brand') return false;
  return metadata.importedFrom !== 'design-system' && metadata.importedFrom !== 'brand-extraction';
}

function recency(project: Project): number {
  return Math.max(project.lastUserQueryAt ?? 0, project.updatedAt ?? 0, project.createdAt ?? 0);
}

/**
 * Home composer picker for the signed-in user's projects. "New project"
 * (the default) creates a project with a freshly allocated directory; picking
 * an existing project sends the prompt into a new conversation there, so the
 * agent keeps working in that project's directory.
 */
export function UserProjectPicker({
  projects,
  selectedProjectId,
  onSelect,
  workspaceDir = null,
  placement = 'down',
  className,
}: Props) {
  const zh = isChinese();
  const text = copy(zh);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    function onPointer(event: MouseEvent) {
      if (wrapRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const sorted = useMemo(
    () => projects.filter(isPickableProject).sort((a, b) => recency(b) - recency(a)),
    [projects],
  );
  const showSearch = sorted.length > SEARCH_THRESHOLD;
  useEffect(() => {
    if (open && showSearch) searchRef.current?.focus();
  }, [open, showSearch]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sorted;
    return sorted.filter((project) => project.name.toLowerCase().includes(needle)
      || (projectDir(project) ?? '').toLowerCase().includes(needle));
  }, [sorted, query]);

  const selected = selectedProjectId
    ? sorted.find((project) => project.id === selectedProjectId) ?? null
    : null;
  const selectedDir = selected ? projectDir(selected) : null;

  return (
    <div
      ref={wrapRef}
      className={`${pickerStyles.wrap}${className ? ` ${className}` : ''}`}
      data-testid="user-project-picker"
    >
      <div className={pickerStyles.triggerRow}>
        <button
          type="button"
          className={pickerStyles.trigger}
          data-testid="user-project-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          title={selected ? `${selected.name}${selectedDir ? `\n${selectedDir}` : ''}` : text.triggerTitle}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name={selected ? 'folder-2' : 'plus'} size={16} className={pickerStyles.triggerIcon} />
          <span className={pickerStyles.triggerLabel}>{selected ? selected.name : text.newProject}</span>
          <Icon name="chevron-down" size={16} className={pickerStyles.triggerChevron} />
        </button>
        {selected ? (
          <button
            type="button"
            className={pickerStyles.triggerClear}
            data-testid="user-project-clear"
            aria-label={text.clear}
            title={text.clear}
            onClick={() => {
              onSelect(null);
              setOpen(false);
            }}
          >
            <Icon name="close" size={16} />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          className={`${pickerStyles.panel} ${styles.panel}${placement === 'up' ? ` ${pickerStyles.panelUp}` : ''}`}
          role="menu"
          data-testid="user-project-panel"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={selectedProjectId === null}
            className={styles.row}
            data-testid="user-project-new"
            title={workspaceDir ?? undefined}
            onClick={() => {
              onSelect(null);
              setOpen(false);
            }}
          >
            <Icon name="plus" size={14} className={styles.rowIcon} />
            <span className={styles.rowName}>{text.newProject}</span>
            <span className={styles.rowPath}>
              {workspaceDir ? `${text.newProjectHint} · ${workspaceDir}` : text.newProjectHint}
            </span>
            {selectedProjectId === null ? <Icon name="check" size={14} className={styles.rowCheck} /> : null}
          </button>

          <div className={styles.divider} role="separator" />
          <div className={styles.sectionLabel}>{text.myProjects}</div>
          {showSearch ? (
            <input
              ref={searchRef}
              type="search"
              className={styles.search}
              placeholder={text.search}
              aria-label={text.search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              data-testid="user-project-search"
            />
          ) : null}
          <div className={styles.list}>
            {filtered.length === 0 ? (
              <div className={styles.empty}>{sorted.length === 0 ? text.empty : text.noMatch}</div>
            ) : (
              filtered.map((project) => {
                const dir = projectDir(project);
                const isSelected = project.id === selectedProjectId;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    className={styles.row}
                    data-testid="user-project-option"
                    data-project-id={project.id}
                    title={dir ?? project.name}
                    onClick={() => {
                      onSelect(project.id);
                      setOpen(false);
                    }}
                  >
                    <Icon name="folder-2" size={14} className={styles.rowIcon} />
                    <span className={styles.rowName}>{project.name}</span>
                    <span className={styles.rowPath}>{dir ?? text.defaultDir}</span>
                    {isSelected ? <Icon name="check" size={14} className={styles.rowCheck} /> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
