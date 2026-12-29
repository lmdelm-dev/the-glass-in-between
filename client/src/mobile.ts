// client/src/mobile.ts
//
// Mobile optimizations for The Glass In Between canvas game.
//
// GDD references:
//   Section 1 — The vision: runs in any browser, on phone, tablet or PC, no
//   download, same room code everywhere.
//   Section 11 — Going viral: built for any screen — phone, tablet and PC
//   with the same room code.
//   Section 16 — Text choices and the interface: phone friendly — large tap
//   targets, short lines, a layout that works in portrait and landscape.
//
// Everything here is a plain function (not a class) so main.ts can import
// and call the helpers without changing how the rest of the client works.
//
// Exports:
//   injectViewportMeta()      — viewport meta tag, added once if missing
//   setupMobileTouch()        — one-call boot init (listeners + initial layout)
//   applyMobileLayout()       — canvas + panel overrides for small screens
//   touchTargetStyle(el)      — min 44 px tap target + pressed feedback
//   portraitLandscapeAdjust() — panel positions for the current orientation
//
// Integration notes for main.ts:
//   - At boot: injectViewportMeta(), then setupMobileTouch().
//   - Call touchTargetStyle(el) on every button after it is created (chat
//     tabs, task-card buttons, ending buttons, archive buttons, join button).
//   - Call applyMobileLayout() after every panel (re)render
//     (ensureChatPanel, renderTaskUI / renderTaskCard, renderEndingScreen,
//     renderArchiveUI) and after resizeCanvas(); it mutates live DOM nodes
//     and is safe to call often.
//   - setupMobileTouch() already wires window 'resize' and 'orientationchange'
//     to applyMobileLayout / portraitLandscapeAdjust, so on small screens in
//     landscape the chat panel moves to the bottom center automatically.

const MOBILE_BREAKPOINT = 640; // px — counts as "small" in either orientation
const MIN_TOUCH_TARGET = 44;   // px — minimum tap target size

let mobileStyleEl: HTMLStyleElement | null = null;
let mobileHandlersBound = false;

function isSmallScreen(): boolean {
  return window.innerWidth <= MOBILE_BREAKPOINT || window.innerHeight <= MOBILE_BREAKPOINT;
}

// ---------------------------------------------------------------------------
// Viewport
// ---------------------------------------------------------------------------

// Add the standard mobile viewport meta tag if the page does not already
// declare one. idempotent: existing markup wins, so calling this more than
// once is a no-op. main.ts calls it once at boot.
export function injectViewportMeta(): void {
  if (document.querySelector('meta[name="viewport"]')) return;
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content =
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
  document.head.appendChild(meta);
}

// ---------------------------------------------------------------------------
// Style sheet used for panels that main.ts re-renders with inline styles
// ---------------------------------------------------------------------------

function ensureMobileStyleEl(): HTMLStyleElement {
  if (!mobileStyleEl) {
    mobileStyleEl = document.createElement('style');
    mobileStyleEl.id = 'tgib-mobile';
    document.head.appendChild(mobileStyleEl);
  }
  return mobileStyleEl;
}

