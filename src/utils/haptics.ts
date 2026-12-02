// Light tactile feedback for key scoring actions. Must be called from a user
// gesture (click/tap handler) to have any effect.
//
// Android and most browsers support navigator.vibrate. iOS Safari doesn't, but
// since iOS 17.4 toggling an `<input type="checkbox" switch>` plays the system
// haptic, so on iOS we click a hidden one.

export type HapticKind = 'light' | 'medium' | 'success';

const VIBRATION_PATTERNS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 15,
  success: [12, 60, 18],
};

let iosSwitchLabel: HTMLLabelElement | null = null;

function getIosSwitchLabel(): HTMLLabelElement {
  if (iosSwitchLabel && iosSwitchLabel.isConnected) return iosSwitchLabel;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  iosSwitchLabel = label;
  return label;
}

export function haptic(kind: HapticKind = 'light') {
  if (typeof window === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(VIBRATION_PATTERNS[kind]);
      return;
    }
    // Keep focus on the score input so the keyboard stays open.
    const focused = document.activeElement as HTMLElement | null;
    getIosSwitchLabel().click();
    if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true });
  } catch {
    // Feedback is best-effort.
  }
}
