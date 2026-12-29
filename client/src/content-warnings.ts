// client/src/content-warnings.ts
//
// Content warning + easy room exit for The Glass In Between.
//
// Psychological horror themes (deception, betrayal, isolation, institutional
// control) are disclosed in a blocking modal before play begins, and a
// persistent "Leave the Institute" button returns the player to the join
// form at any time.
//
// This module never touches main.ts — main.ts imports and calls these
// functions, wiring onAccept / onExit to its own socket, state and join-form
// logic.
//
// Exports:
//   showContentWarning(containerEl, onAccept)
//   addExitButton(uiEl, onExit)
//   removeExitButton()

import { playButtonClick } from './audio';
import { touchTargetStyle } from './mobile';

const FONT = '"Courier New", Courier, monospace';

const PALETTE = {
  background: '#050508',   // near-black navy
  border: '#b8c4d8',       // cold bright glass
  accentWarm: '#f5a623',   // amber
  accentDanger: '#5a1a1a', // dark burgundy
  text: '#e8eaf2',         // bone white
  textDim: '#8a8aa8',      // dim slate
} as const;

// ---------------------------------------------------------------------------
// Content warning — blocking modal shown before the game starts
// ---------------------------------------------------------------------------

let warningEl: HTMLElement | null = null;

export function showContentWarning(
  containerEl: HTMLElement,
  onAccept: () => void,
): void {
  if (warningEl) return; // already showing

  containerEl.innerHTML = `
<style id="cw-warning-style">
#cw-overlay{position:fixed;inset:0;z-index:100;background:rgba(5,5,8,0.94);display:flex;align-items:center;justify-content:center;pointer-events:auto}
#cw-modal{background:${PALETTE.background};color:${PALETTE.text};font-family:${FONT};font-size:13px;line-height:1.7;border:1px solid ${PALETTE.border};border-top:4px solid ${PALETTE.accentDanger};border-radius:6px;padding:26px 30px;max-width:460px;text-align:left;pointer-events:auto}
#cw-eyes{color:${PALETTE.accentWarm};font-size:11px;letter-spacing:2.5px;text-transform:uppercase;margin:0 0 10px 0}
#cw-kicker{color:${PALETTE.textDim};font-size:10px;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 16px 0}
#cw-modal p{color:${PALETTE.text};margin:0 0 10px 0}
#cw-modal ul{color:${PALETTE.text};margin:0 0 16px 0;padding-left:18px}
#cw-modal li{margin:0 0 7px 0}
#cw-modal strong{color:${PALETTE.accentWarm}}
#cw-modal .muted{color:${PALETTE.textDim};font-size:11px;margin-top:16px}
#cw-accept{display:block;margin:4px auto 0 auto;padding:10px 26px;font-family:${FONT};font-size:13px;background:${PALETTE.accentWarm};color:${PALETTE.background};border:none;border-radius:4px;cursor:pointer}
#cw-accept:hover{background:#e0921d}
#cw-accept:active{background:#b88613}
</style>
<div id="cw-overlay">
  <div id="cw-modal">
    <div id="cw-eyes">Content Warning</div>
    <div id="cw-kicker">The Glass In Between — the Institute</div>
    <p>This game explores psychological horror themes. Play involves:</p>
    <ul>
      <li><strong>Deception</strong> — not everything you are told is true, and not every voice is who it seems.</li>
      <li><strong>Betrayal</strong> — the people you rely on may turn against you, and you may be asked to turn on them.</li>
      <li><strong>Isolation</strong> — you may be cut off from the other participants, with no one to verify what is real.</li>
      <li><strong>Institutional control</strong> — the Institute decides who takes part, who stays, and who leaves.</li>
    </ul>
    <p class="muted">You can leave the room at any time using "Leave the Institute".</p>
    <button id="cw-accept" type="button">I understand</button>
  </div>
</div>
`;

  warningEl = document.getElementById('cw-overlay')!;

  const accept = document.getElementById('cw-accept') as HTMLButtonElement | null;
  accept?.addEventListener('click', () => {
    playButtonClick();
    closeWarning();
    onAccept();
  });
}

function closeWarning(): void {
  if (warningEl && warningEl.parentNode) {
    warningEl.parentNode.removeChild(warningEl);
  }
  warningEl = null;
  const style = document.getElementById('cw-warning-style');
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
}

// ---------------------------------------------------------------------------
// Easy room exit — persistent "Leave the Institute" button
// ---------------------------------------------------------------------------

let exitButtonEl: HTMLButtonElement | null = null;

export function addExitButton(uiEl: HTMLElement, onExit: () => void): void {
  if (exitButtonEl && exitButtonEl.isConnected) return; // already present and in DOM

  const btn = document.createElement('button');
  btn.id = 'cw-exit';
  btn.type = 'button';
  btn.textContent = 'Leave the Institute';
  Object.assign(btn.style, {
    position: 'absolute',
    top: '14px',
    right: '14px',
    zIndex: '90',
    pointerEvents: 'auto',
    padding: '8px 14px',
    fontFamily: FONT,
    fontSize: '12px',
    letterSpacing: '1px',
    textTransform: 'uppercase',
    color: PALETTE.text,
    background: 'transparent',
    border: `1px solid ${PALETTE.border}`,
    borderRadius: '4px',
    cursor: 'pointer',
  });

  btn.addEventListener('mouseenter', () => {
    btn.style.borderColor = PALETTE.accentWarm;
    btn.style.color = PALETTE.accentWarm;
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.borderColor = PALETTE.border;
    btn.style.color = PALETTE.text;
  });

  btn.addEventListener('click', () => {
    playButtonClick();
    removeExitButton();
    onExit();
  });

  // Fat touch target: ensure at least 44px in each dimension even when
  // touchTargetStyle runs before the element is laid out.
  Object.assign(btn.style, {
    minWidth: '44px',
    minHeight: '44px',
  });

  // Ensure the exit button is a fat touch target on mobile.
  touchTargetStyle(btn);

  uiEl.appendChild(btn);
  exitButtonEl = btn;
}

export function removeExitButton(): void {
  if (exitButtonEl && exitButtonEl.parentNode) {
    exitButtonEl.parentNode.removeChild(exitButtonEl);
  }
  exitButtonEl = null;
}
