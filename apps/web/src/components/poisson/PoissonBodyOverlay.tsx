import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Lays its children over the whole workbench content column (right of the
 * sidebar), whatever page-width container the caller itself sits in. Used to
 * open the design-system builder from the 设计体系 list at full width.
 */
export function PoissonBodyOverlay({ children, className }: { children: ReactNode; className?: string }) {
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const body = document.querySelector<HTMLElement>('.workspace-shell__body');
    if (!body) return undefined;
    const update = () => {
      const r = body.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(body);
    const sidebar = document.querySelector<HTMLElement>('.pd-sidebar');
    if (sidebar) observer?.observe(sidebar);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);
  if (typeof document === 'undefined') return null;
  const style: CSSProperties = rect
    ? { position: 'fixed', top: rect.top, left: rect.left, width: rect.width, height: rect.height, zIndex: 30 }
    : { position: 'fixed', inset: 0, zIndex: 30 };
  return createPortal(
    <div className={`pd-body-overlay${className ? ` ${className}` : ''}`} style={style}>
      {children}
    </div>,
    document.body,
  );
}
