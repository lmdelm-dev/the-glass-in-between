// client/src/mini-games.ts
//
// HTML panels for the mini games in Tasks_Rounds_Systems.txt, Section 13
// ("Puzzles and mini games"). Each panel renders into a caller-supplied
// container (typically the task panel built by client/src/main.ts) as plain
// DOM — no canvas — so the same UI works on a phone, tablet or PC. The
// server is authoritative for codes, contradictions, timers and scoring;
// this module only captures the player's submission and hands it back
// through onSubmit.
//
// Exports:
//   renderMiniGame(containerEl, gameId, data, onSubmit)
//     Dispatches to the mini game named by gameId ('cipher-lock',
//     'contradiction'); unknown game ids render an unselectable notice.
//   renderCipherLock(containerEl, digits, timeLimitSec, onSubmit)
//     4-digit lock with a lights-out countdown. `digits` are this player's
//     private digit share(s) of the code (some may be false). onSubmit
//     receives { code: number[]; timedOut?: boolean }.
//   renderContradiction(containerEl, statements, onSubmit)
//     Five versioned statements, exactly two of which contradict.
//     onSubmit receives { statementIds: string[] }.
//   miniGameStyles(): string — CSS to inject into document.head once.
//     Panels also carry inline styles, so they render without it.
//
// Integration notes for main.ts:
//   - At boot, inject <style id="tgib-minigame-styles">miniGameStyles()</style>
//     into document.head once (guard on the id so it is idempotent).
//   - When a task's data names a mini game (e.g. task.data.miniGame ===
//     'cipher-lock'), render the task card body as a container div and call
//     renderMiniGame(container, task.data.miniGame, task.data, onSubmit).
//     Keep the container alive until the task completes or is dismissed;
//     every render call wipes the container, so re-renders refresh the UI.
//   - Cipher lock onSubmit: { code } → emitTaskAction(taskId,
//     'submit_cipher_lock', { code }). task.data.digits is this player's
//     private share(s) of the code; task.data.timeLimitSec is the lights-out
//     deadline in seconds.
//   - Contradiction onSubmit: { statementIds } → emitTaskAction(taskId,
//     'submit_contradiction', { statementIds }).
//   - Call touchTargetStyle(el) from ./mobile on every button after rendering
//     so tap targets are at least 44 px on phones.

import { touchTargetStyle } from './mobile';

const FONT = '"Courier New", monospace';
const CODE_LENGTH = 4;
const DEFAULT_TIME_LIMIT_SEC = 180;

type MiniGameOnSubmit = (data: Record<string, unknown>) => void;

