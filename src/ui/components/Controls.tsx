import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from './Icon';

export function ToolButton({
  icon,
  label,
  onClick,
  disabled,
  active,
  badge,
  class: extra,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  badge?: ComponentChildren;
  class?: string;
}) {
  return (
    <button
      class={`tool ${active ? 'active' : ''} ${extra ?? ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active === undefined ? undefined : active}
    >
      <span class="tool-icon">
        <Icon name={icon} />
        {badge !== undefined && <span class="tool-badge">{badge}</span>}
      </span>
      <span class="tool-label">{label}</span>
    </button>
  );
}

export function NumberPad({
  onDigit,
  onErase,
  remaining,
  showRemaining,
  notesMode,
  activeDigit,
}: {
  onDigit: (d: number) => void;
  onErase: () => void;
  remaining: (d: number) => number;
  showRemaining: boolean;
  notesMode: boolean;
  activeDigit: number;
}) {
  return (
    <div class={`pad ${notesMode ? 'notes-mode' : ''}`} role="group" aria-label="Číselník">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
        const left = remaining(d);
        const done = left === 0;
        return (
          <button
            class={`pad-btn ${done ? 'done' : ''} ${activeDigit === d ? 'current' : ''}`}
            onClick={() => onDigit(d)}
            aria-label={`${notesMode ? 'Poznámka' : 'Číslice'} ${d}${showRemaining ? `, zbývá ${left}` : ''}`}
          >
            <span class="pad-digit">{d}</span>
            {showRemaining && <span class="pad-left">{done ? '✓' : left}</span>}
          </button>
        );
      })}
      <button class="pad-btn pad-erase" onClick={onErase} aria-label="Guma">
        <Icon name="erase" />
      </button>
    </div>
  );
}
