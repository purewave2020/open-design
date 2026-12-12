import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n';
import { Icon } from '../Icon';
import { RemixIcon } from '../RemixIcon';
import { poissonCopy } from './copy';

export interface PoissonChatTitleProps {
  title: string;
  /** Read-only viewers get the title without the … menu. */
  readOnly?: boolean;
  onRename?: (name: string) => Promise<unknown> | unknown;
  onDelete?: () => Promise<unknown> | unknown;
  /** The canvas (right pane) is collapsed: offer the button that brings it back. */
  canvasCollapsed?: boolean;
  onExpandCanvas?: () => void;
}

/**
 * Chat column head (PoissonDesign): the task title, a … menu with 重命名 /
 * 删除, and — only while the canvas is folded away — the button that opens it
 * again. The former dropdown / history / collapse icons are gone.
 */
export function PoissonChatTitle({
  title,
  readOnly = false,
  onRename,
  onDelete,
  canvasCollapsed = false,
  onExpandCanvas,
}: PoissonChatTitleProps) {
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) setDraft(title);
  }, [title, editing]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commitRename() {
    const next = draft.trim();
    setEditing(false);
    if (!next || next === title) {
      setDraft(title);
      return;
    }
    void onRename?.(next);
  }

  async function runDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete?.();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const canManage = !readOnly && (Boolean(onRename) || Boolean(onDelete));

  return (
    <div className="pd-chat-title" data-testid="pd-chat-title">
      {editing ? (
        <input
          ref={inputRef}
          className="pd-chat-title__input"
          value={draft}
          maxLength={120}
          aria-label={copy.renameTask}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commitRename}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitRename();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              setDraft(title);
              setEditing(false);
            }
          }}
        />
      ) : (
        <h2
          className="pd-chat-title__text"
          title={title}
          onDoubleClick={() => {
            if (!readOnly && onRename) setEditing(true);
          }}
        >
          {title}
        </h2>
      )}
      {canManage && !editing ? (
        <div className="pd-chat-title__menu-anchor" ref={menuRef}>
          <button
            type="button"
            className="pd-chat-title__more"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={copy.moreActions}
            title={copy.moreActions}
            data-testid="pd-chat-title-more"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name="more-horizontal" size={16} />
          </button>
          {menuOpen ? (
            <div className="pd-menu pd-chat-title__menu" role="menu">
              {onRename ? (
                <button
                  type="button"
                  role="menuitem"
                  className="pd-menu__item"
                  data-testid="pd-chat-title-rename"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditing(true);
                  }}
                >
                  <RemixIcon name="edit-line" size={15} />
                  <span>{copy.rename}</span>
                </button>
              ) : null}
              {onDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  className="pd-menu__item pd-menu__item--danger"
                  data-testid="pd-chat-title-delete"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDelete(true);
                  }}
                >
                  <RemixIcon name="delete-bin-line" size={15} />
                  <span>{copy.delete}</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <span className="pd-chat-title__spacer" />
      {canvasCollapsed && onExpandCanvas ? (
        <button
          type="button"
          className="pd-icon-btn"
          aria-label={copy.expandCanvas}
          title={copy.expandCanvas}
          data-testid="pd-expand-canvas"
          onClick={onExpandCanvas}
        >
          <Icon name="layout-right" size={16} />
        </button>
      ) : null}
      {confirmDelete && typeof document !== 'undefined' ? createPortal(
        <div className="pd-confirm-backdrop" role="presentation" onMouseDown={() => !deleting && setConfirmDelete(false)}>
          <div
            className="pd-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="pd-confirm-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h3 id="pd-confirm-title" className="pd-confirm__title">{copy.deleteTaskTitle}</h3>
            <p className="pd-confirm__body">{copy.deleteTaskBody.replace('{name}', title)}</p>
            <div className="pd-confirm__actions">
              <button
                type="button"
                className="pd-btn"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className="pd-btn pd-btn--danger"
                disabled={deleting}
                data-testid="pd-chat-title-delete-confirm"
                onClick={() => void runDelete()}
              >
                {deleting ? copy.deleting : copy.delete}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