export interface ContradictionStatement {
  id: string;
  text: string;
  version: string;
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Cipher lock
// ---------------------------------------------------------------------------

export function renderCipherLock(
  containerEl: HTMLElement,
  digits: number[],
  timeLimitSec: number,
  onSubmit: MiniGameOnSubmit,
): void {
  containerEl.innerHTML = '';
  containerEl.className = 'tgib-minigame tgib-cipher-lock';

  const inputs: HTMLInputElement[] = [];
  let settled = false;
  let timerInterval: number | null = null;

  const card = document.createElement('div');
  card.style.cssText =
    'background:rgba(10,10,12,0.92); border:1px solid #b8c4d8; border-radius:6px; ' +
    'padding:14px 12px 12px; display:flex; flex-direction:column; gap:10px; ' +
    'color:#e8eaf2; font-family:' + FONT + '; font-size:13px; line-height:1.5; ' +
    'max-width:340px; width:100%; box-sizing:border-box;';

  const title = document.createElement('div');
  title.style.cssText = 'color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase;';
  title.textContent = 'Cipher Lock';

  const subtitle = document.createElement('div');
  subtitle.style.cssText = 'color:#b8c4d8; font-size:11px;';
  subtitle.textContent = 'Enter the 4-digit code before the lights run out.';

  const timer = document.createElement('div');
  timer.style.cssText = 'color:#e8eaf2; font-size:16px; font-weight:bold; text-align:center;';
  timer.textContent = `Lights out: ${formatSeconds(timeLimitSec)}`;

  const slots = document.createElement('div');
  slots.style.cssText = 'display:flex; gap:8px; justify-content:center; align-items:center;';
  for (let i = 0; i < CODE_LENGTH; i++) {
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric'; // numeric keypad on phones
    input.maxLength = 1;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.style.cssText =
      'width:48px; height:48px; font-family:' + FONT + '; font-size:20px; text-align:center; ' +
      'background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:4px;';
    input.addEventListener('input', () => {
      if (input.value !== '' && i < CODE_LENGTH - 1) {
        inputs[i + 1].focus();
      }
    });
    inputs.push(input);
    slots.appendChild(input);
  }

  const shareLabel = document.createElement('div');
  shareLabel.style.cssText = 'color:#8a8aa8; font-size:10px; margin-top:2px;';
  shareLabel.textContent = 'Your digit share(s) — some may be false:';

  const chips = document.createElement('div');
  chips.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap;';
  if (digits.length === 0) {
    const none = document.createElement('span');
    none.style.cssText = 'color:#8a8aa8; font-size:11px;';
    none.textContent = 'none';
    chips.appendChild(none);
  } else {
    for (const digit of digits) {
      const chip = document.createElement('span');
      chip.style.cssText =
        'padding:2px 8px; border:1px solid #f5a623; border-radius:3px; color:#f5a623; font-size:11px; ' +
        'background:rgba(245,166,35,0.08);';
      chip.textContent = String(digit);
      chips.appendChild(chip);
    }
  }

  const hint = document.createElement('div');
  hint.style.cssText = 'color:#b8c4d8; font-size:10px;';
  hint.textContent = 'Compare stories before entering — the code fails if anyone gave a false digit.';

  const error = document.createElement('div');
  error.style.cssText = 'color:#8a4a4a; font-size:10px; min-height:13px;';
  error.textContent = '';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.textContent = 'Clear';
  Object.assign(clearBtn.style, {
    padding: '7px 14px',
    fontFamily: FONT,
    fontSize: '12px',
    background: '#1a1a2e',
    color: '#b8c4d8',
    border: '1px solid rgba(184,196,216,0.25)',
    borderRadius: '3px',
    cursor: 'pointer',
    flex: '1',
  });
  touchTargetStyle(clearBtn);
  clearBtn.addEventListener('click', () => {
    if (settled) return;
    for (const input of inputs) input.value = '';
    inputs[0]?.focus();
    error.textContent = '';
  });

  const enterBtn = document.createElement('button');
  enterBtn.type = 'button';
  enterBtn.textContent = 'Enter code';
  Object.assign(enterBtn.style, {
    padding: '7px 14px',
    fontFamily: FONT,
    fontSize: '12px',
    background: '#f5a623',
    color: '#050508',
    border: 'none',
    borderRadius: '3px',
    cursor: 'pointer',
    flex: '1',
  });
  touchTargetStyle(enterBtn);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex; gap:8px; margin-top:4px;';
  actions.appendChild(clearBtn);
  actions.appendChild(enterBtn);

  function settle(code: number[], timedOut: boolean): void {
    if (settled) return;
    settled = true;
    if (timerInterval !== null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    for (const input of inputs) input.disabled = true;
    enterBtn.disabled = true;
    clearBtn.disabled = true;
    timer.textContent = timedOut ? 'Lights out.' : `Code entered: ${code.join('')}`;
    timer.style.color = timedOut ? '#8a4a4a' : '#f5a623';
    onSubmit({ code, timedOut });
  }

  const limitMs = Math.max(0, timeLimitSec) * 1000;
  const startedAt = Date.now();

  function tick(): void {
    if (settled) return;
    const remainingMs = limitMs - (Date.now() - startedAt);
    const remainingSec = Math.ceil(Math.max(0, remainingMs) / 1000);
    timer.textContent = `Lights out: ${formatSeconds(remainingSec)}`;
    if (remainingSec <= 0) {
      settle(
        inputs.map(input => {
          const v = input.value.trim();
          return /^\d$/.test(v) ? Number(v) : -1;
        }),
        true,
      );
    }
  }

  tick();
  timerInterval = window.setInterval(tick, 1000);

  enterBtn.addEventListener('click', () => {
    if (settled) return;
    const code = inputs.map(input => {
      const v = input.value.trim();
      return /^\d$/.test(v) ? Number(v) : -1;
    });
    if (code.includes(-1)) {
      error.textContent = 'Fill all four digits.';
      return;
    }
    settle(code, false);
  });

  card.appendChild(title);
  card.appendChild(subtitle);
  card.appendChild(timer);
  card.appendChild(slots);
  card.appendChild(shareLabel);
  card.appendChild(chips);
  card.appendChild(hint);
  card.appendChild(error);
  card.appendChild(actions);
  containerEl.appendChild(card);
}

// ---------------------------------------------------------------------------
// The contradiction
// ---------------------------------------------------------------------------

export function renderContradiction(
  containerEl: HTMLElement,
  statements: ContradictionStatement[],
  onSubmit: MiniGameOnSubmit,
): void {
  containerEl.innerHTML = '';
  containerEl.className = 'tgib-minigame tgib-contradiction';

  const selected = new Set<string>();
  let settled = false;

  const card = document.createElement('div');
  card.style.cssText =
    'background:rgba(10,10,12,0.92); border:1px solid #b8c4d8; border-radius:6px; ' +
    'padding:14px 12px 12px; display:flex; flex-direction:column; gap:10px; ' +
    'color:#e8eaf2; font-family:' + FONT + '; font-size:13px; line-height:1.5; ' +
    'max-width:340px; width:100%; box-sizing:border-box;';

  const title = document.createElement('div');
  title.style.cssText = 'color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase;';
  title.textContent = 'The Contradiction';

  const subtitle = document.createElement('div');
  subtitle.style.cssText = 'color:#b8c4d8; font-size:11px;';
  subtitle.textContent = 'Five statements. Exactly two contradict each other. Find them by talking.';

  const versions = document.createElement('div');
  versions.style.cssText = 'color:#8a8aa8; font-size:10px; margin-top:2px;';
  versions.textContent = 'Your version may differ from other players\'. Talk to compare before voting.';

  const hint = document.createElement('div');
  hint.style.cssText = 'color:#b8c4d8; font-size:10px; margin:4px 0 0;';
  hint.textContent = 'Select exactly two statements.';

  const list = document.createElement('div');
  list.style.cssText = 'display:flex; flex-direction:column; gap:0;';

  for (const stmt of statements) {
    const row = document.createElement('label');
    row.style.cssText =
      'display:flex; align-items:flex-start; gap:8px; padding:8px; margin-bottom:6px; ' +
      'border:1px solid rgba(184,196,216,0.15); border-radius:4px; background:rgba(10,10,12,0.4); cursor:pointer;';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.style.cssText = 'margin-top:2px; flex-shrink:0; width:18px; height:18px; accent-color:#f5a623;';
    input.addEventListener('change', () => {
      if (settled) return;
      if (input.checked) selected.add(stmt.id);
      else selected.delete(stmt.id);
      updateSubmit();
    });

    const body = document.createElement('div');
    body.style.cssText = 'display:flex; flex-direction:column; gap:2px; flex:1; min-width:0;';

    const versionLine = document.createElement('div');
    versionLine.style.cssText = 'color:#8a8aa8; font-size:10px;';
    versionLine.textContent = `Version: ${escapeHtml(stmt.version)}`;

    const textLine = document.createElement('div');
    textLine.style.cssText = 'color:#e8eaf2; font-size:13px; white-space:pre-wrap;';
    textLine.textContent = stmt.text;

    body.appendChild(versionLine);
    body.appendChild(textLine);
    row.appendChild(input);
    row.appendChild(body);
    list.appendChild(row);
  }

  const error = document.createElement('div');
  error.style.cssText = 'color:#8a4a4a; font-size:10px; min-height:13px;';
  error.textContent = '';

  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.textContent = 'Submit contradiction';
  Object.assign(submitBtn.style, {
    padding: '7px 14px',
    fontFamily: FONT,
    fontSize: '12px',
    background: '#f5a623',
    color: '#050508',
    border: 'none',
    borderRadius: '3px',
    cursor: 'pointer',
    opacity: '0.5',
  });
  touchTargetStyle(submitBtn);
  submitBtn.addEventListener('click', () => {
    if (settled) return;
    if (selected.size !== 2) {
      error.textContent = 'Select exactly two statements.';
      return;
    }
    settled = true;
    submitBtn.disabled = true;
    onSubmit({ statementIds: Array.from(selected) });
  });

  function updateSubmit(): void {
    submitBtn.disabled = selected.size !== 2;
    submitBtn.style.opacity = selected.size !== 2 ? '0.5' : '';
  }

  card.appendChild(title);
  card.appendChild(subtitle);
  card.appendChild(versions);
  card.appendChild(hint);
  card.appendChild(list);
  card.appendChild(error);
  card.appendChild(submitBtn);
  containerEl.appendChild(card);
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

export function renderMiniGame(
  containerEl: HTMLElement,
  gameId: string,
  data: unknown,
  onSubmit: MiniGameOnSubmit,
): void {
  switch (gameId) {
    case 'cipher-lock': {
      const d = (data as { digits?: unknown; timeLimitSec?: unknown } | null) ?? {};
      const rawDigits = Array.isArray(d.digits) ? d.digits : [];
      const digits: number[] = [];
      for (const x of rawDigits) {
        if (typeof x === 'number') digits.push(x);
      }
      renderCipherLock(
        containerEl,
        digits,
        typeof d.timeLimitSec === 'number' ? d.timeLimitSec : DEFAULT_TIME_LIMIT_SEC,
        onSubmit,
      );
      return;
    }
    case 'contradiction': {
      const d = (data as { statements?: unknown } | null) ?? {};
      renderContradiction(containerEl, d.statements as ContradictionStatement[], onSubmit);
      return;
    }
    default:
      containerEl.innerHTML = '';
      containerEl.className = 'tgib-minigame';
      const notice = document.createElement('div');
      notice.style.cssText = 'color:#8a8aa8; font-family:' + FONT + '; font-size:12px; padding:12px;';
      notice.textContent = `Mini game not available: ${escapeHtml(gameId)}`;
      containerEl.appendChild(notice);
  }
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

export function miniGameStyles(): string {
  return `
/* The Glass In Between — mini game panels. Scoped under .tgib-minigame. */
.tgib-minigame { color:#e8eaf2; font-family:'Courier New',monospace; font-size:13px; line-height:1.5; }
.tgib-minigame * { box-sizing:border-box; }
.tgib-mg-title { color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase; margin:0 0 6px; }
.tgib-mg-subtitle { color:#b8c4d8; font-size:11px; margin:0 0 10px; }
.tgib-mg-timer { color:#e8eaf2; font-size:16px; font-weight:bold; text-align:center; }
.tgib-mg-slots { display:flex; gap:8px; justify-content:center; align-items:center; margin:8px 0; }
.tgib-mg-slot { width:48px; height:48px; font-family:'Courier New',monospace; font-size:20px; text-align:center; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:4px; }
.tgib-mg-share { color:#8a8aa8; font-size:10px; margin:8px 0 4px; }
.tgib-mg-chip { display:inline-block; padding:2px 8px; margin:0 6px 4px 0; border:1px solid #f5a623; border-radius:3px; color:#f5a623; font-size:11px; background:rgba(245,166,35,0.08); }
.tgib-mg-hint { color:#b8c4d8; font-size:10px; margin:6px 0 0; }
.tgib-mg-error { color:#8a4a4a; font-size:10px; min-height:13px; margin:4px 0 0; }
.tgib-mg-statement { display:flex; align-items:flex-start; gap:8px; padding:8px; margin-bottom:6px; border:1px solid rgba(184,196,216,0.15); border-radius:4px; background:rgba(10,10,12,0.4); cursor:pointer; }
.tgib-mg-statement-version { color:#8a8aa8; font-size:10px; }
.tgib-mg-statement-text { color:#e8eaf2; font-size:13px; white-space:pre-wrap; flex:1; min-width:0; }
.tgib-mg-actions { display:flex; gap:8px; margin-top:8px; }
.tgib-mg-btn { flex:1; }
@media (max-width: 640px) {
  .tgib-mg-slot { width:44px; height:44px; font-size:18px; }
  .tgib-mg-actions { flex-direction:column; }
  .tgib-mg-btn { flex:none; width:100%; }
}
`.trim();
}
