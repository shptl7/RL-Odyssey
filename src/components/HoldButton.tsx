import type { ReactNode } from 'react';

interface Props {
  onPress: () => void;
  onRelease: () => void;
  active: boolean;
  label: string;
  children: ReactNode;
}

/**
 * A press-and-hold control for the manually-driven simulations. The keyboard-only arrow-key
 * bindings left these labs unusable on a touch device; this works for mouse, pen and touch,
 * and is reachable by keyboard in its own right.
 */
export default function HoldButton({ onPress, onRelease, active, label, children }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      // Pointer events cover all input types, and capture keeps the release firing even if
      // the finger slides off the button.
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onPress();
      }}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onPointerLeave={onRelease}
      onKeyDown={e => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onPress();
        }
      }}
      onKeyUp={e => {
        if (e.key === ' ' || e.key === 'Enter') onRelease();
      }}
      onBlur={onRelease}
      className={`select-none touch-none px-5 py-3 rounded-xl text-lg font-medium transition-colors cursor-pointer ${
        active
          ? 'bg-accent-cyan text-dark-900'
          : 'glass-card text-slate-300 hover:text-white active:bg-accent-cyan/30'
      }`}
    >
      {children}
    </button>
  );
}