function applyEndingMobileStyles(small: boolean): void {
  const el = ensureMobileStyleEl();
  if (!small) {
    el.textContent = '';
    return;
  }
  el.textContent = `
    /* Ending screen on phones: softer padding, shorter readable lines,
     and fat tap targets for the buttons. */
    #chat-panel > div[style] {
      padding: 14px !important;
    }
    #chat-panel > div[style] > div[style*="max-width:420px"],
    #chat-panel > div[style] > div[style*="max-width:460px"] {
      max-width: 92vw !important;
    }
    #ending-reveal,
    #ending-close {
      padding: 10px 16px !important;
      font-size: 12px !important;
      min-width: ${MIN_TOUCH_TARGET}px !important;
      min-height: ${MIN_TOUCH_TARGET}px !important;
    }
  `;
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

// Apply mobile overrides to the canvas and the UI panels. Reads the live
// DOM, so it is safe to call after every panel (re)render and after
// resizeCanvas(); on screens larger than MOBILE_BREAKPOINT the desktop
// inline styles from main.ts are restored.
export function applyMobileLayout(): void {
  const small = isSmallScreen();
  const landscape = window.innerWidth > window.innerHeight;

  const canvas = document.getElementById('canvas');
  if (canvas) {
    Object.assign(canvas.style, {
      width: '100vw',
      height: '100vh',
      imageRendering: 'pixelated',
      touchAction: 'none',
    });
  }

  const chat = document.getElementById('chat-panel') as HTMLDivElement | null;
  if (chat) {
    if (small) {
      Object.assign(chat.style, {
        width: 'min(94vw, 340px)',
        left: '8px',
        bottom: '10px',
        right: '',
        maxHeight: landscape ? '24vh' : '52vh',
      });
    } else {
      chat.style.width = 'min(340px, calc(100vw - 32px))';
      chat.style.left = '16px';
      chat.style.bottom = '16px';
      chat.style.maxHeight = '';
      chat.style.right = '';
    }
  }

  const task = document.getElementById('task-panel') as HTMLDivElement | null;
  if (task) {
    if (small) {
      Object.assign(task.style, {
        width: 'min(94vw, 330px)',
        right: '8px',
        top: '90px',
      });
    } else {
      task.style.width = '330px';
      task.style.right = '18px';
      task.style.top = '110px';
    }
  }

  applyEndingMobileStyles(small);

  const voice = document.getElementById('voice-line') as HTMLDivElement | null;
  if (voice) {
    if (small && landscape) {
      Object.assign(voice.style, { top: '6px', fontSize: '13px' });
    } else {
      voice.style.top = '14px';
      voice.style.fontSize = '14px';
    }
  }
}

// Reposition panels for the current orientation. On small screens in
// landscape the chat panel moves to the bottom center so the canvas stays
// visible above an on-screen keyboard. setupMobileTouch() already binds this
// to window 'orientationchange' (and 'resize').
export function portraitLandscapeAdjust(): void {
  const small = isSmallScreen();
  const landscape = window.innerWidth > window.innerHeight;

  const chat = document.getElementById('chat-panel') as HTMLDivElement | null;
  if (chat && small && landscape) {
    Object.assign(chat.style, {
      position: 'absolute',
      bottom: '8px',
      left: '50%',
      right: '',
      transform: 'translateX(-50%)',
      width: 'min(92vw, 440px)',
      maxHeight: '22vh',
    });
  } else if (chat && small) {
    applyMobileLayout();
  }
}

// ---------------------------------------------------------------------------
// Touch targets
// ---------------------------------------------------------------------------

// Make `el` (typically a button) easy to tap on a touch screen:
//   - at least MIN_TOUCH_TARGET x MIN_TOUCH_TARGET px
//   - touch-action: manipulation, so double-tap cannot zoom into the button
//   - a pressed visual state with touch / mouse feedback
//
// Safe to call repeatedly on the same element: later calls only refresh the
// size guard and never add duplicate listeners. Returns `el` for chaining.
export function touchTargetStyle(el: HTMLElement): HTMLElement {
  el.style.touchAction = 'manipulation';

  const rect = el.getBoundingClientRect();
  if (rect.width < MIN_TOUCH_TARGET) {
    el.style.minWidth = `${MIN_TOUCH_TARGET}px`;
  }
  if (rect.height < MIN_TOUCH_TARGET) {
    el.style.minHeight = `${MIN_TOUCH_TARGET}px`;
  }

  if (el.dataset.tgibTouchBound === '1') return el;
  el.dataset.tgibTouchBound = '1';

  const setPressed = (pressed: boolean): void => {
    el.style.opacity = pressed ? '0.7' : '';
    el.style.filter = pressed ? 'brightness(1.3)' : '';
  };

  // Passive listeners: these touch moves never need preventDefault, so they
  // never block scrolling or zooming outside the button itself.
  el.addEventListener('touchstart', () => setPressed(true), { passive: true });
  el.addEventListener('touchend', () => setPressed(false), { passive: true });
  el.addEventListener('touchcancel', () => setPressed(false), { passive: true });
  el.addEventListener('mousedown', () => setPressed(true));
  el.addEventListener('mouseup', () => setPressed(false));
  el.addEventListener('mouseleave', () => setPressed(false));
  return el;
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

// One-call mobile initialization. Call once at boot in main.ts, after
// injectViewportMeta():
//
//   injectViewportMeta();
//   setupMobileTouch();
//
// Wires window 'resize' and 'orientationchange' to the layout helpers and
// applies the initial mobile layout immediately.
export function setupMobileTouch(): void {
  if (mobileHandlersBound) return;
  mobileHandlersBound = true;

  window.addEventListener('resize', () => {
    applyMobileLayout();
    portraitLandscapeAdjust();
  });

  window.addEventListener('orientationchange', () => {
    // Let the browser settle into the new size before measuring.
    requestAnimationFrame(() => {
      portraitLandscapeAdjust();
      applyMobileLayout();
    });
  });

  applyMobileLayout();
  portraitLandscapeAdjust();
}
