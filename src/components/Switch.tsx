"use client";
export function Switch({ on, onToggle, label, disabled }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className="switch" onClick={onToggle} disabled={disabled}>
      <span className="track"><span className="knob" /></span>
    </button>
  );
}
