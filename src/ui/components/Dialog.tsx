import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

export interface DialogAction {
  label: string;
  onClick: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

/** Dialog ve stylu iOS (alert). */
export function Dialog({
  title,
  children,
  actions,
  onClose,
}: {
  title: string;
  children?: ComponentChildren;
  actions: DialogAction[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, []);
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="alert" role="alertdialog" aria-modal="true" aria-label={title} ref={ref}>
        <div class="alert-body">
          <h2>{title}</h2>
          {children && <div class="alert-text">{children}</div>}
        </div>
        <div class={`alert-actions ${actions.length > 2 ? 'stacked' : ''}`}>
          {actions.map((a) => (
            <button class={`alert-btn ${a.style ?? 'default'}`} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
